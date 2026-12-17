import type { ReactNode } from 'react'
import Svg, { Path, Rect, type SvgProps } from 'react-native-svg'

/*
 * Lyrics transport glyphs drawn to match the Swift reader's SF Symbols
 * (play.fill, pause.fill, backward.fill, backward.end.fill). Left-pointing
 * shapes; the previous-/next- skip glyphs flip them.
 */

const PLAY_PATH = 'M7.3 5.6v12.8c0 .9 1 1.4 1.7.9l10.1-6.4c.7-.4.7-1.4 0-1.8L9 4.7c-.7-.5-1.7 0-1.7.9z'
const VERSE_TRIANGLE = 'M11.2 6.1v11.8c0 .9-1 1.4-1.7.9L2.6 12.9c-.6-.4-.6-1.4 0-1.8L9.5 5.2c.7-.5 1.7 0 1.7.9z'
const CHAPTER_TRIANGLE = 'M19.5 6.1v11.8c0 .9-1 1.4-1.7.9l-6.9-5.9c-.6-.4-.6-1.4 0-1.8l6.9-5.9c.7-.5 1.7 0 1.7.9z'

export function SymbolPlayIcon({ color, size = 22, ...props }: SvgProps & { size?: number }): ReactNode {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" {...props}>
      <Path d={PLAY_PATH} fill={color} />
    </Svg>
  )
}

export function SymbolPauseIcon({ color, size = 22, ...props }: SvgProps & { size?: number }): ReactNode {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" {...props}>
      <Rect x="6.5" y="5" width="4" height="14" rx="1.3" fill={color} />
      <Rect x="13.5" y="5" width="4" height="14" rx="1.3" fill={color} />
    </Svg>
  )
}

/** backward.fill (verse) or backward.end.fill (chapter), mirrored for next. */
export function SymbolSkipIcon({
  color,
  kind,
  direction,
  width = 28,
  height = 22,
}: {
  color: string
  kind: 'verse' | 'chapter'
  direction: 'previous' | 'next'
  width?: number
  height?: number
}): ReactNode {
  const flip = direction === 'next' ? '180deg' : '0deg'
  return (
    <Svg width={width} height={height} viewBox="0 0 24 24" fill="none" style={{ transform: [{ rotate: flip }] }}>
      {kind === 'verse' ? (
        <>
          <Path d={VERSE_TRIANGLE} fill={color} />
          <Path d={VERSE_TRIANGLE} fill={color} transform="translate(9.5 0)" />
        </>
      ) : (
        <>
          <Rect x="2.5" y="5.5" width="2.6" height="13" rx="1" fill={color} />
          <Path d={CHAPTER_TRIANGLE} fill={color} />
        </>
      )}
    </Svg>
  )
}

/*
 * SF Symbol `play.fill` (semibold), traced from Apple's rendering so the
 * toolbar play glyph matches Swift's. viewBox is 894 wide by 1000 tall.
 */
const SF_PLAY_PATH = 'M0.0 88.4 L4.3 62.5 L13.6 40.2 L23.0 27.3 L36.6 15.1 L51.0 7.2 L76.1 0.7 L98.4 0.7 L137.2 11.5 L835.5 417.4 L872.8 447.6 L886.5 468.4 L892.2 489.2 L892.2 510.1 L887.9 528.0 L875.0 549.6 L860.6 563.9 L836.2 581.9 L136.5 988.5 L94.8 999.3 L68.2 997.8 L38.1 985.6 L20.8 969.8 L12.2 956.9 L3.6 934.6 L0.0 910.9 Z'

/** Toolbar play glyph. `size` is the glyph height; width follows the symbol's proportions. */
export function SfPlayIcon({ color, size = 15, ...props }: SvgProps & { size?: number }): ReactNode {
  return (
    <Svg width={size * 0.894} height={size} viewBox="0 0 894 1000" fill="none" {...props}>
      <Path d={SF_PLAY_PATH} fill={color} />
    </Svg>
  )
}
