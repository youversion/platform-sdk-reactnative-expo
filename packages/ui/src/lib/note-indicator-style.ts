import type { Tokens } from '../theme/tokens'
import type { VerseIndicatorStyle } from '../types/verse-hook-types'
import { withAlpha } from './color'

/**
 * Swift's note marker: translucent blue on plain text, a quiet neutral over a highlight so
 * the highlight color still reads. The hit area scales with the type, as in Swift.
 */
export function noteIndicatorStyle(options: {
  tokens: Tokens
  highlighted: boolean
  fontSize: number
  accessibilityLabel: string
}): VerseIndicatorStyle {
  const { tokens, highlighted, fontSize, accessibilityLabel } = options
  return {
    backgroundColor: highlighted
      ? withAlpha(tokens.noteIndicatorOverHighlight, 0.25)
      : withAlpha(tokens.noteIndicator, 0.55),
    minimumHitSize: Math.max(44, Math.round(fontSize * 1.5)),
    inlinePadding: true,
    accessibilityLabel,
  }
}
