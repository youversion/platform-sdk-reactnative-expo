import type { Note } from '@youversion/platform-react-native-expo-core'
import { fireEvent, render, screen } from '@testing-library/react-native'

import { youVersionProviderWrapper } from '../../test-utils/youversion-provider-wrapper'
import { SavedNoteCard } from '../saved-note-card'

const wrapper = youVersionProviderWrapper('light')
// The measuring copy and the toggle are hidden from screen readers on purpose.
const hidden = { includeHiddenElements: true }

const note: Note = { id: 'n1', content: 'A long note', status: 'private' }

function renderCard() {
  render(<SavedNoteCard note={note} passage="John 3:16" now={0} theme="light" />, { wrapper })
}

function layOut(lineCount: number) {
  const lines = Array.from({ length: lineCount }, () => ({ text: 'line' }))
  fireEvent(screen.getByTestId('saved-note-measure-n1', hidden), 'textLayout', {
    nativeEvent: { lines },
  })
}

function visibleText() {
  return screen.getAllByText('A long note')[0]
}

describe('SavedNoteCard', () => {
  it('offers no toggle when the note fits in six lines', () => {
    renderCard()
    layOut(6)
    expect(screen.queryByTestId('saved-note-toggle-n1', hidden)).toBeNull()
    expect(visibleText()).toHaveProp('numberOfLines', 6)
  })

  it('expands a cut-off note in place and collapses it again', () => {
    renderCard()
    layOut(7)
    const toggle = screen.getByTestId('saved-note-toggle-n1', hidden)
    expect(toggle).toHaveTextContent('More')

    fireEvent.press(toggle)
    expect(visibleText()).not.toHaveProp('numberOfLines')
    expect(toggle).toHaveTextContent('Less')

    fireEvent.press(toggle)
    expect(visibleText()).toHaveProp('numberOfLines', 6)
    expect(toggle).toHaveTextContent('More')
  })

  it('opens on a tap, but not from More or while disabled', () => {
    const onEdit = jest.fn()
    const view = render(
      <SavedNoteCard note={note} passage="John 3:16" now={0} theme="light" onEdit={onEdit} />,
      { wrapper },
    )
    layOut(7)
    fireEvent.press(screen.getByTestId('saved-note-toggle-n1', hidden))
    expect(onEdit).not.toHaveBeenCalled()

    fireEvent.press(screen.getByTestId('saved-note-n1'))
    expect(onEdit).toHaveBeenCalledTimes(1)

    view.rerender(
      <SavedNoteCard
        note={note}
        passage="John 3:16"
        now={0}
        theme="light"
        disabled
        onEdit={onEdit}
      />,
    )
    fireEvent.press(screen.getByTestId('saved-note-n1'))
    expect(onEdit).toHaveBeenCalledTimes(1)
  })
})
