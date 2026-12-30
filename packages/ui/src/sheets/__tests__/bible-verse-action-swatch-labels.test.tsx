/**
 * Swatch accessibility labels name the palette color ("Add yellow highlight").
 * A valid non-palette hex has no localized name and keeps the generic label.
 */
import { HIGHLIGHT_COLORS } from '@youversion/platform-react-native-expo-core'
import { render, screen } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import type { VerseActionSwatch } from '../../lib/verse-action-swatches'
import { defaultHookOverrides } from '../../test-utils/default-hook-overrides'
import { resetImpls, setImpl } from '../../test-utils/install-test-impls'
import { BibleVerseActionSheet } from '../bible-verse-action-sheet'
import { YouVersionProvider } from '../../youversion-provider'

const [YELLOW, GREEN, BLUE, ORANGE, PINK, PURPLE] = HIGHLIGHT_COLORS
const NON_PALETTE = 'fffe00'

const PALETTE_NAMES = [
  [YELLOW, 'yellow'],
  [GREEN, 'green'],
  [BLUE, 'blue'],
  [ORANGE, 'orange'],
  [PINK, 'pink'],
  [PURPLE, 'purple'],
] as const

function MockNativeSheet({ isOpen, children }: { isOpen: boolean; children: ReactNode }) {
  return isOpen ? <View testID="sheet">{children}</View> : null
}

function renderSheet(swatches: VerseActionSwatch[], locale = 'en') {
  return render(
    <YouVersionProvider
      appKey="test-key"
      theme="light"
      locale={locale}
      hookOverrides={defaultHookOverrides}
    >
      <BibleVerseActionSheet
        isOpen={true}
        reference="John 1:1"
        swatches={swatches}
        items={[{ kind: 'swatches' }, { kind: 'copy' }, { kind: 'share' }]}
        onSwatchPress={() => undefined}
        onActionPress={() => undefined}
        onClose={() => undefined}
        theme="light"
      />
    </YouVersionProvider>,
  )
}

function swatchLabel(state: 'apply' | 'remove', color: string): string {
  return screen.getByTestId(`bible-verse-action-swatch-${state}-${color}`).props.accessibilityLabel
}

function allSwatchLabels(): string[] {
  return screen
    .getAllByRole('button')
    .filter((node) => String(node.props.testID).startsWith('bible-verse-action-swatch-'))
    .map((node) => node.props.accessibilityLabel)
}

describe('BibleVerseActionSheet swatch labels', () => {
  beforeEach(() => {
    resetImpls()
    setImpl('NativeSheet', MockNativeSheet)
  })

  it.each(PALETTE_NAMES)('announces apply %s as "Add %s highlight"', (color, name) => {
    renderSheet([{ color, state: 'apply' }])

    expect(swatchLabel('apply', color)).toBe(`Add ${name} highlight`)
  })

  it.each(PALETTE_NAMES)('announces remove %s as "Remove %s highlight"', (color, name) => {
    renderSheet([{ color, state: 'remove' }])

    expect(swatchLabel('remove', color)).toBe(`Remove ${name} highlight`)
  })

  it('names every swatch in a full tray of remove and apply circles', () => {
    renderSheet([
      ...HIGHLIGHT_COLORS.map((color): VerseActionSwatch => ({ color, state: 'remove' })),
      ...HIGHLIGHT_COLORS.map((color): VerseActionSwatch => ({ color, state: 'apply' })),
    ])

    expect(allSwatchLabels()).toEqual([
      ...PALETTE_NAMES.map(([, name]) => `Remove ${name} highlight`),
      ...PALETTE_NAMES.map(([, name]) => `Add ${name} highlight`),
    ])
  })

  it('names an uppercase palette hex the same as its lowercase form', () => {
    renderSheet([{ color: 'FFEC5B', state: 'remove' }])

    expect(swatchLabel('remove', 'FFEC5B')).toBe('Remove yellow highlight')
  })

  it('keeps the generic clear label for a non-palette saved highlight', () => {
    renderSheet([{ color: NON_PALETTE, state: 'remove' }])

    expect(swatchLabel('remove', NON_PALETTE)).toBe('Clear highlight')
  })

  it('leaves no raw {{color}} placeholder in any swatch label', () => {
    renderSheet([
      { color: NON_PALETTE, state: 'remove' },
      ...HIGHLIGHT_COLORS.map((color): VerseActionSwatch => ({ color, state: 'remove' })),
      ...HIGHLIGHT_COLORS.map((color): VerseActionSwatch => ({ color, state: 'apply' })),
    ])

    const labels = allSwatchLabels()
    expect(labels).toHaveLength(13)
    for (const label of labels) {
      expect(label).not.toMatch(/\{\{|\}\}/)
      expect(label.trim()).not.toBe('')
    }
  })

  it('interpolates the localized color name in another locale', () => {
    renderSheet(
      [
        { color: YELLOW, state: 'apply' },
        { color: PINK, state: 'remove' },
      ],
      'es',
    )

    expect(swatchLabel('apply', YELLOW)).toBe('Agregar resaltado amarillo')
    expect(swatchLabel('remove', PINK)).toBe('Quitar resaltado rosa')
  })
})
