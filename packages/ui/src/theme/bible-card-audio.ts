import { palette } from './palette'

/** Figma Themed Button (5930:6655) — 40px control when the version picker is hidden. */
export const BIBLE_CARD_AUDIO_DEFAULT_DIAMETER = 40

/**
 * Button default height. Audio matches the picker when both are shown.
 * Picker fill and size stay as they are.
 */
export const BIBLE_CARD_AUDIO_PICKER_ALIGNED_DIAMETER = 36

/** Figma pause Combined Shape height inside the 40px themed button. */
export const BIBLE_CARD_AUDIO_ICON_SIZE = BIBLE_CARD_AUDIO_DEFAULT_DIAMETER / 3

/** Ink play/pause on the version picker’s muted fill. */
export const BIBLE_CARD_AUDIO_BUTTON_INK = palette.gray50

/** Themed / host brand fill — Figma Themed Button & 4227:2984 use UI Dark/Text on the glyph. */
export const BIBLE_CARD_AUDIO_BUTTON_THEMED_FOREGROUND = palette.white

export const BIBLE_CARD_AUDIO_PROGRESS_COLOR = '#F23B22'

export const BIBLE_CARD_AUDIO_TRACK_COLOR = {
  light: '#E0DEDE',
  dark: '#4F4D4D',
} as const
