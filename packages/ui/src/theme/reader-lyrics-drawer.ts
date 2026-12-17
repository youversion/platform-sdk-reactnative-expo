import { palette } from './palette'

/** Figma 4229:4043 / 5961:6762 — Lyrics audio card corner radius (all corners above tab bar). */
export const READER_LYRICS_DRAWER_RADIUS = 24

/** Space between the audio card and host bottom chrome (tab bar). */
export const READER_LYRICS_DRAWER_TAB_GAP = 10

/** Figma TabBar-shadow — 8% black, radius 5. */
export const READER_LYRICS_DRAWER_SHADOW = {
  shadowColor: palette.gray50,
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0.08,
  shadowRadius: 5,
  elevation: 4,
} as const

/** Figma expressive orange playing bars (5961:6839). */
export const READER_LYRICS_PLAYING_BAR = palette.orange30Dm