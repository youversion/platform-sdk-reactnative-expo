import {
  type HighlightScope,
  type HookOverrides,
  type Note,
} from '@youversion/platform-react-native-expo-core'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { StrictMode, type ReactNode } from 'react'
import { Alert } from 'react-native'

import { useSdkTranslation } from '../../i18n/use-sdk-translation'
import { signedOutAuth } from '../../test-utils/default-hook-overrides'
import { youVersionProviderWrapper } from '../../test-utils/youversion-provider-wrapper'
import type { BibleReaderVerseRange } from '../../types/verse-hook-types'
import { useNoteDraft } from '../hooks/use-note-draft'

const SCOPE: HighlightScope = { versionId: 111, book: 'JHN', chapter: '1' }
const RANGE: BibleReaderVerseRange = {
  versionId: 111,
  book: 'JHN',
  chapter: '1',
  verseStart: 1,
  verseEnd: 1,
  passageId: 'JHN.1.1',
}

const saved: Note = {
  id: 'n1',
  content: '',
  status: 'private',
  passage: { version_id: 111, passage_id: 'JHN.1.1' },
}

const create = jest.fn(async (): Promise<Note> => saved)

const hookOverrides: HookOverrides = {
  useYVAuth: null,
  useNotes: () => ({
    list: jest.fn(),
    get: jest.fn(),
    create,
    update: jest.fn(),
    delete: jest.fn(),
  }),
}

const Inner = youVersionProviderWrapper('light', undefined, hookOverrides)

function wrapper({ children }: { children: ReactNode }) {
  return (
    <StrictMode>
      <Inner>{children}</Inner>
    </StrictMode>
  )
}

function signIn(userId = 'user-1') {
  hookOverrides.useYVAuth = signedOutAuth({
    isAuthenticated: true,
    accessToken: `token-${userId}`,
    userInfo: { id: userId },
    grantedScopes: ['read_notes', 'write_notes'],
    getAccessToken: async () => ({ status: 'ok', token: `token-${userId}`, userId }),
  })
}

