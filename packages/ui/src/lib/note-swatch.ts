import { mixSrgb } from '@youversion/platform-react-native-expo-core'

import type { Tokens } from '../theme/tokens'
import { palette } from '../theme/palette'
import { SHEET_SURFACE } from './native-sheet-theme'
import type { Theme } from './resolve-theme'

export const NOTE_SURFACE_TERTIARY = palette.gray10

/** The quiet fill behind note text in the sheet: the composer's input and a saved note's body. */
export function noteTertiaryFill(theme: Theme, tokens: Tokens): string {
  return theme === 'dark' ? tokens.muted : NOTE_SURFACE_TERTIARY
}

/** A note color as the sheet paints it: muted into the dark surface, as the highlight tray does. */
export function swatchFill(stored: string, theme: Theme): string {
  try {
    const mix = theme === 'dark' ? 0.2 : 1
    return `#${mixSrgb(stored, SHEET_SURFACE[theme], mix)}`
  } catch {
    return SHEET_SURFACE[theme]
  }
}
