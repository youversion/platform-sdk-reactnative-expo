/**
 * Save opens the note composer for the selection the reader was showing,
 * including a gap, and only after the action sheet has closed.
 */
import {
  onNotesChanged,
  type CreateNote,
  type HookOverrides,
  type Note,
  type NotePage,
  type NotePassage,
  type NotesChange,
  type UpdateNote,
} from '@youversion/platform-react-native-expo-core'
import { Portal } from '@rn-primitives/portal'
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
  within,
} from '@testing-library/react-native'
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

const createNote = jest.fn(async (_token: string, body: CreateNote): Promise<Note> => ({
  ...savedNote,
  content: body.content,
  status: body.status,
  color: body.color ?? null,
  passage: body.passage ?? savedNote.passage,
}))
const listNotes = jest.fn(async (): Promise<NotePage> => ({ data: [], next_page_token: null }))
const updateNote = jest.fn(
  async (_token: string, _noteId: string, _body: UpdateNote): Promise<Note> => savedNote,
)
const deleteNote = jest.fn(
  async (
    _token: string,
    _noteId: string,
    _passage?: NotePassage,
    _color?: string | null,
  ): Promise<void> => undefined,
)

let mockNextVerseSelection: BibleReaderVerseSelection = GAPPED
let lastSelection: BibleReaderVerseSelection = GAPPED
const indicatorPressHandlers = new Set<unknown>()

function useHighlightPermissionFlow() {
  return {
    highlights: emptyHighlights({ versionId: VERSION_ID, book: 'JHN', chapter: '1' }),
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
    list: listNotes,
    get: jest.fn(),
    create: createNote,
    update: updateNote,
    delete: deleteNote,
  }),
}

function MockDOM(props: {
  onVerseSelect?: (selection: BibleReaderVerseSelection) => Promise<void>
  selectionRestore?: { seq: number; verses: readonly number[] } | null
  hasNote?: (verse: number) => boolean
  onNoteIndicatorPress?: (verse: number) => void
}) {
  const restoreSeq = useRef(0)
  if (props.onNoteIndicatorPress !== undefined) {
    indicatorPressHandlers.add(props.onNoteIndicatorPress)
  }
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

  const marked = [1, 2, 3, 4, 5].filter((verse) => props.hasNote?.(verse) === true)
  return (
    <>
      {marked.map((verse) => (
        <Pressable
          key={verse}
          testID={`note-marker-${verse}`}
          onPress={() => props.onNoteIndicatorPress?.(verse)}
        >
          <Text>{`Note ${verse}`}</Text>
        </Pressable>
      ))}
      <Pressable
        testID="trigger-verse-select"
        onPress={() => {
          lastSelection = mockNextVerseSelection
          void onVerseSelect?.(mockNextVerseSelection)
        }}
      >
        <Text>Select</Text>
      </Pressable>
    </>
  )
}

// The last open sheet's content-panning flag; Android hands a scrolling list's drags to that pan.
let openSheetContentPanning: boolean | undefined
// The last open sheet's `dismissible`; false means only its own buttons close it.
let openSheetDismissible: boolean | undefined

