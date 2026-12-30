import type { Note } from '@youversion/platform-react-native-expo-core'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { Platform, StyleSheet, View } from 'react-native'

import { resetImpls, setImpl } from '../../test-utils/install-test-impls'
import { mockBackHandler } from '../../test-utils/mock-back-handler'
import { youVersionProviderWrapper } from '../../test-utils/youversion-provider-wrapper'
import { BibleNoteComposer, type NoteSheetMode, type SavedNoteItem } from '../bible-note-composer'
import { SwipeToDelete } from '../swipe-to-delete'

const wrapper = youVersionProviderWrapper('light')

const colored: Note = {
  id: 'colored',
  content: 'First thought',
  status: 'private',
  color: 'FFEC5B',
  passage: { version_id: 111, passage_id: 'JHN.1.2' },
}
const other: Note = {
  id: 'other',
  content: 'Another',
  status: 'public',
  passage: { version_id: 111, passage_id: 'JHN.1.3' },
}

const savedNotes: readonly SavedNoteItem[] = [
  { note: colored, passage: 'JHN 1:2' },
  { note: other, passage: 'JHN 1:3' },
]

function MockNativeSheet({
  isOpen,
  children,
}: {
  isOpen: boolean
  children: ReactNode
}) {
  if (!isOpen) {
    return null
  }
  return <View testID="sheet">{children}</View>
}

const idleDraft = { title: 'JHN 1:2', text: '', visibility: 'private' as const, color: null }

type ComposerProps = Parameters<typeof BibleNoteComposer>[0]
type SharedProps = Partial<Omit<ComposerProps, keyof NoteSheetMode>>

const editMode: NoteSheetMode = { view: 'edit', canSave: true, onBack: () => undefined }

function composerProps(
  props: SharedProps = {},
  mode: NoteSheetMode = { view: 'create' },
): ComposerProps {
  return {
    isOpen: true,
    draft: idleDraft,
    saving: false,
    theme: 'light',
    onChangeText: () => undefined,
    onToggleVisibility: () => undefined,
    onSelectColor: () => undefined,
    onDismiss: () => undefined,
    onSave: () => undefined,
    openKey: 1,
    savedNotes,
    onDeleteSaved: async () => false,
    ...props,
    ...mode,
  }
}

function renderComposer(props?: SharedProps, mode?: NoteSheetMode) {
  return render(<BibleNoteComposer {...composerProps(props, mode)} />, { wrapper })
}

function keepOpenFlags() {
  return screen.UNSAFE_getAllByType(SwipeToDelete).map((row) => row.props.keepOpen)
}

beforeEach(() => {
  setImpl('NativeSheet', MockNativeSheet)
})

afterEach(() => {
  resetImpls()
})

