import { mixSrgb } from '@youversion/platform-react-native-expo-core'

import type { Tokens } from '../theme/tokens'
import { palette } from '../theme/palette'
import { SHEET_SURFACE } from './native-sheet-theme'
import type { Theme } from './resolve-theme'

export const NOTE_SURFACE_TERTIARY = palette.gray10

export function noteTertiaryFill(theme: Theme, tokens: Tokens): string {
  return theme === 'dark' ? tokens.muted : NOTE_SURFACE_TERTIARY
}

export function swatchFill(stored: string, theme: Theme): string {
  try {
    const mix = theme === 'dark' ? 0.2 : 1
    return `#${mixSrgb(stored, SHEET_SURFACE[theme], mix)}`
  } catch {
    return SHEET_SURFACE[theme]
  }
}
