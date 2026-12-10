import { palette } from './palette'

/** Figma Immersive FAB — 38px control on the Bible card header. */
export const BIBLE_CARD_AUDIO_DEFAULT_DIAMETER = 38

/** Figma `Icon` frame inside the 38px Immersive FAB (node 5459:13161). */
export const BIBLE_CARD_AUDIO_ICON_SIZE = 15.418

/** Figma `--button/primary` idle fill on a light card; matches the secondary version pill. */
export const BIBLE_CARD_AUDIO_BUTTON_BACKGROUND = {
  light: palette.gray10,
  /** Dark card: same `muted` family as the version pill; glyph stays white. */
  dark: palette.gray40,
} as const

/** Figma Immersive FAB while audio is playing (5794:6669 light / 5794:6670 dark). */
export const BIBLE_CARD_AUDIO_BUTTON_PLAYING_BACKGROUND = {
  light: palette.white,
  dark: palette.gray40,
} as const

/** Ink play/pause on light gray10 / white faces. */
export const BIBLE_CARD_AUDIO_BUTTON_INK = palette.gray50

/** Themed / host brand fill — Figma Themed Button & 4227:2984 use UI Dark/Text on the glyph. */
export const BIBLE_CARD_AUDIO_BUTTON_THEMED_FOREGROUND = palette.white

export const BIBLE_CARD_AUDIO_PROGRESS_COLOR = '#F23B22'

export const BIBLE_CARD_AUDIO_TRACK_COLOR = {
  light: '#E0DEDE',
  dark: '#4F4D4D',
} as const
