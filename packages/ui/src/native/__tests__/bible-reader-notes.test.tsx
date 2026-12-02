/**
 * Save opens the note composer for the selection the reader was showing,
 * including a gap, and only after the action sheet has closed.
 */
import type { CreateNote, HookOverrides, Note } from '@youversion/platform-react-native-expo-core'
import { Portal } from '@rn-primitives/portal'
import { act, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native'

import type { BibleReaderVerseSelection } from '../../types/bible-ui-types'
import { signedOutAuth } from '../../test-utils/default-hook-overrides'
import { resetImpls, setImpl, stubImpl } from '../../test-utils/install-test-impls'
import { youVersionProviderWrapper } from '../../test-utils/youversion-provider-wrapper'
import { getTokens } from '../../theme'
import { BibleReader } from '../bible-reader'
import { emptyHighlights } from '../../test-utils/default-hook-overrides'

// Real portal: sheet content renders at the provider's host, outside the
// Reader's subtree, so context the Reader sets around a sheet is not inherited.
jest.unmock('@rn-primitives/portal')

const VERSION_ID = 111

const GAPPED: BibleReaderVerseSelection = {
  versionId: VERSION_ID,
  book: 'JHN',
  chapter: '1',
  verses: [1, 2, 4],
  passageIds: ['JHN.1.1', 'JHN.1.2', 'JHN.1.4'],
  reference: 'John 1:1-2,4',
  shareData: null,
}

const savedNote = {
  id: 'note-1',
  content: '',
  status: 'private',
  title: null,
  color: null,
  passage: { version_id: VERSION_ID, passage_id: 'JHN.1.1-2+JHN.1.4' },
  language_tag: null,
  tags: null,
} satisfies Note

const createNote = jest.fn(async (_token: string, _body: CreateNote) => savedNote)
const refreshHighlights = jest.fn(async () => undefined)

let mockNextVerseSelection: BibleReaderVerseSelection = GAPPED
let lastSelection: BibleReaderVerseSelection = GAPPED

function useHighlightPermissionFlow() {
  return {
    highlights: { ...emptyHighlights({ versionId: VERSION_ID, book: 'JHN', chapter: '1' }), refresh: refreshHighlights },
    isConfirming: false,
    apply: jest.fn(async () => ({ status: 'noop' as const })),
    confirm: jest.fn(),
    decline: jest.fn(),
    flowError: null,
  }
}

const hookOverrides: HookOverrides = {
  useYVAuth: null,
  useHighlightPermissionFlow,
  useNotes: () => ({
    list: jest.fn(),
    get: jest.fn(),
    create: createNote,
    update: jest.fn(),
    delete: jest.fn(),
  }),
}

function MockDOM(props: {
  onVerseSelect?: (selection: BibleReaderVerseSelection) => Promise<void>
  selectionRestore?: { seq: number; verses: readonly number[] } | null
}) {
  const restoreSeq = useRef(0)
  const onVerseSelect = props.onVerseSelect
  const selectionRestore = props.selectionRestore
  useEffect(() => {
    if (selectionRestore == null || selectionRestore.seq === restoreSeq.current) {
      return
    }
    restoreSeq.current = selectionRestore.seq
    void onVerseSelect?.({
      ...lastSelection,
      verses: [...selectionRestore.verses],
    })
  }, [onVerseSelect, selectionRestore])

  return (
    <Pressable
      testID="trigger-verse-select"
      onPress={() => {
        lastSelection = mockNextVerseSelection
        void onVerseSelect?.(mockNextVerseSelection)
      }}
    >
      <Text>Select</Text>
    </Pressable>
  )
}

function MockNativeSheet({
  isOpen,
  onClose,
  onClosed,
  children,
}: {
  isOpen: boolean
  onClose: () => void
  onClosed?: () => void
  children: ReactNode
}) {
  const wasOpen = useRef(false)
  const onClosedRef = useRef(onClosed)
  onClosedRef.current = onClosed
  const [open, setOpen] = useState(isOpen)
  const portalName = useId()

  useEffect(() => {
    if (isOpen) {
      wasOpen.current = true
      setOpen(true)
      return
    }
    if (!wasOpen.current) {
      return
    }
    wasOpen.current = false
    const id = setTimeout(() => {
      setOpen(false)
      onClosedRef.current?.()
    }, 0)
    return () => clearTimeout(id)
  }, [isOpen])

  if (!open) {
    return null
  }
  return (
    <Portal name={portalName} hostName="native-sheet-host">
      <View testID="sheet">
        <Pressable testID="sheet-dismiss" onPress={onClose}>
          <Text>Dismiss</Text>
        </Pressable>
        {children}
      </View>
    </Portal>
  )
}

const wrapper = youVersionProviderWrapper('light', undefined, hookOverrides)
const user = userEvent.setup()

function signedInWithNotes() {
  const auth = signedOutAuth({
    isAuthenticated: true,
    accessToken: 'token',
    userInfo: { id: 'user-1' },
    grantedScopes: ['read_notes', 'write_notes'],
    getAccessToken: async () => ({ status: 'ok', token: 'token', userId: 'user-1' }),
  })
  hookOverrides.useYVAuth = auth
  return auth
}

async function selectAndSave(selection: BibleReaderVerseSelection = GAPPED) {
  mockNextVerseSelection = selection
  await user.press(screen.getByTestId('trigger-verse-select'))
  await user.press(screen.getByTestId('bible-verse-action-save'))
  await screen.findByTestId('bible-note-composer')
}

beforeEach(() => {
  createNote.mockReset()
  createNote.mockResolvedValue(savedNote)
  refreshHighlights.mockClear()
  mockNextVerseSelection = GAPPED
  lastSelection = GAPPED
  hookOverrides.useYVAuth = null
  stubImpl('FootnoteContent', 'mock-footnote')
  stubImpl('BibleChapterPickerSheet', 'mock-chapter-picker-sheet')
  stubImpl('BibleVersionPickerSheet', 'mock-version-picker-sheet')
  stubImpl('BibleReaderSettingsSheet', 'mock-settings-sheet')
  stubImpl('BibleReaderSearchSheet', 'mock-search-sheet')
  stubImpl('HighlightConsentSheet', 'mock-consent-sheet')
  setImpl('BibleReaderNative', MockDOM)
  setImpl('NativeSheet', MockNativeSheet)
})

afterEach(() => {
  resetImpls()
  jest.restoreAllMocks()
})

describe('BibleReader notes composer', () => {
  it('omits Save when auth is unconfigured', async () => {
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(screen.getByTestId('trigger-verse-select'))

    expect(screen.getByTestId('bible-verse-action-sheet')).toBeTruthy()
    expect(screen.queryByTestId('bible-verse-action-save')).toBeNull()
    expect(screen.queryByTestId('bible-note-composer')).toBeNull()
    expect(screen.queryByTestId('sign-in-with-youversion-sheet')).toBeNull()
  })

  it('opens after the action sheet closes and keeps a gap in the passage', async () => {
    signedInWithNotes()
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(screen.getByTestId('trigger-verse-select'))
    expect(screen.queryByTestId('bible-note-composer')).toBeNull()

    await user.press(screen.getByTestId('bible-verse-action-save'))
    await screen.findByTestId('bible-note-composer')
    expect(screen.getByTestId('bible-note-reference')).toHaveTextContent('John 1:1-2,4')
    expect(screen.queryByTestId('bible-verse-action-sheet')).toBeNull()
  })

  it('labels color swatches like the highlight tray', async () => {
    signedInWithNotes()
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await selectAndSave()

    const yellow = screen.getByTestId('bible-note-color-ffec5b')
    expect(yellow.props.accessibilityLabel).toBe('Apply highlight')
    await user.press(yellow)
    expect(screen.getByTestId('bible-note-color-ffec5b').props.accessibilityLabel).toBe(
      'Clear highlight',
    )
  })

  it('follows the Reader theme override, not the provider scheme', async () => {
    signedInWithNotes()
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} theme="dark" />, { wrapper })
    await selectAndSave()

    const { color } = StyleSheet.flatten(screen.getByTestId('bible-note-reference').props.style)
    expect(color).toBe(getTokens('dark').mutedForeground)
  })

  it('caps the note box height so long notes scroll', async () => {
    signedInWithNotes()
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await selectAndSave()

    const { maxHeight } = StyleSheet.flatten(screen.getByTestId('bible-note-text').props.style)
    expect(maxHeight).toBeGreaterThan(0)
  })

  it('saves a passage with no text, then a public colored note, and refreshes highlights', async () => {
    signedInWithNotes()
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await selectAndSave()

    await user.press(screen.getByTestId('bible-note-save'))
    await waitFor(() => expect(createNote).toHaveBeenCalledTimes(1))
    const passageOnly = createNote.mock.calls[0]
    if (passageOnly === undefined) {
      throw new Error('expected a create')
    }
    expect(passageOnly[1]).toMatchObject({
      content: '',
      status: 'private',
      passage: { version_id: VERSION_ID, passage_id: 'JHN.1.1-2+JHN.1.4' },
    })
    expect(passageOnly[1]).not.toHaveProperty('color')
    await waitFor(() => expect(refreshHighlights).toHaveBeenCalledTimes(1))

    await selectAndSave()
    await user.press(screen.getByTestId('bible-note-visibility'))
    expect(screen.getByTestId('bible-note-visibility')).toHaveTextContent('Public')
    await user.press(screen.getByTestId('bible-note-color-ffec5b'))
    fireEvent.changeText(screen.getByTestId('bible-note-text'), 'A note')
    await user.press(screen.getByTestId('bible-note-save'))

    await waitFor(() => expect(createNote).toHaveBeenCalledTimes(2))
    const colored = createNote.mock.calls[1]
    if (colored === undefined) {
      throw new Error('expected a second create')
    }
    expect(colored[1]).toMatchObject({
      content: 'A note',
      status: 'public',
      color: 'ffec5b',
      passage: { version_id: VERSION_ID, passage_id: 'JHN.1.1-2+JHN.1.4' },
    })
    await waitFor(() => expect(refreshHighlights).toHaveBeenCalledTimes(2))
  })

  it('clears scopes and re-prompts instead of a generic error when save returns 401', async () => {
    const auth = signedInWithNotes()
    const signIn = jest.fn(async () => undefined)
    auth.signIn = signIn
    auth.invalidateGrantedScopes = jest.fn(() => {
      hookOverrides.useYVAuth = {
        ...auth,
        grantedScopes: null,
        signIn,
        invalidateGrantedScopes: auth.invalidateGrantedScopes,
      }
    })
    createNote.mockRejectedValueOnce(Object.assign(new Error('unauthorized'), { status: 401 }))
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const view = render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await selectAndSave()

    await user.press(screen.getByTestId('bible-note-save'))
    await waitFor(() => expect(createNote).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(auth.invalidateGrantedScopes).toHaveBeenCalledTimes(1))
    expect(alert.mock.calls.some((call) => call[0] === 'Error')).toBe(false)

    view.rerender(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />)
    await waitFor(() => expect(signIn).toHaveBeenCalled())
  })

  it('reuses the request id after a failed save and replaces it after an edit', async () => {
    signedInWithNotes()
    createNote.mockRejectedValueOnce(new Error('down'))
    jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await selectAndSave()

    await user.press(screen.getByTestId('bible-note-save'))
    await waitFor(() => expect(createNote).toHaveBeenCalledTimes(1))
    const failed = createNote.mock.calls[0]
    if (failed === undefined) {
      throw new Error('expected a create')
    }
    const requestId = failed[1].request_id
    expect(screen.getByTestId('bible-note-composer')).toBeTruthy()
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('Error', expect.any(String), expect.any(Array)))

    createNote.mockRejectedValueOnce(new Error('down'))
    await user.press(screen.getByTestId('bible-note-save'))
    await waitFor(() => expect(createNote).toHaveBeenCalledTimes(2))
    const retried = createNote.mock.calls[1]
    if (retried === undefined) {
      throw new Error('expected a retry')
    }
    expect(retried[1].request_id).toBe(requestId)
    expect(screen.getByTestId('bible-note-composer')).toBeTruthy()

    fireEvent.changeText(screen.getByTestId('bible-note-text'), 'Edited')
    createNote.mockResolvedValueOnce({ ...savedNote, content: 'Edited' })
    await user.press(screen.getByTestId('bible-note-save'))
    await waitFor(() => expect(createNote).toHaveBeenCalledTimes(3))
    const edited = createNote.mock.calls[2]
    if (edited === undefined) {
      throw new Error('expected an edited create')
    }
    expect(edited[1].content).toBe('Edited')
    expect(edited[1].request_id).not.toBe(requestId)
  })

  it('asks before discarding unsaved text', async () => {
    signedInWithNotes()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await selectAndSave()
    fireEvent.changeText(screen.getByTestId('bible-note-text'), 'Keep me')
    await user.press(screen.getByTestId('bible-note-cancel'))

    await waitFor(() => expect(alert).toHaveBeenCalled())
    const buttons = alert.mock.calls[0]?.[2]
    const discard = buttons?.find((button) => button.text === 'Discard')
    expect(alert.mock.calls[0]?.[0]).toBe('Discard note?')
    expect(screen.getByTestId('bible-note-composer')).toBeTruthy()
    await act(async () => {
      discard?.onPress?.()
    })
    await waitFor(() => expect(screen.queryByTestId('bible-note-composer')).toBeNull())
  })

  it('restores the action sheet when sign-in is declined', async () => {
    const signIn = jest.fn(async () => undefined)
    hookOverrides.useYVAuth = signedOutAuth({ signIn })
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(screen.getByTestId('trigger-verse-select'))
    await user.press(screen.getByTestId('bible-verse-action-save'))

    await screen.findByTestId('sign-in-with-youversion-sheet')
    expect(signIn).not.toHaveBeenCalled()
    await user.press(screen.getByTestId('sign-in-with-youversion-decline'))

    await screen.findByTestId('bible-verse-action-reference')
    expect(screen.getByTestId('bible-verse-action-reference')).toHaveTextContent('John 1:1-2,4')
    expect(screen.queryByTestId('bible-note-composer')).toBeNull()
  })

  it('alerts and restores the action sheet when sign-in throws', async () => {
    const signIn = jest.fn(async () => {
      throw new Error('network')
    })
    hookOverrides.useYVAuth = signedOutAuth({ signIn })
    jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(screen.getByTestId('trigger-verse-select'))
    await user.press(screen.getByTestId('bible-verse-action-save'))

    await screen.findByTestId('sign-in-with-youversion-sheet')
    await user.press(screen.getByTestId('sign-in-with-youversion-confirm'))

    await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1))
    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith('Error', expect.any(String), expect.any(Array)),
    )
    await screen.findByTestId('bible-verse-action-reference')
    expect(screen.getByTestId('bible-verse-action-reference')).toHaveTextContent('John 1:1-2,4')
    expect(screen.queryByTestId('bible-note-composer')).toBeNull()
  })

  it('opens the composer after sign-in grants write_notes and ignores an older attempt', async () => {
    const auth = signedOutAuth()
    let resolveFirst: (() => void) | undefined
    const first = new Promise<void>((resolve) => {
      resolveFirst = resolve
    })
    let calls = 0
    hookOverrides.useYVAuth = auth

    let resolveSecond: (() => void) | undefined
    const second = new Promise<void>((resolve) => {
      resolveSecond = resolve
    })
    auth.signIn = jest.fn(() => {
      calls += 1
      if (calls === 1) {
        return first
      }
      return second
    })

    const view = render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(screen.getByTestId('trigger-verse-select'))
    await user.press(screen.getByTestId('bible-verse-action-save'))
    await screen.findByTestId('sign-in-with-youversion-sheet')
    await user.press(screen.getByTestId('sign-in-with-youversion-confirm'))
    await waitFor(() => expect(auth.signIn).toHaveBeenCalledTimes(1))

    view.rerender(<BibleReader book="JHN" chapter="2" versionId={VERSION_ID} />)
    view.rerender(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />)
    await user.press(screen.getByTestId('trigger-verse-select'))
    await user.press(screen.getByTestId('bible-verse-action-save'))
    await screen.findByTestId('sign-in-with-youversion-sheet')
    await user.press(screen.getByTestId('sign-in-with-youversion-confirm'))
    await waitFor(() => expect(auth.signIn).toHaveBeenCalledTimes(2))

    const granted = signedOutAuth({
      isAuthenticated: true,
      accessToken: 'token',
      userInfo: { id: 'user-1' },
      grantedScopes: ['read_notes', 'write_notes'],
      getAccessToken: async () => ({ status: 'ok', token: 'token', userId: 'user-1' }),
      signIn: auth.signIn,
    })
    await act(async () => {
      hookOverrides.useYVAuth = granted
      resolveFirst?.()
      view.rerender(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />)
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(screen.queryByTestId('bible-note-composer')).toBeNull()

    await act(async () => {
      hookOverrides.useYVAuth = { ...granted }
      resolveSecond?.()
      view.rerender(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />)
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    await screen.findByTestId('bible-note-composer')
  })

  it('keeps a newer draft when an older save finishes its token lookup late', async () => {
    const auth = signedInWithNotes()
    let resolveLookup: ((value: { status: 'ok'; token: string; userId: string }) => void) | undefined
    auth.getAccessToken = () =>
      new Promise((resolve) => {
        resolveLookup = resolve
      })
    const view = render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await selectAndSave()
    await user.press(screen.getByTestId('bible-note-save'))

    auth.userInfo = { id: 'user-2' }
    view.rerender(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />)
    await waitFor(() => expect(screen.queryByTestId('bible-note-composer')).toBeNull())

    await selectAndSave()
    await act(async () => {
      resolveLookup?.({ status: 'ok', token: 'token', userId: 'user-2' })
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(screen.getByTestId('bible-note-composer')).toBeTruthy()
    expect(createNote).not.toHaveBeenCalled()
  })

  it('clears the composer when the account changes', async () => {
    const auth = signedInWithNotes()
    const view = render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await selectAndSave()

    auth.userInfo = { id: 'user-2' }
    view.rerender(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />)
    await waitFor(() => expect(screen.queryByTestId('bible-note-composer')).toBeNull())
  })
})
