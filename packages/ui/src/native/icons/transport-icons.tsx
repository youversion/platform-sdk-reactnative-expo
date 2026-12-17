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
