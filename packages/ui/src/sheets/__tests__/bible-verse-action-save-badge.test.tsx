/**
 * Save's note-count badge: hidden at zero, the count up to 99, then `99+`.
 * Save's accessibility label speaks the count; the badge itself stays silent.
 */
import { render, screen } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import { defaultHookOverrides } from '../../test-utils/default-hook-overrides'
import { resetImpls, setImpl } from '../../test-utils/install-test-impls'
import { BibleVerseActionSheet } from '../bible-verse-action-sheet'
import { YouVersionProvider } from '../../youversion-provider'

function MockNativeSheet({ isOpen, children }: { isOpen: boolean; children: ReactNode }) {
  return isOpen ? <View testID="sheet">{children}</View> : null
}

function renderSheet(saveNoteCount?: number) {
  return render(
    <YouVersionProvider appKey="test-key" theme="light" hookOverrides={defaultHookOverrides}>
      <BibleVerseActionSheet
        isOpen={true}
        reference="John 1:1"
        swatches={[]}
        items={[{ kind: 'save' }, { kind: 'copy' }, { kind: 'share' }]}
        onSwatchPress={() => undefined}
        onActionPress={() => undefined}
        onClose={() => undefined}
        saveNoteCount={saveNoteCount}
        theme="light"
      />
    </YouVersionProvider>,
  )
}

// Hidden from screen readers, so queries must opt in to see it.
const HIDDEN = { includeHiddenElements: true }

function saveLabel(): string {
  return screen.getByTestId('bible-verse-action-save').props.accessibilityLabel
}

beforeEach(() => {
  setImpl('NativeSheet', MockNativeSheet)
})

afterEach(() => {
  resetImpls()
})

describe('BibleVerseActionSheet Save badge', () => {
  it('keeps the badge from screen readers', async () => {
    renderSheet(2)
    await screen.findByTestId('bible-verse-action-save')
    expect(screen.queryByTestId('bible-verse-action-save-badge')).toBeNull()
  })

  it.each([undefined, 0])('shows no badge for a count of %s', async (count) => {
    renderSheet(count)
    await screen.findByTestId('bible-verse-action-save')
    expect(screen.queryByTestId('bible-verse-action-save-badge', HIDDEN)).toBeNull()
    expect(saveLabel()).toBe('Save')
  })

  it.each([
    [1, '1', 'Save, Notes: 1'],
    [12, '12', 'Save, Notes: 12'],
    [99, '99', 'Save, Notes: 99'],
    [100, '99+', 'Save, Notes: 100'],
  ])('shows %i as %s', async (count, shown, label) => {
    renderSheet(count)
    const badge = await screen.findByTestId('bible-verse-action-save-badge', HIDDEN)
    expect(badge).toHaveTextContent(shown)
    expect(saveLabel()).toBe(label)
  })

  it('badges Save only', async () => {
    renderSheet(2)
    await screen.findByTestId('bible-verse-action-save-badge', HIDDEN)
    expect(screen.getByTestId('bible-verse-action-copy').props.accessibilityLabel).toBe('Copy')
    expect(screen.getByTestId('bible-verse-action-share').props.accessibilityLabel).toBe('Share')
  })
})
