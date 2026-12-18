import {
  type HighlightScope,
  type HookOverrides,
  type Note,
} from '@youversion/platform-react-native-expo-core'
import { act, renderHook } from '@testing-library/react-native'
import { StrictMode, type ReactNode } from 'react'
import { Alert } from 'react-native'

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

function signIn() {
  hookOverrides.useYVAuth = signedOutAuth({
    isAuthenticated: true,
    accessToken: 'token',
    userInfo: { id: 'user-1' },
    grantedScopes: ['read_notes', 'write_notes'],
    getAccessToken: async () => ({ status: 'ok', token: 'token', userId: 'user-1' }),
  })
}

function renderDraft() {
  return renderHook(() => useNoteDraft({ gate: 'ready', scope: SCOPE }), { wrapper })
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
})
