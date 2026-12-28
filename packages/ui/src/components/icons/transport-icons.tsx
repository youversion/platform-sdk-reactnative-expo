import { useEffect, useRef, type ReactNode } from 'react'
import { Animated, Easing, View } from 'react-native'
import Svg, { G, Path, Rect } from 'react-native-svg'

/*
 * Audio transport glyphs ported from the React SDK (packages/ui/src/components/icons),
 * so the reader's audio controls look the same on web and native.
 */

type IconProps = { color: string; size?: number }

const PLAY_PATH =
  'M12.0495 5.56689C13.4474 6.37399 14.1464 6.77754 14.2979 7.34299C14.3621 7.58262 14.3621 7.83493 14.2979 8.07456C14.1464 8.64001 13.4474 9.04356 12.0495 9.85066L6.91252 12.8165C5.51459 13.6236 4.81562 14.0271 4.25017 13.8756C4.01054 13.8114 3.79204 13.6852 3.61662 13.5098C3.20268 13.0959 3.20268 12.2888 3.20268 10.6746L3.20268 4.74296C3.20268 3.12876 3.20268 2.32166 3.61662 1.90773C3.79204 1.73231 4.01054 1.60615 4.25017 1.54194C4.81562 1.39043 5.51459 1.79398 6.91253 2.60108L12.0495 5.56689Z'

const PREVIOUS_VERSE_PATH =
  'M12.1486 5.53886C11.3901 5.33562 10.4523 5.877 8.57701 6.95968L3.09158 10.1261C1.21632 11.2088 0.278625 11.7511 0.0753803 12.5096C-0.010603 12.8309 -0.0106659 13.1691 0.0753803 13.4904C0.278622 14.2489 1.21639 14.7902 3.09158 15.8728L8.57701 19.0403C10.4522 20.123 11.3901 20.6643 12.1486 20.4611C12.47 20.375 12.7629 20.2055 12.9981 19.9703C13.5534 19.415 13.5536 18.3323 13.5536 16.167V15.528C13.7389 15.6358 13.9336 15.7527 14.1418 15.8728L19.6272 19.0403C21.5024 20.123 22.4403 20.6644 23.1988 20.4611C23.5202 20.375 23.8131 20.2055 24.0484 19.9703C24.6036 19.415 24.6038 18.3323 24.6038 16.167V9.83305C24.6038 7.66783 24.6035 6.58506 24.0484 6.02975C23.8131 5.79449 23.5202 5.62501 23.1988 5.53886C22.4403 5.33562 21.5025 5.877 19.6272 6.95968L14.1418 10.1261C13.9339 10.2461 13.7387 10.3622 13.5536 10.4699V9.83305C13.5536 7.6677 13.5534 6.58503 12.9981 6.02975C12.7628 5.79444 12.4701 5.625 12.1486 5.53886Z'

const NEXT_VERSE_PATH =
  'M13.8527 5.53886C14.6112 5.33562 15.549 5.877 17.4243 6.95968L22.9097 10.1261C24.785 11.2088 25.7227 11.7511 25.9259 12.5096C26.0119 12.8309 26.012 13.1691 25.9259 13.4904C25.7227 14.2489 24.7849 14.7902 22.9097 15.8728L17.4243 19.0403C15.5491 20.123 14.6112 20.6643 13.8527 20.4611C13.5313 20.375 13.2384 20.2055 13.0031 19.9703C12.4479 19.415 12.4477 18.3323 12.4477 16.167V15.528C12.2624 15.6358 12.0677 15.7527 11.8595 15.8728L6.37407 19.0403C4.49887 20.123 3.56097 20.6644 2.80246 20.4611C2.4811 20.375 2.1882 20.2055 1.95293 19.9703C1.39765 19.415 1.39751 18.3323 1.39751 16.167V9.83305C1.39751 7.66783 1.39776 6.58506 1.95293 6.02975C2.18819 5.79449 2.4811 5.62501 2.80246 5.53886C3.56098 5.33562 4.49882 5.877 6.37407 6.95968L11.8595 10.1261C12.0674 10.2461 12.2626 10.3622 12.4477 10.4699V9.83305C12.4477 7.6677 12.4479 6.58503 13.0031 6.02975C13.2384 5.79444 13.5312 5.625 13.8527 5.53886Z'