function MockNativeSheet({
  isOpen,
  onClose,
  onClosed,
  enableContentPanningGesture,
  dismissible = true,
  children,
}: {
  isOpen: boolean
  onClose: () => void
  onClosed?: () => void
  enableContentPanningGesture?: boolean
  dismissible?: boolean
  children: ReactNode
}) {
  if (isOpen) {
    openSheetContentPanning = enableContentPanningGesture
    openSheetDismissible = dismissible
  }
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
  createNote.mockImplementation(async (_token: string, body: CreateNote): Promise<Note> => ({
    ...savedNote,
    content: body.content,
    status: body.status,
    color: body.color ?? null,
    passage: body.passage ?? savedNote.passage,
  }))
  listNotes.mockReset()
  listNotes.mockResolvedValue({ data: [], next_page_token: null })
  updateNote.mockReset()
  updateNote.mockResolvedValue(savedNote)
  deleteNote.mockReset()
  deleteNote.mockResolvedValue(undefined)
  mockNextVerseSelection = GAPPED
  lastSelection = GAPPED
  indicatorPressHandlers.clear()
  openSheetContentPanning = undefined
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
    expect(yellow.props.accessibilityLabel).toBe('Add yellow highlight')
    await user.press(yellow)
    expect(screen.getByTestId('bible-note-color-ffec5b').props.accessibilityLabel).toBe(
      'Remove yellow highlight',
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

  it('saves a passage with no text, then a public colored note, and raises notes-changed', async () => {
    const changes: NotesChange[] = []
    const stop = onNotesChanged((change) => changes.push(change))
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
    await waitFor(() => expect(changes).toHaveLength(1))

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
    await waitFor(() => expect(changes).toHaveLength(2))
    stop()
    const passage = { version_id: VERSION_ID, passage_id: 'JHN.1.1-2+JHN.1.4' }
    expect(changes).toEqual([
      { type: 'create', noteId: 'note-1', passage, affectsHighlights: false, userId: 'user-1' },
      { type: 'create', noteId: 'note-1', passage, affectsHighlights: true, userId: 'user-1' },
    ])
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
    expect(signIn).not.toHaveBeenCalled()

    view.rerender(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />)
    await screen.findByTestId('sign-in-with-youversion-sheet')
    await user.press(screen.getByTestId('sign-in-with-youversion-confirm'))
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
    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith(
        'Error',
        expect.any(String),
        expect.any(Array),
        expect.objectContaining({ cancelable: true, onDismiss: expect.any(Function) }),
      ),
    )
    expect(Alert.alert).toHaveBeenCalledTimes(1)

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

    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1))
    const buttons = alert.mock.calls[0]?.[2]
    const discard = buttons?.find((button) => button.text === 'Discard')
    expect(alert.mock.calls[0]?.[0]).toBe('Discard note?')
    expect(alert.mock.calls[0]?.[3]).toEqual(
      expect.objectContaining({ cancelable: true, onDismiss: expect.any(Function) }),
    )
    expect(screen.getByTestId('bible-note-composer')).toBeTruthy()
    await act(async () => {
      discard?.onPress?.()
    })
    await waitFor(() => expect(screen.queryByTestId('bible-note-composer')).toBeNull())
  })

  it('clears discard confirm when Android dismisses the alert without a button', async () => {
    signedInWithNotes()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await selectAndSave()
    fireEvent.changeText(screen.getByTestId('bible-note-text'), 'Keep me')
    await user.press(screen.getByTestId('bible-note-cancel'))

    await waitFor(() => expect(alert).toHaveBeenCalled())
    const onDismiss = alert.mock.calls[0]?.[3]?.onDismiss
    if (onDismiss === undefined) {
      throw new Error('expected onDismiss on the discard confirm')
    }

    await act(async () => {
      onDismiss()
    })
    expect(screen.getByTestId('bible-note-composer')).toBeTruthy()

    alert.mockClear()
    await user.press(screen.getByTestId('bible-note-cancel'))
    await waitFor(() => expect(alert).toHaveBeenCalled())
    expect(alert.mock.calls[0]?.[0]).toBe('Discard note?')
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
    let resolveLookup:
      | ((value: { status: 'ok'; token: string; userId: string }) => void)
      | undefined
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

describe('BibleReader saved notes', () => {
  const now = Date.now()
  const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString()
  const single: Note = {
    id: 'single',
    content: 'On verse two',
    status: 'private',
    color: 'ffec5b',
    passage: { version_id: VERSION_ID, passage_id: 'JHN.1.2' },
    created_dt: ago(120),
  }
  const range: Note = {
    id: 'range',
    content: 'Across a range',
    status: 'public',
    passage: { version_id: VERSION_ID, passage_id: 'JHN.1.1-3' },
    created_dt: ago(5),
  }
  const gapped: Note = {
    id: 'gapped',
    content: 'With a gap',
    status: 'private',
    passage: { version_id: VERSION_ID, passage_id: 'JHN.1.2+JHN.1.5' },
    created_dt: ago(60),
  }

  function serve(notes: Note[]) {
    listNotes.mockResolvedValue({ data: notes, next_page_token: null })
  }

  it('marks single, range, and gapped notes on their verses only', async () => {
    signedInWithNotes()
    serve([single, range, gapped])
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })

    await screen.findByTestId('note-marker-1')
    for (const verse of [1, 2, 3, 5]) {
      expect(screen.getByTestId(`note-marker-${verse}`)).toBeTruthy()
    }
    expect(screen.queryByTestId('note-marker-4')).toBeNull()
  })

  it('opens the saved-notes list for a marker tap, newest first', async () => {
    signedInWithNotes()
    serve([single, range, gapped])
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })

    await user.press(await screen.findByTestId('note-marker-2'))
    const sheet = within(await screen.findByTestId('bible-note-saved-notes'))
    expect(sheet.getByTestId('bible-note-saved-reference')).toHaveTextContent('JHN 1:2')
    expect(screen.queryByTestId('bible-note-text')).toBeNull()
    const saved = within(sheet.getByTestId('bible-note-saved'))
    expect(saved.getByText('Previously Saved')).toBeTruthy()
    const cards = screen.getAllByTestId(/^saved-note-(range|gapped|single)$/)
    expect(cards.map((card) => card.props.testID)).toEqual([
      'saved-note-range',
      'saved-note-gapped',
      'saved-note-single',
    ])
    expect(saved.getByText('You added a note on JHN 1:1-3')).toBeTruthy()
    expect(saved.getByText('You added a note on JHN 1:2, 5')).toBeTruthy()
    expect(screen.getByTestId('saved-note-color-single')).toBeTruthy()
    expect(screen.queryByTestId('saved-note-color-range')).toBeNull()
    expect(saved.getByText('2 hours ago')).toBeTruthy()
  })

  it('leaves the saved list its drags instead of the sheet', async () => {
    signedInWithNotes()
    serve([single, range, gapped])
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })

    await user.press(await screen.findByTestId('note-marker-2'))
    await screen.findByTestId('bible-note-saved')
    expect(openSheetContentPanning).toBe(false)
  })

  it('names the book in a marker draft when the toolbar is hidden', async () => {
    signedInWithNotes()
    serve([single, range])
    const realFetch = global.fetch
    jest.spyOn(global, 'fetch').mockImplementation((input, init) => {
      const url = input instanceof Request ? input.url : String(input)
      if (url.includes(`/v1/bibles/${VERSION_ID}/books`)) {
        const books = [{ id: 'JHN', title: 'John', chapters: [{ id: '1' }] }]
        return Promise.resolve(
          new Response(JSON.stringify({ data: books }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        )
      }
      return realFetch(input, init)
    })
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} showToolbar={false} />, {
      wrapper,
    })

    await user.press(await screen.findByTestId('note-marker-2'))
    const sheet = within(await screen.findByTestId('bible-note-saved-notes'))
    await waitFor(() =>
      expect(sheet.getByTestId('bible-note-saved-reference')).toHaveTextContent('John 1:2'),
    )
    expect(screen.getByText('You added a note on John 1:1-3')).toBeTruthy()
  })

  it('badges Save with the notes on the selected verses, each counted once', async () => {
    signedInWithNotes()
    serve([single, range, gapped])
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await screen.findByTestId('note-marker-1')

    // Verses 1, 2, and 4: the range and the gapped note each cover two of them.
    mockNextVerseSelection = GAPPED
    await user.press(screen.getByTestId('trigger-verse-select'))
    expect(
      screen.getByTestId('bible-verse-action-save-badge', { includeHiddenElements: true }),
    ).toHaveTextContent('3')
    expect(screen.getByTestId('bible-verse-action-save').props.accessibilityLabel).toBe(
      'Save, Notes: 3',
    )
  })

  it('shows no badge on Save when the selected verses have no notes', async () => {
    signedInWithNotes()
    // Verse 5 is outside the selection of verses 1, 2, and 4.
    serve([{ ...single, passage: { version_id: VERSION_ID, passage_id: 'JHN.1.5' } }])
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await screen.findByTestId('note-marker-5')

    await user.press(screen.getByTestId('trigger-verse-select'))
    expect(screen.getByTestId('bible-verse-action-save')).toBeTruthy()
    expect(
      screen.queryByTestId('bible-verse-action-save-badge', { includeHiddenElements: true }),
    ).toBeNull()
    expect(screen.getByTestId('bible-verse-action-save').props.accessibilityLabel).toBe('Save')
  })

  it('opens saved notes with read access alone without signing in', async () => {
    const auth = signedInWithNotes()
    auth.grantedScopes = ['read_notes']
    const signIn = jest.fn(async () => undefined)
    auth.signIn = signIn
    serve([single])
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })

    await user.press(await screen.findByTestId('note-marker-2'))
    await screen.findByTestId('bible-note-saved-notes')
    expect(screen.getByTestId('saved-note-single')).toBeTruthy()
    expect(signIn).not.toHaveBeenCalled()
  })

  it('asks for write access on Save when the user only has read_notes', async () => {
    const auth = signedInWithNotes()
    auth.grantedScopes = ['read_notes']
    const signIn = jest.fn(async () => undefined)
    auth.signIn = signIn
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    mockNextVerseSelection = GAPPED
    await user.press(screen.getByTestId('trigger-verse-select'))
    await user.press(screen.getByTestId('bible-verse-action-save'))
    await screen.findByTestId('sign-in-with-youversion-sheet')
    await user.press(screen.getByTestId('sign-in-with-youversion-confirm'))
    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith({ scopes: ['read_notes', 'write_notes'] }),
    )
    expect(createNote).not.toHaveBeenCalled()
    expect(screen.queryByTestId('bible-note-composer')).toBeNull()
  })

  it('hands a marker tap off through the action sheet when a selection is open', async () => {
    signedInWithNotes()
    serve([single])
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(screen.getByTestId('trigger-verse-select'))
    expect(screen.getByTestId('bible-verse-action-sheet')).toBeTruthy()

    await user.press(await screen.findByTestId('note-marker-2'))
    await screen.findByTestId('bible-note-saved-notes')
    expect(screen.queryByTestId('bible-verse-action-sheet')).toBeNull()
    expect(screen.getByTestId('saved-note-single')).toBeTruthy()
  })

  it('holds a marker tap until a closing action sheet has finished closing', async () => {
    signedInWithNotes()
    serve([single])
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    const marker = await screen.findByTestId('note-marker-2')
    await user.press(screen.getByTestId('trigger-verse-select'))

    act(() => {
      fireEvent.press(screen.getByTestId('sheet-dismiss'))
    })
    act(() => {
      fireEvent.press(marker)
    })
    expect(screen.queryByTestId('bible-note-saved-notes')).toBeNull()
    await screen.findByTestId('bible-note-saved-notes')
    expect(screen.queryByTestId('bible-verse-action-sheet')).toBeNull()
  })

  it('opens a marker tap at once when an empty action row shows no sheet', async () => {
    signedInWithNotes()
    serve([single])
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} verseActions={[]} />, {
      wrapper,
    })
    await user.press(screen.getByTestId('trigger-verse-select'))
    expect(screen.queryByTestId('bible-verse-action-sheet')).toBeNull()

    await user.press(await screen.findByTestId('note-marker-2'))
    await screen.findByTestId('bible-note-saved-notes')
    expect(screen.getByTestId('saved-note-single')).toBeTruthy()
  })

  it('keeps one marker handler while composing so blocks do not repaint', async () => {
    signedInWithNotes()
    serve([single])
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })

    await selectAndSave()
    await user.type(await screen.findByTestId('bible-note-text'), 'Typing')
    expect(indicatorPressHandlers.size).toBe(1)
  })

  it('shows no saved notes in a Save draft opened after a marker draft', async () => {
    signedInWithNotes()
    serve([single])
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(await screen.findByTestId('note-marker-2'))
    expect(await screen.findByTestId('bible-note-saved')).toBeTruthy()
    await user.press(screen.getByTestId('bible-note-close'))
    await waitFor(() => expect(screen.queryByTestId('bible-note-saved-notes')).toBeNull())

    await selectAndSave()
    expect(screen.getByTestId('bible-note-reference')).toHaveTextContent('John 1:1-2,4')
    expect(screen.queryByTestId('bible-note-saved')).toBeNull()
  })

  it('ignores a marker tap while a draft is open and keeps its saved notes', async () => {
    signedInWithNotes()
    serve([single, range])
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(await screen.findByTestId('note-marker-2'))
    const sheet = within(await screen.findByTestId('bible-note-saved-notes'))
    await screen.findByTestId('saved-note-single')
    const verseTwoReference = /^(JHN|John) 1:2$/
    await waitFor(() =>
      expect(sheet.getByTestId('bible-note-saved-reference')).toHaveTextContent(verseTwoReference),
    )

    await user.press(screen.getByTestId('note-marker-1'))
    const sheetAfterMarker = within(await screen.findByTestId('bible-note-saved-notes'))
    await waitFor(() =>
      expect(sheetAfterMarker.getByTestId('bible-note-saved-reference')).toHaveTextContent(
        verseTwoReference,
      ),
    )
    expect(sheetAfterMarker.getByTestId('saved-note-single')).toBeTruthy()
  })

  it('ignores a marker tap while a Save hand-off is pending', async () => {
    signedInWithNotes()
    serve([single])
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    const marker = await screen.findByTestId('note-marker-2')
    await user.press(screen.getByTestId('trigger-verse-select'))

    act(() => {
      fireEvent.press(screen.getByTestId('bible-verse-action-save'))
    })
    act(() => {
      fireEvent.press(marker)
    })
    await screen.findByTestId('bible-note-composer')
    expect(screen.getByTestId('bible-note-reference')).toHaveTextContent('John 1:1-2,4')
    expect(screen.queryByTestId('bible-note-saved')).toBeNull()
  })

  it('drops a marker hand-off when the chapter changes before the sheet closes', async () => {
    signedInWithNotes()
    serve([single])
    const view = render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    const marker = await screen.findByTestId('note-marker-2')
    await user.press(screen.getByTestId('trigger-verse-select'))

    act(() => {
      fireEvent.press(marker)
    })
    view.rerender(<BibleReader book="JHN" chapter="2" versionId={VERSION_ID} />)
    // Let the closing sheet fire `onClosed`.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(screen.queryByTestId('bible-verse-action-sheet')).toBeNull()
    expect(screen.queryByTestId('bible-note-composer')).toBeNull()

    await selectAndSave({
      ...GAPPED,
      chapter: '2',
      passageIds: ['JHN.2.1', 'JHN.2.2', 'JHN.2.4'],
      reference: 'John 2:1-2,4',
    })
    expect(screen.getByTestId('bible-note-reference')).toHaveTextContent('John 2:1-2,4')
    expect(screen.queryByTestId('bible-note-saved')).toBeNull()
  })

  it('clears markers when the account changes', async () => {
    const auth = signedInWithNotes()
    serve([single])
    const view = render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await screen.findByTestId('note-marker-2')

    listNotes.mockReturnValue(new Promise(() => undefined))
    auth.userInfo = { id: 'user-2' }
    auth.getAccessToken = async () => ({ status: 'ok', token: 'token-2', userId: 'user-2' })
    view.rerender(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />)
    await waitFor(() => expect(screen.queryByTestId('note-marker-2')).toBeNull())
  })

  it('reloads markers after a note is saved', async () => {
    signedInWithNotes()
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await waitFor(() => expect(listNotes).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('note-marker-1')).toBeNull()

    serve([{ ...savedNote, created_dt: ago(0) }])
    await selectAndSave()
    await user.press(screen.getByTestId('bible-note-save'))
    await screen.findByTestId('note-marker-4')
    expect(screen.getByTestId('note-marker-1')).toBeTruthy()
    expect(screen.queryByTestId('note-marker-3')).toBeNull()
  })
})

