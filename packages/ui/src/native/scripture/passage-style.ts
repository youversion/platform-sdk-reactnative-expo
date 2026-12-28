import {
  deriveServerColors,
  useYVAuthOptional,
  type Highlight,
  type ServerColors,
} from '@youversion/platform-react-native-expo-core'
import { useMemo, useState } from 'react'

import { useTheme } from '../../hooks/use-theme'
import { useTokens } from '../../hooks/use-tokens'
import {
  INTER_FONT,
  SOURCE_SERIF_FONT,
  UNTITLED_SERIF_FONT,
  type FontFamily,
} from '../../lib/reader-fonts'
import { hostFace, sansFace } from '../../theme/fonts'
import { useSansItalicReady, useSerifFace } from '../../theme/use-fonts'
import { highlightPaint, type HighlightPaint } from './highlight-colors'
import type { PassageLook } from './passage'
import type { LoadedPassage } from './use-passage'
import { resolveRtl, type TextDirection } from './use-version-directions'

const CSS_SANS_KEYWORDS = new Set(['sans-serif', 'system-ui', 'ui-sans-serif', '-apple-system'])
const CSS_OTHER_KEYWORDS = new Set([
  'serif',
  'ui-serif',
  'monospace',
  'ui-monospace',
  'cursive',
  'fantasy',
  'ui-rounded',
  'inherit',
  'initial',
  'unset',
])

/**
 * CSS stacks, generic keywords, and `var()` are not RN face names; they map to
 * an SDK face. A stack is classified by its last entry (the generic fallback).
 */
