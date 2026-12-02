import { mixSrgb } from '@youversion/platform-react-native-expo-core'

import { SHEET_SURFACE } from './native-sheet-theme'
import type { Theme } from './resolve-theme'

/** A note color as the sheet paints it: muted into the dark surface, as the highlight tray does. */
export function swatchFill(stored: string, theme: Theme): string {
  try {
    const mix = theme === 'dark' ? 0.2 : 1
    return `#${mixSrgb(stored, SHEET_SURFACE[theme], mix)}`
  } catch {
    return SHEET_SURFACE[theme]
  }
}
