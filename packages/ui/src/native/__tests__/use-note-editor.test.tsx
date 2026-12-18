import {
  type HighlightScope,
  type HookOverrides,
  type Note,
} from '@youversion/platform-react-native-expo-core'
import { act, renderHook } from '@testing-library/react-native'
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

const hookOverrides: HookOverrides = {
  useYVAuth: null,
  useNotes: () => ({
    list: jest.fn(),
    get: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  }),
}

const wrapper = youVersionProviderWrapper('light', undefined, hookOverrides)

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

  it('drops the edit when the chapter changes', () => {
    signIn()
    const { result, rerender } = renderEditor()

    act(() => {
      expect(result.current.start(saved, 'John 1:1')).toBe(true)
    })

    rerender({ scope: JHN2 })
    expect(result.current.session).toBeNull()
  })
})