function cssFontKind(fontFamily: string): 'sans' | 'serif' | null {
  const value = fontFamily.trim().toLowerCase()
  if (CSS_SANS_KEYWORDS.has(value)) {
    return 'sans'
  }
  if (CSS_OTHER_KEYWORDS.has(value) || value.startsWith('var(')) {
    return 'serif'
  }
  if (/[,"']/.test(value)) {
    const last = value.split(',').at(-1)?.trim().replace(/["']/g, '') ?? ''
    if (CSS_SANS_KEYWORDS.has(last)) {
      return 'sans'
    }
    return 'serif'
  }
  return null
}

export type PassageStyleInput = {
  /** The passage on screen. Its rtl vote and its scope drive look and paint. */
  passage: LoadedPassage | null
  highlights: readonly Highlight[]
  fontSize: number
  /** Line box as a multiple of `fontSize`. */
  lineMultiple: number
  /**
   * Inter and CSS sans keywords (or stacks that end in one) draw the SDK sans.
   * Serif tokens, other CSS stacks/keywords, `var()`, and the default draw the
   * reader serif. Any other value is a host face name.
   */
  fontFamily: FontFamily | undefined
  /** Overrides the passage's own strong-letter vote. */
  direction?: TextDirection
  /** `#rrggbb`. Defaults to the scheme's foreground. */
  ink?: string
  /**
   * Verse number color (`#rrggbb`). Defaults to muted foreground (Figma Text/Muted).
   * Pass the same value as `ink` when a host foreground should tint the numbers too.
   */
  label?: string
  /** `#rrggbb` under the text. Highlight covers paint it. Defaults to the scheme's background. */
  background?: string
  /** False while an outgoing passage stays on screen during navigation. Default true. */
  isCurrent?: boolean
}

function sameColors(a: ServerColors, b: ServerColors): boolean {
  if (a === b) {
    return true
  }
  const aKeys = Object.keys(a)
  if (aKeys.length !== Object.keys(b).length) {
    return false
  }
  for (const key of aKeys) {
    const verse = Number(key)
    if (a[verse] !== b[verse]) {
      return false
    }
  }
  return true
}

function authIdentityKey(auth: ReturnType<typeof useYVAuthOptional>): string {
  if (auth === null) {
    return ''
  }
  const userId = auth.userInfo?.id ?? null
  if (userId !== null) {
    return `user:${userId}`
  }
  return auth.isAuthenticated ? 'auth-anonymous' : 'signed-out'
}

export type PassageStyle = {
  look: PassageLook
  /** Verse to fill, scoped to `passage`. */
  paint: ReadonlyMap<number, HighlightPaint>
}

/** The reader's look and highlight paint for any passage, in the `ThemeContext` scheme. */
export function usePassageStyle({
  passage,
  highlights,
  fontSize,
  lineMultiple,
  fontFamily,
  direction,
  ink: inkOverride,
  label: labelOverride,
  background: backgroundOverride,
  isCurrent = true,
}: PassageStyleInput): PassageStyle {
  const theme = useTheme()
  const tokens = useTokens()
  const serifFaceFor = useSerifFace()
  const sansItalicReady = useSansItalicReady()
  const ink = inkOverride ?? tokens.foreground
  const label = labelOverride ?? tokens.mutedForeground
  const background = backgroundOverride ?? tokens.background
  const cssKind = fontFamily === undefined ? null : cssFontKind(fontFamily)
  const isSans = fontFamily === INTER_FONT || cssKind === 'sans'
  const isSdkSerif =
    fontFamily === undefined ||
    fontFamily === UNTITLED_SERIF_FONT ||
    fontFamily === SOURCE_SERIF_FONT ||
    cssKind === 'serif'
  const hostFamily = fontFamily !== undefined && !isSans && !isSdkSerif ? fontFamily : null
  const rtl = resolveRtl(direction, passage?.parsed.rtl ?? false)

  // Highlights stay out of the deps, so a new highlight keeps `look`'s identity.
  const look = useMemo<PassageLook>(
    () => ({
      fontSize,
      lineMultiple,
      rtl,
      face: (weight, italic) => {
        if (isSans) {
          const style = italic && sansItalicReady ? 'italic' : 'normal'
          return sansFace(tokens.fontFamily.sans, weight, style)
        }
        if (hostFamily !== null) {
          return hostFace(hostFamily, weight, italic)
        }
        return serifFaceFor(weight, italic ? 'italic' : 'normal')
      },
      labelFace: sansFace(tokens.fontFamily.sans, 400),
      ink,
      label,
      wj: tokens.wj,
      underline: tokens.border,
      background,
    }),
    [
      fontSize,
      lineMultiple,
      rtl,
      isSans,
      hostFamily,
      tokens,
      serifFaceFor,
      sansItalicReady,
      ink,
      label,
      background,
    ],
  )

  const authKey = authIdentityKey(useYVAuthOptional())

  const liveColors = useMemo((): ServerColors | null => {
    if (passage === null || !isCurrent) {
      return null
    }
    return deriveServerColors(Array.isArray(highlights) ? highlights : [], {
      versionId: passage.versionId,
      book: passage.book,
      chapter: passage.chapter,
    })
  }, [highlights, isCurrent, passage])

  const [retained, setRetained] = useState<{
    key: string
    authKey: string
    colors: ServerColors
  } | null>(null)
  const retainedMatchesPassage =
    passage !== null &&
    retained !== null &&
    retained.key === passage.key &&
    retained.authKey === authKey
  const retainedMatchesLive =
    retainedMatchesPassage && liveColors !== null && sameColors(retained.colors, liveColors)
  if (passage !== null && liveColors !== null && !retainedMatchesLive) {
    setRetained({ key: passage.key, authKey, colors: liveColors })
  } else if (retained !== null && retained.authKey !== authKey) {
    setRetained(null)
  }

  let colors: ServerColors | null = null
  if (liveColors !== null) {
    colors = retainedMatchesLive ? retained.colors : liveColors
  } else if (retainedMatchesPassage) {
    colors = retained.colors
  }

  // Scoped to the rendered passage: the old one stays up while the next one loads.
  const paint = useMemo(() => {
    const map = new Map<number, HighlightPaint>()
    if (colors === null) {
      return map
    }
    const byColor = new Map<string, HighlightPaint>()
    for (const [verse, color] of Object.entries(colors)) {
      const fill =
        byColor.get(color) ?? highlightPaint(color, theme, background, tokens.primaryForeground)
      byColor.set(color, fill)
      map.set(Number(verse), fill)
    }
    return map
  }, [background, colors, theme, tokens.primaryForeground])

  return { look, paint }
}
