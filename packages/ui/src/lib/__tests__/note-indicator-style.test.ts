import { getTokens } from '../../theme/index'
import { withAlpha } from '../color'
import { noteIndicatorStyle } from '../note-indicator-style'

describe('noteIndicatorStyle', () => {
  const tokens = getTokens('light')

  it('is blue on a plain verse and neutral over a highlight', () => {
    const plain = noteIndicatorStyle({
      tokens,
      highlighted: false,
      fontSize: 18,
      accessibilityLabel: 'Note',
    })
    const over = noteIndicatorStyle({
      tokens,
      highlighted: true,
      fontSize: 18,
      accessibilityLabel: 'Note',
    })
    expect(plain.backgroundColor).toBe(withAlpha(tokens.noteIndicator, 0.55))
    expect(over.backgroundColor).toBe(withAlpha(tokens.noteIndicatorOverHighlight, 0.25))
    expect(plain.accessibilityLabel).toBe('Note')
  })

  it('keeps a 44pt hit area and grows it with the type', () => {
    expect(
      noteIndicatorStyle({ tokens, highlighted: false, fontSize: 16, accessibilityLabel: '' })
        .minimumHitSize,
    ).toBe(44)
    expect(
      noteIndicatorStyle({ tokens, highlighted: false, fontSize: 40, accessibilityLabel: '' })
        .minimumHitSize,
    ).toBe(60)
  })
})
