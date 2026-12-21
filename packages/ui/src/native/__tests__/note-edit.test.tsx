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
import { useNoteEditor } from '../hooks/use-note-editor'

const JHN1: HighlightScope = { versionId: 111, book: 'JHN', chapter: '1' }

const saved: Note = {
  id: 'n1',
  content: 'Saved text',
  status: 'private',
  color: null,
  passage: { version_id: 111, passage_id: 'JHN.1.1' },
}

const deleteApi = jest.fn(async (): Promise<void> => undefined)

const hookOverrides: HookOverrides = {
  useYVAuth: null,
  useNotes: () => ({
    list: jest.fn(),
    get: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: deleteApi,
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

beforeEach(() => {
  jest.restoreAllMocks()
  deleteApi.mockReset()
  deleteApi.mockResolvedValue(undefined)
  hookOverrides.useYVAuth = null
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
})

describe('useNoteEditor delete from edit', () => {
  it('uses the permanent message when no draft text is kept', async () => {
    signIn()
    const { result } = renderHook(() => useNoteEditor({ scope: JHN1 }), { wrapper })
    act(() => {
      expect(result.current.start(saved, 'John 1:1')).toBe(true)
    })
    let deleted = false
    await act(async () => {
      const pending = result.current.deleteFromEdit(false)
      expect(Alert.alert).toHaveBeenCalledWith(
        'Delete saved note?',
        'This note will be permanently deleted.',
        expect.any(Array),
        expect.anything(),
      )
      pressAlertButton('Delete saved note?', 'Delete')
      deleted = await pending
    })
    expect(deleteApi).toHaveBeenCalled()
    expect(deleted).toBe(true)
    expect(result.current.session).toBeNull()
  })

  it('uses the kept-draft message when caller keeps unsaved text', async () => {
    signIn()
    const { result } = renderHook(() => useNoteEditor({ scope: JHN1 }), { wrapper })
    act(() => {
      result.current.start(saved, 'John 1:1')
    })
    await act(async () => {
      const pending = result.current.deleteFromEdit(true)
      expect(Alert.alert).toHaveBeenCalledWith(
        'Delete saved note?',
        'This note will be permanently deleted. Your unsaved note text will be kept.',
        expect.any(Array),
        expect.anything(),
      )
      pressAlertButton('Delete saved note?', 'Cancel')
      expect(await pending).toBe(false)
    })
  })

  it('calls onDiscardClose only for a confirmed Close discard', () => {
    signIn()
    const onDiscardClose = jest.fn()
    const { result } = renderHook(() => useNoteEditor({ scope: JHN1, onDiscardClose }), { wrapper })
    act(() => {
      result.current.start(saved, 'John 1:1')
      result.current.setText('Changed')
    })
    act(() => {
      expect(result.current.requestDismiss('close')).toBe(true)
    })
    expect(onDiscardClose).not.toHaveBeenCalled()
    pressAlertButton('Discard note?', 'Discard')
    expect(onDiscardClose).toHaveBeenCalledTimes(1)

    act(() => {
      result.current.start(saved, 'John 1:1')
    })
    onDiscardClose.mockClear()
    act(() => {
      expect(result.current.requestDismiss('back')).toBe(false)
    })
    expect(onDiscardClose).not.toHaveBeenCalled()
  })
})