describe('BibleNoteComposer saved list', () => {
  it('hides the saved list while the user types, and shows it again when the field is empty', () => {
    const view = renderComposer()
    expect(screen.getByTestId('bible-note-saved')).toBeTruthy()

    view.rerender(<BibleNoteComposer {...composerProps({ draft: { ...idleDraft, text: 'Typing' } })} />)
    expect(screen.queryByTestId('bible-note-saved')).toBeNull()

    view.rerender(<BibleNoteComposer {...composerProps()} />)
    expect(screen.getByTestId('bible-note-saved')).toBeTruthy()
  })

  it('hides the saved list while a note is loaded for edit', () => {
    renderComposer(
      {
        draft: { title: 'JHN 1:2', text: 'First thought', visibility: 'private', color: 'ffec5b' },
      },
      editMode,
    )
    expect(screen.queryByTestId('bible-note-saved')).toBeNull()
    expect(screen.getByTestId('bible-note-editor')).toBeTruthy()
  })

  it('closes an open swipe when the saved list hides, so no row stays swiped when it returns', () => {
    const view = renderComposer()
    expect(keepOpenFlags()).toEqual([true, true])

    const firstRow = screen.UNSAFE_getAllByType(SwipeToDelete)[0]
    act(() => {
      firstRow?.props.onSwipeStart?.()
    })
    expect(keepOpenFlags()).toEqual([true, false])

    fireEvent(screen.getByTestId('bible-note-saved-list'), 'scrollBeginDrag')
    expect(keepOpenFlags()).toEqual([false, false])

    view.rerender(<BibleNoteComposer {...composerProps({ draft: { ...idleDraft, text: 'Typing' } })} />)
    expect(screen.queryByTestId('bible-note-saved')).toBeNull()

    view.rerender(<BibleNoteComposer {...composerProps()} />)
    expect(keepOpenFlags()).toEqual([true, true])
  })

  it('closes the other saved-notes rows on a swipe, and every row on scroll', () => {
    renderComposer({}, { view: 'savedNotes' })
    expect(keepOpenFlags()).toEqual([true, true])

    const [first] = screen.UNSAFE_getAllByType(SwipeToDelete)
    act(() => {
      first?.props.onSwipeStart?.()
    })
    expect(keepOpenFlags()).toEqual([true, false])

    fireEvent(screen.getByTestId('bible-note-saved-list'), 'scrollBeginDrag')
    expect(keepOpenFlags()).toEqual([false, false])
  })

  it('forgets an open swipe when the saved-notes list leaves and comes back', () => {
    const view = renderComposer({}, { view: 'savedNotes' })
    const [first] = screen.UNSAFE_getAllByType(SwipeToDelete)
    act(() => {
      first?.props.onSwipeStart?.()
    })

    view.rerender(
      <BibleNoteComposer
        {...composerProps(
          {
            draft: { title: 'JHN 1:2', text: 'First thought', visibility: 'private', color: 'ffec5b' },
          },
          editMode,
        )}
      />,
    )
    expect(screen.queryByTestId('bible-note-saved')).toBeNull()

    view.rerender(<BibleNoteComposer {...composerProps({}, { view: 'savedNotes' })} />)
    expect(keepOpenFlags()).toEqual([true, true])
  })

  it('heads both saved lists with Previously saved', () => {
    const view = renderComposer()
    expect(screen.getByTestId('bible-note-saved-heading')).toHaveTextContent('Previously Saved')

    view.rerender(<BibleNoteComposer {...composerProps({}, { view: 'savedNotes' })} />)
    expect(screen.getByTestId('bible-note-saved-heading')).toHaveTextContent('Previously Saved')
  })

  it('keeps the saved-notes list limit steady as the list resizes', () => {
    renderComposer({}, { view: 'savedNotes' })
    const body = screen.getByTestId('bible-note-saved-notes')
    const list = screen.getByTestId('bible-note-saved-list')
    const layout = (height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width: 0, height } } })
    const listMax = () => StyleSheet.flatten(list.props.style).maxHeight

    // 600 of chrome around the list, in a 1294 body limit.
    fireEvent(body, 'layout', layout(1200))
    fireEvent(list, 'layout', layout(600))
    const settled = listMax()

    // The list shrinks, and the body with it: the limit must not move.
    fireEvent(body, 'layout', layout(700))
    fireEvent(list, 'layout', layout(100))
    expect(listMax()).toBe(settled)
  })
})

describe('BibleNoteComposer Android Back', () => {
  const originalOs = Platform.OS
  const setOs = (value: string) =>
    Object.defineProperty(Platform, 'OS', { configurable: true, enumerable: true, value })

  beforeEach(() => {
    // The real sheet, so its Back handling and the composer's meet.
    resetImpls()
    setOs('android')
  })

  afterEach(() => {
    jest.restoreAllMocks()
    setOs(originalOs)
  })

  function pressBackInEdit(arrange: (mode: NoteSheetMode, onDismiss: () => void) => void) {
    const back = mockBackHandler()
    const onBack = jest.fn()
    const onDismiss = jest.fn()
    arrange({ view: 'edit', canSave: true, onBack }, onDismiss)

    expect(back.pressBack()).toBe(true)

    expect(onBack).toHaveBeenCalledTimes(1)
    expect(onDismiss).not.toHaveBeenCalled()
  }

  it('leaves edit mode when the composer opens straight into it', () => {
    pressBackInEdit((mode, onDismiss) => {
      renderComposer({ onDismiss }, mode)
    })
  })

  it('leaves edit mode when the sheet opens later, already in it', () => {
    pressBackInEdit((mode, onDismiss) => {
      const view = renderComposer({ isOpen: false, onDismiss }, mode)
      view.rerender(<BibleNoteComposer {...composerProps({ onDismiss }, mode)} />)
    })
  })

  it('leaves edit mode after onDismiss changes identity', () => {
    pressBackInEdit((mode, onDismiss) => {
      const view = renderComposer({ onDismiss }, mode)
      view.rerender(
        <BibleNoteComposer {...composerProps({ onDismiss: () => onDismiss() }, mode)} />,
      )
    })
  })

  it('closes the sheet from the list, and stays put while saving', () => {
    const back = mockBackHandler()
    const onDismiss = jest.fn()
    const view = renderComposer({ onDismiss, saving: true })
    expect(back.pressBack()).toBe(true)
    expect(onDismiss).not.toHaveBeenCalled()

    view.rerender(<BibleNoteComposer {...composerProps({ onDismiss })} />)
    expect(back.pressBack()).toBe(true)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })
})