const PREVIOUS_CHAPTER_PATH =
  'M7.64634 12.233C6.78533 11.6365 6.78533 10.3635 7.64634 9.76701L17.2624 3.10479C18.2572 2.41557 19.6167 3.12755 19.6167 4.33778L19.6167 17.6622C19.6167 18.8724 18.2572 19.5844 17.2624 18.8952L7.64634 12.233Z'

const NEXT_CHAPTER_PATH =
  'M7.84021 12.5965C6.9792 12 6.9792 10.7271 7.84021 10.1306L17.9107 3.15349C18.9055 2.46427 20.265 3.17626 20.265 4.38649L20.265 18.3406C20.265 19.5508 18.9055 20.2628 17.9107 19.5736L7.84021 12.5965Z'

export function TransportPlayIcon({ color, size = 24 }: IconProps): ReactNode {
  return (
    <Svg width={size} height={size} viewBox="0 0 15.4176 15.4176" fill={color}>
      <Path d={PLAY_PATH} />
    </Svg>
  )
}

export function TransportPauseIcon({ color, size = 24 }: IconProps): ReactNode {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill={color}>
      <Rect x="3.5" y="2.5" width="3" height="11" rx="1" />
      <Rect x="9.5" y="2.5" width="3" height="11" rx="1" />
    </Svg>
  )
}

const NOW_PLAYING_BAR_HEIGHTS = [12, 16, 9] as const

export function TransportNowPlayingIcon({
  color,
  animated = false,
}: {
  color: string
  /** Loop the bars. Leave false for a static glyph, including Reduce Motion. */
  animated?: boolean
}): ReactNode {
  const scales = useRef(NOW_PLAYING_BAR_HEIGHTS.map(() => new Animated.Value(1))).current

  useEffect(() => {
    if (!animated) {
      for (const scale of scales) {
        scale.setValue(1)
      }
      return
    }
    const loops = scales.map((scale, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(scale, {
            toValue: 0.45,
            duration: 280 + index * 70,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(scale, {
            toValue: 1,
            duration: 280 + index * 70,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      ),
    )
    for (const loop of loops) {
      loop.start()
    }
    return () => {
      for (const loop of loops) {
        loop.stop()
      }
    }
  }, [animated, scales])

  return (
    <View style={nowPlayingStyles.row} accessible={false}>
      {NOW_PLAYING_BAR_HEIGHTS.map((height, index) => (
        <Animated.View
          key={index}
          style={[
            nowPlayingStyles.bar,
            { height, backgroundColor: color, transform: [{ scaleY: scales[index] ?? 1 }] },
          ]}
        />
      ))}
    </View>
  )
}

const nowPlayingStyles = {
  row: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 2, height: 16 },
  bar: { width: 4, borderRadius: 2 },
}

/** Verse skip (double triangle, 26px on web) or chapter skip (bar and triangle, 24px). */
export function TransportSkipIcon({
  color,
  kind,
  direction,
}: {
  color: string
  kind: 'verse' | 'chapter'
  direction: 'previous' | 'next'
}): ReactNode {
  if (kind === 'verse') {
    return (
      <Svg width={26} height={26} viewBox="0 0 26 26" fill={color}>
        <Path d={direction === 'next' ? NEXT_VERSE_PATH : PREVIOUS_VERSE_PATH} />
      </Svg>
    )
  }
  if (direction === 'next') {
    return (
      <Svg width={24} height={24} viewBox="0 0 24.9998 22.7271" fill={color}>
        <G transform="translate(24.9998 0) scale(-1 1)">
          <Rect y="2.2" width="4.54542" height="18.3283" rx="1.5" />
          <Path d={NEXT_CHAPTER_PATH} />
        </G>
      </Svg>
    )
  }
  return (
    <Svg width={24} height={24} viewBox="0 0 24.2 22" fill={color}>
      <Rect y="2.1291" width="4.4" height="17.7419" rx="1.5" />
      <Path d={PREVIOUS_CHAPTER_PATH} />
    </Svg>
  )
}
