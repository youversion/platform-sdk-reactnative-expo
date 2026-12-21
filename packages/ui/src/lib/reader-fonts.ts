/**
 * Font-family strings native settings and scripture compare against.
 * They mirror `@youversion/platform-react-ui`'s `lib/verse-html-utils`,
 * which are not re-exported from that package's public entry.
 */
export const INTER_FONT = '"Inter", sans-serif' as const
export const UNTITLED_SERIF_FONT = '"Untitled Serif", "Source Serif 4", serif' as const

/**
 * Superseded by {@link UNTITLED_SERIF_FONT} in Web SDK 2.5.0, which swapped the
 * serif face to YouVersion's brand serif. Retained so a persisted value from
 * an earlier version still migrates. See `reader-settings-store`.
 *
 * @deprecated
 */
export const SOURCE_SERIF_FONT = '"Source Serif 4", serif' as const

export type FontFamily =
  | typeof INTER_FONT
  | typeof UNTITLED_SERIF_FONT
  | typeof SOURCE_SERIF_FONT
  | (string & {})
