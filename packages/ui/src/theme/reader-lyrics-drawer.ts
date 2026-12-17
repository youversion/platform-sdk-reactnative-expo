import { palette } from './palette'

/** Figma 4229:4043 / 5961:6762 — Lyrics audio card corner radius (all corners above tab bar). */
export const READER_LYRICS_DRAWER_RADIUS = 24

/** Space between the audio card and host bottom chrome (tab bar). */
export const READER_LYRICS_DRAWER_TAB_GAP = 10

/** Figma TabBar-shadow — DROP_SHADOW #00000014, radius 5. */
export const READER_LYRICS_DRAWER_SHADOW = {
  shadowColor: '#000000',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0.08,
  shadowRadius: 5,
  elevation: 4,
} as const

/** Figma Grayscale / Gray 20 — version abbreviation. */
export const READER_LYRICS_VERSION_MUTED = '#9EA1A2'

/** Figma UI Light/Text Muted — attribution line. */
export const READER_LYRICS_ATTRIBUTION_MUTED = '#777A7B'

/** Figma scrubber track Grayscale/Gray 15. */
export const READER_LYRICS_SCRUB_TRACK = '#D0D2D2'

/** Figma expressive orange playing bars (5961:6839). */
export const READER_LYRICS_PLAYING_BAR = palette.orange30Dm