import { useEffect, type ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

import {
  READ_ALONG_ANIMATION_MS,
  READ_ALONG_BAR_INSET,
  READ_ALONG_BAR_WIDTH,
  type ReadAlongBox,
} from './read-along'

const EASE_IN_OUT = Easing.inOut(Easing.ease)

/** Decorative bar beside the verse being narrated. Does not take taps. */
export function ReadAlongBar({
  frame,
  color,
}: {
  frame: ReadAlongBox
  color: string
}): ReactNode {
  const reduceMotion = useReducedMotion()
  const y = useSharedValue(frame.y)
  const height = useSharedValue(frame.height)

  useEffect(() => {
    if (reduceMotion) {
      y.value = frame.y
      height.value = frame.height
      return
    }
    y.value = withTiming(frame.y, { duration: READ_ALONG_ANIMATION_MS, easing: EASE_IN_OUT })
    height.value = withTiming(frame.height, {
      duration: READ_ALONG_ANIMATION_MS,
      easing: EASE_IN_OUT,
    })
  }, [frame.height, frame.y, height, reduceMotion, y])

  const animated = useAnimatedStyle(
    () => ({
      top: y.value,
      height: height.value,
    }),
    [height, y],
  )

  return (
    <Animated.View
      testID="read-along-bar"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.bar, { backgroundColor: color }, animated]}
    />
  )
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    // The parent sets the passage's direction. `left` would flip in an RTL app.
    start: -READ_ALONG_BAR_INSET,
    width: READ_ALONG_BAR_WIDTH,
    borderRadius: READ_ALONG_BAR_WIDTH / 2,
    zIndex: 1,
  },
})