describe('BibleReader edit and delete saved notes', () => {
  const colored: Note = {
    id: 'colored',
    content: 'First thought',
    status: 'private',
    color: 'FFEC5B',
    passage: { version_id: VERSION_ID, passage_id: 'JHN.1.2' },
    created_dt: new Date(Date.now() - 60_000).toISOString(),
  }
  const crossChapter: Note = {
    id: 'cross',
    content: 'Spans chapters',
    status: 'public',
    passage: { version_id: VERSION_ID, passage_id: 'JHN.1.2-JHN.2.3' },
    created_dt: new Date(Date.now() - 120_000).toISOString(),
  }

  // The swipe's Delete is hidden from screen readers, which use the card's action.
  const HIDDEN = { includeHiddenElements: true }

  function pressAlertButton(
    alert: jest.SpiedFunction<typeof Alert.alert>,
    title: string,
    label: string,
  ) {
    const call = alert.mock.calls.find((args) => args[0] === title)
    const buttons = call?.[2]
    const button = buttons?.find((candidate) => candidate.text === label)
    if (button === undefined) {
      throw new Error(`no "${label}" button on "${title}"`)
    }
    return act(async () => {
      button.onPress?.()
    })
  }

  async function openEditor(noteId: string) {
    await user.press(await screen.findByTestId('note-marker-2'))
    await screen.findByTestId('bible-note-saved-notes')
    await user.press(screen.getByTestId(`saved-note-${noteId}`))
    await screen.findByTestId('bible-note-editor')
  }

  // The composer's body while a saved note is loaded into it.
  const editorView = () => within(screen.getByTestId('bible-note-editor'))

  beforeEach(() => {
    listNotes.mockResolvedValue({ data: [colored, crossChapter], next_page_token: null })
  })

  it('loads a tapped saved note into the composer, with its text, visibility, color, and passage', async () => {
    signedInWithNotes()
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('cross')

    // One sheet: the composer itself switches to the note.
    expect(screen.queryByTestId('bible-note-composer')).toBeNull()
    expect(editorView().getByTestId('bible-note-reference')).toHaveTextContent(
      /^(JHN|John) 1:2-2:3$/,
    )
    expect(screen.getByDisplayValue('Spans chapters')).toBeTruthy()
    expect(editorView().getByTestId('bible-note-visibility')).toHaveTextContent('Public')
    expect(editorView().queryByTestId('bible-note-saved')).toBeNull()
  })

  it('shows the saved note text in the edit field when a card loads', async () => {
    signedInWithNotes()
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('colored')
    expect(screen.getByDisplayValue('First thought')).toBeTruthy()
  })

  it('keeps Save disabled until a field changes, and again after the change is reverted', async () => {
    signedInWithNotes()
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('colored')

    const save = () => editorView().getByTestId('bible-note-save')
    // The saved color is uppercase; the swatch still shows it selected.
    expect(
      editorView().getByTestId('bible-note-color-ffec5b').props.accessibilityState,
    ).toMatchObject({
      selected: true,
    })
    expect(save()).toBeDisabled()

    fireEvent.changeText(editorView().getByTestId('bible-note-text'), 'Second thought')
    expect(save()).toBeEnabled()
    fireEvent.changeText(editorView().getByTestId('bible-note-text'), 'First thought')
    expect(save()).toBeDisabled()

    fireEvent.changeText(editorView().getByTestId('bible-note-text'), '')
    expect(save()).toBeDisabled()
  })

  it('PATCHes only the changed fields, then returns to a new note and reloads the notes', async () => {
    signedInWithNotes()
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('cross')
    const loadsBefore = listNotes.mock.calls.length

    fireEvent.changeText(editorView().getByTestId('bible-note-text'), 'Rewritten')
    await user.press(editorView().getByTestId('bible-note-save'))

    await waitFor(() => expect(updateNote).toHaveBeenCalledTimes(1))
    expect(updateNote).toHaveBeenCalledWith('token', 'cross', { content: 'Rewritten' })
    await waitFor(() => expect(screen.queryByTestId('bible-note-editor')).toBeNull())
    expect(screen.getByTestId('bible-note-saved-notes')).toBeTruthy()
    await waitFor(() => expect(listNotes.mock.calls.length).toBeGreaterThan(loadsBefore))
  })

  it('sends an explicit null when the color is removed', async () => {
    signedInWithNotes()
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('colored')

    await user.press(editorView().getByTestId('bible-note-color-ffec5b'))
    await user.press(editorView().getByTestId('bible-note-visibility'))
    await user.press(editorView().getByTestId('bible-note-save'))

    await waitFor(() => expect(updateNote).toHaveBeenCalledTimes(1))
    expect(updateNote).toHaveBeenCalledWith('token', 'colored', { color: null, status: 'public' })
  })

  it('keeps the edit open with its changes after a failed save', async () => {
    signedInWithNotes()
    updateNote.mockRejectedValueOnce(new Error('down'))
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('colored')

    fireEvent.changeText(editorView().getByTestId('bible-note-text'), 'Keep me')
    await user.press(editorView().getByTestId('bible-note-save'))

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('Error', expect.any(String), expect.any(Array)),
    )
    expect(alert).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('bible-note-editor')).toBeTruthy()
    expect(screen.getByDisplayValue('Keep me')).toBeTruthy()
    expect(editorView().getByTestId('bible-note-save')).toBeEnabled()
  })

  it('asks for write access on Save and keeps the edit when the grant is cancelled', async () => {
    const auth = signedInWithNotes()
    auth.grantedScopes = ['read_notes']
    const signIn = jest.fn(async () => undefined)
    auth.signIn = signIn
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('colored')

    fireEvent.changeText(editorView().getByTestId('bible-note-text'), 'Keep me')
    await user.press(editorView().getByTestId('bible-note-save'))

    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith({ scopes: ['read_notes', 'write_notes'] }),
    )
    expect(updateNote).not.toHaveBeenCalled()
    expect(screen.getByDisplayValue('Keep me')).toBeTruthy()
    await waitFor(() => expect(editorView().getByTestId('bible-note-save')).toBeEnabled())
  })

  it('backs out to the saved list, asking first only when the edit changed something', async () => {
    signedInWithNotes()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('colored')

    fireEvent.changeText(editorView().getByTestId('bible-note-text'), 'Changed')
    await user.press(editorView().getByTestId('bible-note-back'))
    expect(alert).toHaveBeenCalledWith('Discard note?', expect.any(String), expect.any(Array))
    expect(screen.getByTestId('bible-note-editor')).toBeTruthy()
    await pressAlertButton(alert, 'Discard note?', 'Discard')
    await waitFor(() => expect(screen.queryByTestId('bible-note-editor')).toBeNull())
    expect(screen.getByTestId('bible-note-saved-notes')).toBeTruthy()
    expect(screen.getByTestId('saved-note-colored')).toBeTruthy()

    alert.mockClear()
    await user.press(screen.getByTestId('saved-note-colored'))
    await screen.findByTestId('bible-note-editor')
    await user.press(editorView().getByTestId('bible-note-back'))
    expect(alert).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByTestId('bible-note-editor')).toBeNull())
    expect(screen.getByTestId('bible-note-saved-notes')).toBeTruthy()
    expect(updateNote).not.toHaveBeenCalled()
  })

  it('locks the sheet while a note is loaded, and unlocks it on Back', async () => {
    signedInWithNotes()
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(await screen.findByTestId('note-marker-2'))
    await screen.findByTestId('bible-note-saved-notes')
    expect(openSheetDismissible).toBe(true)

    await user.press(screen.getByTestId('saved-note-colored'))
    await screen.findByTestId('bible-note-editor')
    expect(openSheetDismissible).toBe(false)

    await user.press(screen.getByTestId('bible-note-back'))
    await waitFor(() => expect(screen.queryByTestId('bible-note-editor')).toBeNull())
    expect(openSheetDismissible).toBe(true)
  })

  it('asks before discarding a changed edit when the sheet is dismissed', async () => {
    signedInWithNotes()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(await screen.findByTestId('note-marker-2'))
    await screen.findByTestId('bible-note-saved-notes')
    await user.press(screen.getByTestId('saved-note-colored'))
    await screen.findByTestId('bible-note-editor')

    fireEvent.changeText(screen.getByTestId('bible-note-text'), 'Changed while editing')
    await user.press(screen.getByTestId('sheet-dismiss'))

    expect(alert).toHaveBeenCalledWith(
      'Discard note?',
      expect.any(String),
      expect.any(Array),
    )
    expect(screen.getByTestId('bible-note-editor')).toBeTruthy()
    expect(screen.getByTestId('bible-note-text').props.value).toBe('Changed while editing')
  })

  it('deletes a swiped note only after confirmation and drops it from the list', async () => {
    signedInWithNotes()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(await screen.findByTestId('note-marker-2'))
    await screen.findByTestId('bible-note-saved-notes')

    await user.press(screen.getByTestId('saved-note-swipe-colored-delete', HIDDEN))
    expect(alert).toHaveBeenCalledWith(
      'Delete saved note?',
      expect.any(String),
      expect.any(Array),
      expect.anything(),
    )
    await pressAlertButton(alert, 'Delete saved note?', 'Cancel')
    expect(deleteNote).not.toHaveBeenCalled()
    expect(screen.getByTestId('saved-note-colored')).toBeTruthy()

    alert.mockClear()
    listNotes.mockResolvedValue({ data: [crossChapter], next_page_token: null })
    await user.press(screen.getByTestId('saved-note-swipe-colored-delete', HIDDEN))
    await pressAlertButton(alert, 'Delete saved note?', 'Delete')

    await waitFor(() =>
      expect(deleteNote).toHaveBeenCalledWith(
        'token',
        'colored',
        colored.passage,
        colored.color,
      ),
    )
    await waitFor(() => expect(screen.queryByTestId('saved-note-colored')).toBeNull())
    expect(screen.getByTestId('saved-note-cross')).toBeTruthy()
    expect(screen.getByTestId('bible-note-saved-notes')).toBeTruthy()
  })

  it('keeps a delete that Android also dismisses after Delete', async () => {
    signedInWithNotes()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(await screen.findByTestId('note-marker-2'))
    await screen.findByTestId('bible-note-saved-notes')

    listNotes.mockResolvedValue({ data: [crossChapter], next_page_token: null })
    await user.press(screen.getByTestId('saved-note-swipe-colored-delete', HIDDEN))
    const call = alert.mock.calls.find((args) => args[0] === 'Delete saved note?')
    const deleteButton = call?.[2]?.find((button) => button.text === 'Delete')
    const onDismiss = call?.[3]?.onDismiss
    if (deleteButton?.onPress === undefined || onDismiss === undefined) {
      throw new Error('expected Delete and onDismiss on the confirm')
    }

    await act(async () => {
      deleteButton.onPress?.()
      onDismiss()
    })

    await waitFor(() =>
      expect(deleteNote).toHaveBeenCalledWith(
        'token',
        'colored',
        colored.passage,
        colored.color,
      ),
    )
    await waitFor(() => expect(screen.queryByTestId('saved-note-colored')).toBeNull())
  })

  it('ignores a second delete while the confirm is still up', async () => {
    signedInWithNotes()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(await screen.findByTestId('note-marker-2'))
    await screen.findByTestId('bible-note-saved-notes')

    await user.press(screen.getByTestId('saved-note-swipe-colored-delete', HIDDEN))
    expect(alert).toHaveBeenCalledTimes(1)
    await user.press(screen.getByTestId('saved-note-swipe-cross-delete', HIDDEN))
    expect(alert).toHaveBeenCalledTimes(1)
    expect(deleteNote).not.toHaveBeenCalled()
  })

  it('keeps the note and shows an error when the delete fails', async () => {
    signedInWithNotes()
    deleteNote.mockRejectedValueOnce(new Error('down'))
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(await screen.findByTestId('note-marker-2'))
    await screen.findByTestId('bible-note-saved-notes')

    await user.press(screen.getByTestId('saved-note-swipe-colored-delete', HIDDEN))
    await pressAlertButton(alert, 'Delete saved note?', 'Delete')

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('Error', expect.any(String), expect.any(Array)),
    )
    expect(screen.getByTestId('saved-note-colored')).toBeTruthy()
  })

  it('re-prompts for write access, keeping the edit, when an edit save returns 401', async () => {
    const auth = signedInWithNotes()
    const signIn = jest.fn(async () => undefined)
    auth.signIn = signIn
    auth.invalidateGrantedScopes = jest.fn()
    updateNote.mockRejectedValueOnce(Object.assign(new Error('unauthorized'), { status: 401 }))
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('colored')

    fireEvent.changeText(editorView().getByTestId('bible-note-text'), 'Keep me')
    await user.press(editorView().getByTestId('bible-note-save'))

    await waitFor(() => expect(auth.invalidateGrantedScopes).toHaveBeenCalledTimes(1))
    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith({ scopes: ['read_notes', 'write_notes'] }),
    )
    expect(alert.mock.calls.some((call) => call[0] === 'Error')).toBe(false)
    expect(screen.getByDisplayValue('Keep me')).toBeTruthy()
  })

  it('re-prompts for write access and keeps the note when a delete returns 403', async () => {
    const auth = signedInWithNotes()
    const signIn = jest.fn(async () => undefined)
    auth.signIn = signIn
    auth.invalidateGrantedScopes = jest.fn()
    deleteNote.mockRejectedValueOnce(Object.assign(new Error('forbidden'), { status: 403 }))
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(await screen.findByTestId('note-marker-2'))
    await screen.findByTestId('bible-note-saved-notes')

    await user.press(screen.getByTestId('saved-note-swipe-colored-delete', HIDDEN))
    await pressAlertButton(alert, 'Delete saved note?', 'Delete')

    await waitFor(() => expect(auth.invalidateGrantedScopes).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(signIn).toHaveBeenCalled())
    expect(alert.mock.calls.some((call) => call[0] === 'Error')).toBe(false)
    expect(screen.getByTestId('saved-note-colored')).toBeTruthy()
  })

  it('shows an error instead of asking again when the re-granted edit save is refused too', async () => {
    const auth = signedInWithNotes()
    const signIn = jest.fn(async () => undefined)
    auth.signIn = signIn
    auth.invalidateGrantedScopes = jest.fn()
    const unauthorized = Object.assign(new Error('unauthorized'), { status: 401 })
    updateNote.mockRejectedValueOnce(unauthorized).mockRejectedValueOnce(unauthorized)
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('colored')

    fireEvent.changeText(editorView().getByTestId('bible-note-text'), 'Keep me')
    await user.press(editorView().getByTestId('bible-note-save'))
    await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(editorView().getByTestId('bible-note-save')).toBeEnabled())

    await user.press(editorView().getByTestId('bible-note-save'))
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('Error', expect.any(String), expect.any(Array)),
    )
    expect(signIn).toHaveBeenCalledTimes(1)
    expect(screen.getByDisplayValue('Keep me')).toBeTruthy()
  })

  it('shows an error instead of asking again when a re-granted delete is refused too', async () => {
    const auth = signedInWithNotes()
    const signIn = jest.fn(async () => undefined)
    auth.signIn = signIn
    auth.invalidateGrantedScopes = jest.fn()
    const forbidden = Object.assign(new Error('forbidden'), { status: 403 })
    deleteNote.mockRejectedValueOnce(forbidden).mockRejectedValueOnce(forbidden)
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(await screen.findByTestId('note-marker-2'))
    await screen.findByTestId('bible-note-saved-notes')

    await user.press(screen.getByTestId('saved-note-swipe-colored-delete', HIDDEN))
    await pressAlertButton(alert, 'Delete saved note?', 'Delete')
    await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1))

    alert.mockClear()
    await user.press(screen.getByTestId('saved-note-swipe-colored-delete', HIDDEN))
    await pressAlertButton(alert, 'Delete saved note?', 'Delete')
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('Error', expect.any(String), expect.any(Array)),
    )
    expect(signIn).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('saved-note-colored')).toBeTruthy()
  })

  it('closes the editor when the account changes mid-edit', async () => {
    const auth = signedInWithNotes()
    const view = render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('colored')

    auth.userInfo = { id: 'user-2' }
    auth.getAccessToken = async () => ({ status: 'ok', token: 'token-2', userId: 'user-2' })
    view.rerender(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />)
    await waitFor(() => expect(screen.queryByTestId('bible-note-editor')).toBeNull())
    expect(updateNote).not.toHaveBeenCalled()
  })

  it('locks the edit while its delete is running, and leaves a later sheet alone', async () => {
    signedInWithNotes()
    listNotes.mockResolvedValue({ data: [colored], next_page_token: null })
    let resolveDelete: (() => void) | undefined
    deleteNote.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveDelete = resolve
      }),
    )
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const view = render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('colored')

    await user.press(editorView().getByTestId('bible-note-delete'))
    await pressAlertButton(alert, 'Delete saved note?', 'Delete')
    await waitFor(() => expect(deleteNote).toHaveBeenCalledTimes(1))

    const field = editorView().getByTestId('bible-note-text')
    expect(field.props.editable).toBe(false)
    expect(field.props.value).toBe('First thought')
    fireEvent.changeText(field, 'Changed during delete')
    expect(editorView().getByTestId('bible-note-text').props.value).toBe('First thought')
    expect(editorView().getByTestId('bible-note-save')).toBeDisabled()
    expect(editorView().getByTestId('bible-note-close')).toBeDisabled()
    expect(updateNote).not.toHaveBeenCalled()

    view.rerender(<BibleReader book="JHN" chapter="2" versionId={VERSION_ID} />)
    await waitFor(() => expect(screen.queryByTestId('bible-note-editor')).toBeNull())

    mockNextVerseSelection = {
      ...GAPPED,
      chapter: '2',
      verses: [1],
      passageIds: ['JHN.2.1'],
      reference: 'John 2:1',
    }
    await user.press(screen.getByTestId('trigger-verse-select'))
    await user.press(screen.getByTestId('bible-verse-action-save'))
    await screen.findByTestId('bible-note-composer')

    await act(async () => {
      resolveDelete?.()
    })
    await waitFor(() => expect(deleteNote).toHaveBeenCalledTimes(1))
    expect(screen.getByTestId('bible-note-composer')).toBeTruthy()
    expect(screen.queryByTestId('bible-note-editor')).toBeNull()
  })

  it('closes an empty saved list after Back, once the last note is deleted', async () => {
    signedInWithNotes()
    listNotes.mockResolvedValue({ data: [colored], next_page_token: null })
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('colored')

    await user.press(editorView().getByTestId('bible-note-back'))
    await waitFor(() => expect(screen.queryByTestId('bible-note-editor')).toBeNull())
    expect(screen.getByTestId('bible-note-saved-notes')).toBeTruthy()

    await user.press(screen.getByTestId('saved-note-swipe-colored-delete', HIDDEN))
    await pressAlertButton(alert, 'Delete saved note?', 'Delete')

    await waitFor(() => expect(screen.queryByTestId('bible-note-saved-notes')).toBeNull())
    expect(deleteNote).toHaveBeenCalledWith('token', 'colored', colored.passage, colored.color)
  })

  it('keeps changed text as a new note for the same passage after Delete', async () => {
    signedInWithNotes()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('cross')

    fireEvent.changeText(editorView().getByTestId('bible-note-text'), 'Keep this')
    await user.press(editorView().getByTestId('bible-note-delete'))
    expect(alert).toHaveBeenCalledWith(
      'Delete saved note?',
      'This note will be permanently deleted. Your unsaved note text will be kept.',
      expect.any(Array),
      expect.anything(),
    )
    listNotes.mockResolvedValue({ data: [colored], next_page_token: null })
    await pressAlertButton(alert, 'Delete saved note?', 'Delete')

    const composer = within(await screen.findByTestId('bible-note-composer'))
    expect(screen.queryByTestId('bible-note-editor')).toBeNull()
    expect(composer.getByTestId('bible-note-reference')).toHaveTextContent(/^(JHN|John) 1:2-2:3$/)
    expect(composer.getByTestId('bible-note-text').props.value).toBe('Keep this')
    expect(createNote).not.toHaveBeenCalled()

    // Clearing the text stays in Create, not back to the saved list.
    fireEvent.changeText(composer.getByTestId('bible-note-text'), '')
    expect(screen.queryByTestId('bible-note-saved-notes')).toBeNull()
    fireEvent.changeText(composer.getByTestId('bible-note-text'), 'Keep this')

    await user.press(composer.getByTestId('bible-note-save'))
    await waitFor(() => expect(createNote).toHaveBeenCalledTimes(1))
    expect(createNote).toHaveBeenCalledWith(
      'token',
      expect.objectContaining({
        content: 'Keep this',
        status: 'public',
        passage: crossChapter.passage,
      }),
    )
    expect(updateNote).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByTestId('bible-note-composer')).toBeNull())
  })

  it('uses the permanent message when the text did not change', async () => {
    signedInWithNotes()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('colored')

    await user.press(editorView().getByTestId('bible-note-visibility'))
    await user.press(editorView().getByTestId('bible-note-delete'))
    expect(alert).toHaveBeenCalledWith(
      'Delete saved note?',
      'This note will be permanently deleted.',
      expect.any(Array),
      expect.anything(),
    )
  })

  describe('deleting the last cached note from Edit', () => {
    const another: Note = {
      id: 'another',
      content: 'Loaded by the refresh',
      status: 'private',
      passage: { version_id: VERSION_ID, passage_id: 'JHN.1.2' },
      created_dt: new Date(Date.now() - 30_000).toISOString(),
    }

    // Deletes `colored` from Edit, with the refresh it starts held open.
    async function deleteWithRefreshHeld() {
      signedInWithNotes()
      listNotes.mockResolvedValue({ data: [colored], next_page_token: null })
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
      render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
      await openEditor('colored')

      let finishRefresh: ((page: NotePage) => void) | undefined
      let failRefresh: ((error: Error) => void) | undefined
      listNotes.mockReturnValueOnce(
        new Promise<NotePage>((resolve, reject) => {
          finishRefresh = resolve
          failRefresh = reject
        }),
      )
      const listedBefore = listNotes.mock.calls.length
      await user.press(editorView().getByTestId('bible-note-delete'))
      await pressAlertButton(alert, 'Delete saved note?', 'Delete')
      await waitFor(() => expect(listNotes.mock.calls.length).toBeGreaterThan(listedBefore))
      await waitFor(() => expect(screen.queryByTestId('bible-note-editor')).toBeNull())
      return {
        finishRefresh: (page: NotePage) =>
          act(async () => {
            finishRefresh?.(page)
          }),
        failRefresh: (error: Error) =>
          act(async () => {
            failRefresh?.(error)
          }),
      }
    }

    it('stays open while the refresh loads, and shows a note it returns', async () => {
      const { finishRefresh } = await deleteWithRefreshHeld()
      expect(screen.getByTestId('bible-note-saved-notes')).toBeTruthy()
      expect(screen.getByTestId('bible-note-saved-loading')).toBeTruthy()

      await finishRefresh({ data: [another], next_page_token: null })
      expect(await screen.findByTestId('saved-note-another')).toBeTruthy()
      expect(screen.getByTestId('bible-note-saved-notes')).toBeTruthy()
    })

    it('offers a retry when the refresh fails, and shows a note the retry returns', async () => {
      const { failRefresh } = await deleteWithRefreshHeld()
      await failRefresh(new Error('Network request failed'))
      expect(screen.getByTestId('bible-note-saved-notes')).toBeTruthy()
      expect(screen.getByTestId('bible-note-saved-error')).toBeTruthy()
      expect(screen.getByTestId('bible-note-close')).toBeEnabled()

      listNotes.mockResolvedValue({ data: [another], next_page_token: null })
      await user.press(screen.getByTestId('bible-note-saved-retry'))
      expect(await screen.findByTestId('saved-note-another')).toBeTruthy()
      expect(screen.queryByTestId('bible-note-saved-error')).toBeNull()
    })

    it('closes after a retry that comes back empty', async () => {
      const { failRefresh } = await deleteWithRefreshHeld()
      await failRefresh(new Error('Network request failed'))

      listNotes.mockResolvedValue({ data: [], next_page_token: null })
      await user.press(screen.getByTestId('bible-note-saved-retry'))
      await waitFor(() => expect(screen.queryByTestId('bible-note-saved-notes')).toBeNull())
    })

    it('can be closed while the retry is on offer', async () => {
      const { failRefresh } = await deleteWithRefreshHeld()
      await failRefresh(new Error('Network request failed'))
      await user.press(screen.getByTestId('bible-note-close'))
      await waitFor(() => expect(screen.queryByTestId('bible-note-saved-notes')).toBeNull())
    })

    it('closes when the refresh loses read access', async () => {
      const { failRefresh } = await deleteWithRefreshHeld()
      await failRefresh(Object.assign(new Error('Forbidden'), { status: 403 }))
      await waitFor(() => expect(screen.queryByTestId('bible-note-saved-notes')).toBeNull())
    })

    it('closes once the refresh comes back empty', async () => {
      const { finishRefresh } = await deleteWithRefreshHeld()
      expect(screen.getByTestId('bible-note-saved-notes')).toBeTruthy()

      await finishRefresh({ data: [], next_page_token: null })
      await waitFor(() => expect(screen.queryByTestId('bible-note-saved-notes')).toBeNull())
    })
  })

  it('closes the editor when the chapter changes mid-edit', async () => {
    signedInWithNotes()
    const view = render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('colored')

    view.rerender(<BibleReader book="JHN" chapter="2" versionId={VERSION_ID} />)
    await waitFor(() => expect(screen.queryByTestId('bible-note-editor')).toBeNull())
    expect(updateNote).not.toHaveBeenCalled()
  })

  it('hides the saved list while a note is loaded', async () => {
    signedInWithNotes()
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await openEditor('colored')

    fireEvent.changeText(editorView().getByTestId('bible-note-text'), '')
    expect(screen.queryByTestId('saved-note-colored', HIDDEN)).toBeNull()
  })

  it('opens the card as a button and offers Delete as its accessibility action', async () => {
    signedInWithNotes()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(await screen.findByTestId('note-marker-2'))
    const card = await screen.findByTestId('saved-note-colored')

    expect(card.props.accessibilityRole).toBe('button')
    expect(card.props.accessibilityActions).toEqual([{ name: 'delete', label: 'Delete' }])
    fireEvent(card, 'accessibilityAction', { nativeEvent: { actionName: 'delete' } })
    expect(alert).toHaveBeenCalledWith(
      'Delete saved note?',
      expect.any(String),
      expect.any(Array),
      expect.anything(),
    )
    // The confirm holds deletingId, which disables the cards until it settles.
    await pressAlertButton(alert, 'Delete saved note?', 'Cancel')

    await user.press(card)
    await screen.findByTestId('bible-note-editor')
  })

  it('shows a note that shares a deleted id after the chapter changes', async () => {
    signedInWithNotes()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const view = render(<BibleReader book="JHN" chapter="1" versionId={VERSION_ID} />, { wrapper })
    await user.press(await screen.findByTestId('note-marker-2'))
    await screen.findByTestId('bible-note-saved-notes')

    listNotes.mockResolvedValue({ data: [crossChapter], next_page_token: null })
    await user.press(screen.getByTestId('saved-note-swipe-colored-delete', HIDDEN))
    await pressAlertButton(alert, 'Delete saved note?', 'Delete')
    await waitFor(() => expect(screen.queryByTestId('saved-note-colored')).toBeNull())

    const sameIdOnNextChapter: Note = {
      ...colored,
      passage: { version_id: VERSION_ID, passage_id: 'JHN.2.2' },
    }
    listNotes.mockResolvedValue({ data: [sameIdOnNextChapter], next_page_token: null })
    view.rerender(<BibleReader book="JHN" chapter="2" versionId={VERSION_ID} />)

    await screen.findByTestId('note-marker-2')
    await user.press(screen.getByTestId('note-marker-2'))
    expect(await screen.findByTestId('saved-note-colored')).toBeTruthy()
  })
})
