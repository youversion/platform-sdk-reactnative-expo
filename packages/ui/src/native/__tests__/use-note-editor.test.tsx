import {
  type HighlightScope,
  type HookOverrides,
  type Note,
} from '@youversion/platform-react-native-expo-core'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { StrictMode, type ReactNode } from 'react'
import { Alert } from 'react-native'

import { signedOutAuth } from '../../test-utils/default-hook-overrides'
import { youVersionProviderWrapper } from '../../test-utils/youversion-provider-wrapper'
import { useNoteEditor } from '../hooks/use-note-editor'

const JHN1: HighlightScope = { versionId: 111, book: 'JHN', chapter: '1' }
const JHN2: HighlightScope = { versionId: 111, book: 'JHN', chapter: '2' }

const saved: Note = {
  id: 'n1',
  content: 'Saved text',
  status: 'private',
  color: 'ffec5b',
  passage: { version_id: 111, passage_id: 'JHN.1.1' },
}

const update = jest.fn(async (): Promise<Note> => saved)
const deleteNote = jest.fn(async (): Promise<void> => undefined)

const hookOverrides: HookOverrides = {
  useYVAuth: null,
  useNotes: () => ({
    list: jest.fn(),
    get: jest.fn(),
    create: jest.fn(),
    update,
    delete: deleteNote,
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

function pressAlertButton(title: string, label: string) {
  // SAFETY: Alert.alert is mocked via jest.spyOn in beforeEach.
  const alert = Alert.alert as jest.Mock
  const call = alert.mock.calls.find((args) => args[0] === title)
  const button = call?.[2]?.find((candidate: { text: string }) => candidate.text === label)
  if (button === undefined) {
    throw new Error(`no "${label}" on "${title}"`)
  }
  act(() => {
    button.onPress?.()
  })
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

function renderEditor(scope = JHN1) {
  return renderHook(({ scope }: { scope: HighlightScope }) => useNoteEditor({ scope }), {
    wrapper,
    initialProps: { scope },
  })
}

beforeEach(() => {
  update.mockReset()
  update.mockResolvedValue(saved)
  deleteNote.mockReset()
  deleteNote.mockResolvedValue(undefined)
  hookOverrides.useYVAuth = null
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('useNoteEditor', () => {
  it('keeps the edit on the same account and chapter', () => {
    signIn()
    const { result, rerender } = renderEditor()

    act(() => {
      expect(result.current.start(saved, 'John 1:1')).toBe(true)
    })
    expect(result.current.session?.note.id).toBe('n1')

    rerender({ scope: JHN1 })
    expect(result.current.session?.note.id).toBe('n1')
  })

  it('drops the edit when the account changes', () => {
    signIn('user-1')
    const { result, rerender } = renderEditor()

    act(() => {
      expect(result.current.start(saved, 'John 1:1')).toBe(true)
    })

    signIn('user-2')
    rerender({ scope: JHN1 })
    expect(result.current.session).toBeNull()
  })

  it('does not delete when the account changed while the confirmation was open', async () => {
    signIn('user-1')
    const { result, rerender } = renderEditor()
    act(() => {
      expect(result.current.start(saved, 'John 1:1')).toBe(true)
    })
    let deleted: Promise<boolean> | undefined
    act(() => {
      deleted = result.current.deleteFromEdit()
    })

    signIn('user-2')
    rerender({ scope: JHN1 })
    pressAlertButton('Delete saved note?', 'Delete')

    await expect(deleted).resolves.toBe(false)
    expect(deleteNote).not.toHaveBeenCalled()
    await waitFor(() => expect(result.current.deletingId).toBeNull())
  })

  it('drops the edit when the chapter changes', () => {
    signIn()
    const { result, rerender } = renderEditor()

    act(() => {
      expect(result.current.start(saved, 'John 1:1')).toBe(true)
    })

    rerender({ scope: JHN2 })
    expect(result.current.session).toBeNull()
  })

  it('opens a new edit after the account or chapter drops the previous one', () => {
    signIn('user-1')
    const { result, rerender } = renderEditor()

    act(() => {
      expect(result.current.start(saved, 'John 1:1')).toBe(true)
    })

    signIn('user-2')
    rerender({ scope: JHN1 })
    expect(result.current.session).toBeNull()

    act(() => {
      expect(result.current.start(saved, 'John 1:1')).toBe(true)
    })
    expect(result.current.session?.note.id).toBe('n1')

    rerender({ scope: JHN2 })
    expect(result.current.session).toBeNull()

    act(() => {
      expect(result.current.start(saved, 'John 2:1')).toBe(true)
    })
    expect(result.current.session?.passage).toBe('John 2:1')
  })

  it('stays quiet when an in-flight save finishes after the chapter changes', async () => {
    signIn()
    const pending = deferred<Note>()
    update.mockReturnValueOnce(pending.promise)
    const { result, rerender } = renderEditor()

    act(() => {
      expect(result.current.start(saved, 'John 1:1')).toBe(true)
    })
    act(() => {
      result.current.setText('Edited')
    })

    let savePromise: Promise<void> = Promise.resolve()
    act(() => {
      savePromise = result.current.save()
    })
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1))

    rerender({ scope: JHN2 })
    expect(result.current.session).toBeNull()

    await act(async () => {
      pending.reject(new Error('down'))
      await savePromise
    })
    expect(Alert.alert).toHaveBeenCalledTimes(0)
  })

  it('ignores edits, save, and dismiss while a delete is in flight', async () => {
    signIn()
    const pending = deferred<void>()
    deleteNote.mockReturnValueOnce(pending.promise)
    const { result } = renderEditor()

    act(() => {
      expect(result.current.start(saved, 'John 1:1')).toBe(true)
    })
    let deletePromise: Promise<boolean> = Promise.resolve(false)
    act(() => {
      deletePromise = result.current.deleteFromEdit()
    })
    pressAlertButton('Delete saved note?', 'Delete')
    await waitFor(() => expect(deleteNote).toHaveBeenCalledTimes(1))

    act(() => {
      result.current.setText('Changed during delete')
    })
    expect(result.current.session?.fields.text).toBe('Saved text')
    expect(result.current.canSave).toBe(false)
    expect(result.current.requestDismiss('close')).toBe(true)
    expect(result.current.session?.note.id).toBe('n1')

    await act(async () => {
      await result.current.save()
    })
    expect(update).not.toHaveBeenCalled()

    await act(async () => {
      pending.resolve()
      await deletePromise
    })
    expect(result.current.session).toBeNull()
    expect(result.current.deletingId).toBeNull()
  })
})
