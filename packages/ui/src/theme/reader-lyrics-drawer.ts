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

/** The web drawer's scrubber thumb: Tailwind shadow-sm. */
export const READER_LYRICS_SCRUB_THUMB_SHADOW = {
  shadowColor: palette.gray50,
  shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.15,
  shadowRadius: 2,
  elevation: 2,
} as const
