import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import {
  Easing,
  runOnJS,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'

const TRANSITION_MS = 180

export type ReaderPlayTransition = {
  /** 0 when Play is gone, 1 when it is fully in. Search follows the inverse when they share a slot. */
  progress: SharedValue<number>
  moving: boolean
}

/**
 * One value for Play and Search, so a swap never reserves room for both.
 * Runs on the UI thread: Play changes while the new chapter renders, which blocks JS for longer than the animation.
 */
export function useReaderPlayTransition(visible: boolean): ReaderPlayTransition {
  const progress = useSharedValue(visible ? 1 : 0)
  const [target, setTarget] = useState(visible)
  const [moving, setMoving] = useState(false)
  // Set while rendering, so the leaving button is still drawn on the first frame of the change.
  if (target !== visible) {
    setTarget(visible)
    setMoving(true)
  }

  const latest = useRef(visible)
  const settle = useCallback((reached: boolean) => {
    // A turnaround may have started before this arrived from the UI thread.
    if (latest.current === reached) {
      setMoving(false)
    }
  }, [])

  useLayoutEffect(() => {
    if (latest.current === visible) {
      return
    }
    latest.current = visible
    // Starts from the current value, so a change mid-way turns around instead of jumping.
    progress.value = withTiming(
      visible ? 1 : 0,
      { duration: TRANSITION_MS, easing: Easing.out(Easing.quad) },
      (finished) => {
        'worklet'
        if (finished === true) {
          runOnJS(settle)(visible)
        }
      },
    )
  }, [progress, settle, visible])

  return { progress, moving }
}

type ToolbarSlotLayout = {
  width: number
  margin: number
  opacity: number
  transform: { scale: number }[]
}

/** The negative margin takes back the row gap, so a closed slot takes no room. */
export function toolbarSlotLayout(open: number, size: number, gap: number): ToolbarSlotLayout {
  'worklet'
  return {
    width: open * size,
    margin: (open - 1) * gap,
    opacity: open,
    // Shrink rather than clip. Clipping squares off the capsule's shadow.
    transform: [{ scale: open }],
  }
}