type Deferred<T> = {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (error: Error) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function renderDraft() {
  return renderHook(
    (_props: { nonce: number }) => {
      const draft = useNoteDraft({ gate: 'ready', scope: SCOPE })
      const { t, i18n } = useSdkTranslation()
      return {
        ...draft,
        lng: i18n.language,
        discardTitle: t('notesDiscardTitle'),
      }
    },
    {
      wrapper,
      initialProps: { nonce: 0 },
    },
  )
}

function startDraft(result: ReturnType<typeof renderDraft>['result']) {
  act(() => {
    expect(
      result.current.start({
        ranges: [RANGE],
        title: 'John 1:1',
        verses: [1],
      }),
    ).toBe(true)
  })
}

beforeEach(() => {
  create.mockReset()
  create.mockResolvedValue(saved)
  hookOverrides.useYVAuth = null
  Inner.setLocale(undefined)
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('useNoteDraft alerts', () => {
  it('shows a save error once under Strict Mode', async () => {
    signIn()
    create.mockRejectedValueOnce(new Error('down'))
    const { result } = renderDraft()
    startDraft(result)

    await act(async () => {
      await result.current.save()
    })

    expect(Alert.alert).toHaveBeenCalledTimes(1)
    expect(Alert.alert).toHaveBeenCalledWith(
      'Error',
      expect.any(String),
      expect.any(Array),
      expect.objectContaining({ cancelable: true, onDismiss: expect.any(Function) }),
    )
    expect(result.current.composing).toBe(true)
  })

  it('asks to discard once, and a second dismiss does not show another alert', () => {
    signIn()
    const { result } = renderDraft()
    startDraft(result)

    act(() => {
      result.current.setText('Keep me')
    })
    act(() => {
      expect(result.current.requestDismiss()).toBe(true)
    })

    expect(Alert.alert).toHaveBeenCalledTimes(1)
    expect(Alert.alert).toHaveBeenCalledWith(
      'Discard note?',
      expect.any(String),
      expect.any(Array),
      expect.objectContaining({ cancelable: true, onDismiss: expect.any(Function) }),
    )
    expect(result.current.composing).toBe(true)

    act(() => {
      expect(result.current.requestDismiss()).toBe(true)
    })
    expect(Alert.alert).toHaveBeenCalledTimes(1)
  })

  it('closes the draft when discard is confirmed from the alert', () => {
    signIn()
    const { result } = renderDraft()
    startDraft(result)

    act(() => {
      result.current.setText('Keep me')
    })
    act(() => {
      result.current.requestDismiss()
    })

    const discard = jest.mocked(Alert.alert).mock.calls[0]?.[2]?.find((button) => button.text === 'Discard')
    act(() => {
      discard?.onPress?.()
    })
    expect(result.current.composing).toBe(false)
    expect(result.current.draft).toBeNull()
  })

  it('does not alert again when a dropped save fails after a later draft already showed an error', async () => {
    signIn('user-1')
    const pending = deferred<Note>()
    create.mockReturnValueOnce(pending.promise)
    const { result, rerender } = renderDraft()
    startDraft(result)

    let firstSave: Promise<void> = Promise.resolve()
    act(() => {
      firstSave = result.current.save()
    })
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
    expect(result.current.saving).toBe(true)

    signIn('user-2')
    rerender({ nonce: 1 })
    expect(result.current.composing).toBe(false)

    startDraft(result)
    create.mockRejectedValueOnce(new Error('down'))
    await act(async () => {
      await result.current.save()
    })
    expect(Alert.alert).toHaveBeenCalledTimes(1)

    await act(async () => {
      pending.reject(new Error('stale'))
      await firstSave
    })
    expect(Alert.alert).toHaveBeenCalledTimes(1)
  })

  it('does not alert when a save fails after the composer unmounts', async () => {
    signIn()
    const pending = deferred<Note>()
    create.mockReturnValueOnce(pending.promise)
    const { result, unmount } = renderDraft()
    startDraft(result)

    let savePromise: Promise<void> = Promise.resolve()
    act(() => {
      savePromise = result.current.save()
    })
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1))

    unmount()
    await act(async () => {
      pending.reject(new Error('stale'))
      await savePromise
    })
    expect(Alert.alert).toHaveBeenCalledTimes(0)
  })

  it('alerts once when getAccessToken fails', async () => {
    signIn()
    hookOverrides.useYVAuth = signedOutAuth({
      isAuthenticated: true,
      accessToken: 'token-user-1',
      userInfo: { id: 'user-1' },
      grantedScopes: ['read_notes', 'write_notes'],
      getAccessToken: async () => ({ status: 'unavailable', reason: 'signed-out' }),
    })
    const { result } = renderDraft()
    startDraft(result)

    await act(async () => {
      await result.current.save()
    })

    expect(create).not.toHaveBeenCalled()
    expect(Alert.alert).toHaveBeenCalledTimes(1)
    expect(result.current.composing).toBe(true)
  })

  it('does not alert on the first 401, then alerts once on the second', async () => {
    const invalidateGrantedScopes = jest.fn()
    signIn()
    hookOverrides.useYVAuth = signedOutAuth({
      isAuthenticated: true,
      accessToken: 'token-user-1',
      userInfo: { id: 'user-1' },
      grantedScopes: ['read_notes', 'write_notes'],
      getAccessToken: async () => ({ status: 'ok', token: 'token-user-1', userId: 'user-1' }),
      invalidateGrantedScopes,
    })
    create.mockRejectedValueOnce(Object.assign(new Error('unauthorized'), { status: 401 }))
    const { result, rerender } = renderDraft()
    startDraft(result)

    await act(async () => {
      await result.current.save()
    })
    expect(invalidateGrantedScopes).toHaveBeenCalledTimes(1)
    expect(Alert.alert).toHaveBeenCalledTimes(0)
    expect(result.current.composing).toBe(false)

    signIn()
    hookOverrides.useYVAuth = signedOutAuth({
      isAuthenticated: true,
      accessToken: 'token-user-1',
      userInfo: { id: 'user-1' },
      grantedScopes: ['read_notes'],
      getAccessToken: async () => ({ status: 'ok', token: 'token-user-1', userId: 'user-1' }),
    })
    rerender({ nonce: 1 })

    signIn()
    rerender({ nonce: 2 })
    expect(result.current.composing).toBe(true)

    create.mockRejectedValueOnce(Object.assign(new Error('unauthorized'), { status: 401 }))
    await act(async () => {
      await result.current.save()
    })
    expect(Alert.alert).toHaveBeenCalledTimes(1)
  })

  it('does not alert again when the locale changes while a save error is open', async () => {
    signIn()
    create.mockRejectedValueOnce(new Error('down'))
    const { result, rerender } = renderDraft()
    startDraft(result)

    await act(async () => {
      await result.current.save()
    })
    expect(Alert.alert).toHaveBeenCalledTimes(1)

    Inner.setLocale('es')
    rerender({ nonce: 1 })
    await waitFor(() => expect(result.current.lng).toBe('es'))
    expect(Alert.alert).toHaveBeenCalledTimes(1)
  })

  it('does not alert again when the locale changes while discard is confirming', async () => {
    signIn()
    const { result, rerender } = renderDraft()
    startDraft(result)

    act(() => {
      result.current.setText('Keep me')
    })
    act(() => {
      expect(result.current.requestDismiss()).toBe(true)
    })
    expect(Alert.alert).toHaveBeenCalledTimes(1)

    Inner.setLocale('es')
    rerender({ nonce: 1 })
    await waitFor(() => expect(result.current.discardTitle).toBe('¿Descartar la nota?'))
    expect(Alert.alert).toHaveBeenCalledTimes(1)
  })

  it('asks to discard again after cancel, once under Strict Mode', () => {
    signIn()
    const { result } = renderDraft()
    startDraft(result)

    act(() => {
      result.current.setText('Keep me')
    })
    act(() => {
      expect(result.current.requestDismiss()).toBe(true)
    })
    expect(Alert.alert).toHaveBeenCalledTimes(1)

    const cancel = jest.mocked(Alert.alert).mock.calls[0]?.[2]?.find((button) => button.text === 'Cancel')
    act(() => {
      cancel?.onPress?.()
    })
    expect(result.current.composing).toBe(true)

    act(() => {
      expect(result.current.requestDismiss()).toBe(true)
    })
    expect(Alert.alert).toHaveBeenCalledTimes(2)
  })
})
