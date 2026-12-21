import { fireEvent, render, screen } from '@testing-library/react-native'
import { Pressable } from 'react-native'

import { useDeletedNoteIds } from '../use-deleted-note-ids'

const CHAPTER_1 = 'user|111|JHN|1'
const CHAPTER_2 = 'user|111|JHN|2'

// Each render's ids that survive the filter. The chapter-change render must
// already show the shared id. Waiting for a later render would also pass if
// the reset moved back into an effect.
const visibleOnRender: string[][] = []

function Probe({ scopeKey, noteIds }: { scopeKey: string; noteIds: readonly string[] }) {
  const [deletedIds, setDeletedIds] = useDeletedNoteIds(scopeKey)
  const visible = noteIds.filter((id) => !deletedIds.has(id))
  visibleOnRender.push(visible)
  return (
    <Pressable
      testID="hide-colored"
      onPress={() => {
        setDeletedIds((current) => new Set(current).add('colored'))
      }}
    />
  )
}

describe('useDeletedNoteIds', () => {
  beforeEach(() => {
    visibleOnRender.length = 0
  })

  it('drops a deleted id on the scope-change render, before effects', () => {
    const view = render(<Probe scopeKey={CHAPTER_1} noteIds={['colored']} />)
    fireEvent.press(screen.getByTestId('hide-colored'))
    expect(visibleOnRender.at(-1)).toEqual([])

    visibleOnRender.length = 0
    view.rerender(<Probe scopeKey={CHAPTER_2} noteIds={['colored']} />)

    expect(visibleOnRender.length).toBeGreaterThan(0)
    for (const visible of visibleOnRender) {
      expect(visible).toEqual(['colored'])
    }
  })
})
