import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { ScrollView } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'

import {
  ReadAlongFollow,
  readAlongBarIsVisible,
  readAlongScrollTarget,
  type ReadAlongBox,
  type ReaderReadAlong,
} from './read-along'

type UseReadAlongScrollOptions = {
  readAlong: ReaderReadAlong | null
  /** Verse box in scroll-content coordinates. */
  frame: ReadAlongBox | null
  /** True while a multi-verse paragraph still has no line measurement. */
  linesPending: boolean
  scrollRef: RefObject<ScrollView | null>
  scrollY: RefObject<number>
  viewportHeight: RefObject<number>
  /** Measured Reader height. A change rechecks whether the spoken verse is still visible. */
  viewportHeightPx: number
  topPadding: number
}

export type ReadAlongScrollHandlers = {
  onScroll: (offsetY: number) => void
  onScrollBeginDrag: () => void
  onScrollEndDrag: (velocityY: number) => void
  onMomentumScrollBegin: () => void
  onMomentumScrollEnd: () => void
  onScrollToTop: () => void
}

/** Auto-scrolls the narrated verse when it would sit under the drawer or off screen. */
export function useReadAlongScroll({
  readAlong,
  frame,
  linesPending,
  scrollRef,
  scrollY,
  viewportHeight,
  viewportHeightPx,
  topPadding,
}: UseReadAlongScrollOptions): ReadAlongScrollHandlers {
  const reduceMotion = useReducedMotion()
  const follow = useRef(new ReadAlongFollow()).current
  const cueRef = useRef<string | null>(null)
  const frameRef = useRef(frame)
  frameRef.current = frame
  const readAlongRef = useRef(readAlong)
  readAlongRef.current = readAlong

  const versesKey = readAlong === null ? null : readAlong.verses.join(',')
  const seekCount = readAlong?.seekCount ?? 0
  const drawerOpen = readAlong?.drawerOpen ?? false
  const coveredHeight = readAlong?.coveredHeight ?? 0
  const frameY = frame?.y ?? null
  const frameHeight = frame?.height ?? null

  const viewport = () => ({
    scrollY: scrollY.current,
    height: viewportHeight.current,
    topPadding,
    coveredHeight: readAlongRef.current?.coveredHeight ?? 0,
  })

  const visibleNow = (): boolean => {
    const bar = frameRef.current
    if (bar === null) {
      return false
    }
    return readAlongBarIsVisible(bar, viewport())
  }

  useLayoutEffect(() => {
    const current = readAlongRef.current
    const bar = frameRef.current
    if (current === null) {
      follow.reset()
      cueRef.current = null
      return
    }
    // A scroll before Play must not keep following suspended once narration starts.
    if (cueRef.current === null) {
      follow.reset()
    }
    // Before the Reader is measured every verse looks off screen.
    // A multi-verse paragraph also looks hidden until its lines are measured.
    if (bar === null || viewportHeight.current <= 0 || linesPending) {
      return
    }
    const cue = `${current.verses.join(',')}|${current.drawerOpen ? '1' : '0'}|${current.coveredHeight}|${bar.y}|${bar.height}|${viewportHeightPx}`
    const cueChanged = cueRef.current !== cue
    cueRef.current = cue
    const target = readAlongScrollTarget(
      follow,
      bar,
      viewport(),
      cueChanged,
      current.seekCount,
      Date.now(),
    )
    if (target === null) {
      return
    }
    scrollY.current = target
    scrollRef.current?.scrollTo({ y: target, animated: !reduceMotion })
  }, [
    coveredHeight,
    drawerOpen,
    follow,
    frameHeight,
    frameY,
    linesPending,
    reduceMotion,
    scrollRef,
    scrollY,
    seekCount,
    topPadding,
    versesKey,
    viewportHeight,
    viewportHeightPx,
  ])

  return {
    onScroll: (offsetY: number) => {
      scrollY.current = offsetY
      if (readAlongRef.current !== null) {
        follow.trackDeceleration(Date.now())
      }
    },
    onScrollBeginDrag: () => {
      if (readAlongRef.current !== null) {
        follow.beginDrag()
      }
    },
    onScrollEndDrag: (velocityY: number) => {
      if (readAlongRef.current === null) {
        return
      }
      follow.endDrag(Date.now(), visibleNow())
      if (Math.abs(velocityY) < 0.05) {
        follow.settled(visibleNow())
      }
    },
    onMomentumScrollBegin: () => {
      if (readAlongRef.current !== null) {
        follow.beginDrag()
      }
    },
    onMomentumScrollEnd: () => {
      if (readAlongRef.current !== null) {
        follow.settled(visibleNow())
      }
    },
    // An iOS status bar tap scrolls without a drag or momentum event.
    onScrollToTop: () => {
      scrollY.current = 0
      if (readAlongRef.current !== null) {
        follow.settled(visibleNow())
      }
    },
  }
}
