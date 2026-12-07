import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { I18nManager, Pressable, StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'

import { Text } from '../components/ui'
import { useTokens } from '../hooks/use-tokens'
import {
  SWIPE_ACTION_WIDTH,
  swipeActionScale,
  swipeActionShift,
  swipeDragOffset,
  swipeRestOffset,
} from '../lib/swipe-offset'
import { TrashIcon } from './icons'

const BUTTON_SIZE = 50
const LABEL_GAP = 4
// Measured from the iOS 26 list swipe: the row settles in about half a second and
// overshoots a little on a fast close; the button pops in a bit quicker.
const ROW_SPRING = { mass: 1, stiffness: 247, damping: 27 }
const BUTTON_SPRING = { mass: 1, stiffness: 400, damping: 28 }

/**
 * Swipe the row toward its start to reveal a round Delete button, as iOS list
 * swipe actions do. `edgeInset` is the space between the row and the sheet edge;
 * the button centers in the revealed space, measured from that edge. Like iOS,
 * only one row stays open: `onSwipeStart` reports a new swipe, and the list sets
 * `keepOpen` false on every other row to close it.
 */
export function SwipeToDelete({
  label,
  disabled = false,
  onDelete,
  edgeInset = 0,
  keepOpen = true,
  onSwipeStart,
  testID,
  children,
}: {
  label: string
  disabled?: boolean
  onDelete: () => Promise<boolean>
  edgeInset?: number
  keepOpen?: boolean
  onSwipeStart?: () => void
  testID?: string
  children: ReactNode
}): ReactNode {
  const tokens = useTokens()
  // Toward the reading start: left in LTR, right in RTL.
  const direction: -1 | 1 = I18nManager.isRTL ? 1 : -1
  const offset = useSharedValue(0)
  const startOffset = useSharedValue(0)
  // Read through a ref so a new callback each render does not rebuild a live gesture.
  const onSwipeStartRef = useRef(onSwipeStart)
  useEffect(() => {
    onSwipeStartRef.current = onSwipeStart
  }, [onSwipeStart])
  const notifySwipeStart = useCallback(() => onSwipeStartRef.current?.(), [])
  // While open, a tap on the row closes it instead of reaching the row, as in an iOS list.
  const [open, setOpen] = useState(false)

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!disabled)
        // Horizontal intent only; a vertical drag stays with the list.
        .activeOffsetX([-12, 12])
        .failOffsetY([-10, 10])
        .onStart(() => {
          'worklet'
          startOffset.value = offset.value
          runOnJS(notifySwipeStart)()
        })
        .onUpdate((event) => {
          'worklet'
          offset.value = swipeDragOffset(startOffset.value, event.translationX, direction)
        })
        .onEnd((event) => {
          'worklet'
          const rest = swipeRestOffset(offset.value, event.velocityX, direction)
          offset.value = withSpring(rest, { ...ROW_SPRING, velocity: event.velocityX })
          runOnJS(setOpen)(rest !== 0)
        }),
    [direction, disabled, notifySwipeStart, offset, startOffset],
  )

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }))
  const buttonStyle = useAnimatedStyle(() => {
    const travel = offset.value * direction
    const scale = swipeActionScale(travel)
    return {
      opacity: withSpring(Math.min(scale, 1), BUTTON_SPRING),
      transform: [
        { translateX: direction * swipeActionShift(travel) },
        { scale: withSpring(scale, BUTTON_SPRING) },
      ],
    }
  })

  const close = useCallback(() => {
    offset.value = withSpring(0, ROW_SPRING)
    setOpen(false)
  }, [offset])

  useEffect(() => {
    if (!keepOpen) close()
  }, [close, keepOpen])

  return (
    <View testID={testID}>
      {/* Screen readers delete through the row's own accessibility action. */}
      <View
        style={[styles.slot, { end: -edgeInset }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Animated.View style={[styles.button, buttonStyle]}>
          <Pressable
            testID={testID === undefined ? undefined : `${testID}-delete`}
            disabled={disabled}
            onPress={() => {
              void onDelete().then((deleted) => {
                if (!deleted) {
                  close()
                }
              })
            }}
            style={[styles.circle, { backgroundColor: tokens.destructive }]}
          >
            <TrashIcon color={tokens.destructiveForeground} />
          </Pressable>
          <Text variant="muted" numberOfLines={1} style={styles.label}>
            {label}
          </Text>
        </Animated.View>
      </View>
      <GestureDetector gesture={pan}>
        <Animated.View style={rowStyle}>
          {children}
          {open ? (
            <Pressable
              testID={testID === undefined ? undefined : `${testID}-close`}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              onPress={close}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

const styles = StyleSheet.create({
  slot: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: SWIPE_ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Sized to the circle so it centers on the row; the label hangs below it.
  button: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    alignItems: 'center',
  },
  circle: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    position: 'absolute',
    top: BUTTON_SIZE + LABEL_GAP,
    left: (BUTTON_SIZE - SWIPE_ACTION_WIDTH) / 2,
    width: SWIPE_ACTION_WIDTH,
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 16,
  },
})
