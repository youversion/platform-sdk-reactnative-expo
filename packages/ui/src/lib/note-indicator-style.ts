import type { Tokens } from '../theme/tokens'
import type { VerseIndicatorStyle } from '../types/verse-hook-types'
import { withAlpha } from './color'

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
