import type { Highlight } from '@youversion/platform-react-native-expo-core'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Animated,
  PixelRatio,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native'

import type { FontFamily } from '../../lib/reader-fonts'
import type { TimedVerse } from '../../audio/bible-audio-clip'
import {
  LYRIC_BACK_CLEARANCE,
  LYRIC_BOTTOM_CLEARANCE,
  lyricVerseMotionMs,
  lyricBlocksForVerse,
  lyricFontSizes,
  lyricScrollFraction,
  lyricVerseMotionFrames,
} from './reader-lyrics-text'
import { toHex6, type HighlightPaint } from '../../scripture/highlight-colors'
import type { Block } from '../../scripture/parse-passage'
import { Passage } from '../../scripture/passage'
import { usePassageStyle } from '../../scripture/passage-style'
import { lineMultiple } from '../../scripture/styles'

const SCROLL_PAUSE_MS = 15_000
const NO_HIGHLIGHTS: readonly Highlight[] = []
const NO_VERSES = new Set<number>()
const NO_PAINT = new Map<number, HighlightPaint>()

type LyricFrame = {
  key: string
  blocks: readonly Block[]
  fontSize: number
  scrolling: boolean
  height: number
  verse: TimedVerse | null
}

type LookInput = {
  rtl: boolean
  fontFamily: FontFamily
  lineSpacing: number
  ink: string | null
}

export type ReaderLyricsPassageProps = {
  blocks: readonly Block[]
  rtl: boolean
  book: string
  chapter: string
  verse: TimedVerse | null
  position: number
  playing: boolean
  reduceMotion: boolean
  /** Playback speed; a faster rate shortens the verse change. */
  rate: number
  fontSize: number
  fontFamily: FontFamily
  lineSpacing: number
  foregroundColor?: string
}

export function ReaderLyricsPassage({
  blocks: chapterBlocks,
  rtl,
  book,
  chapter,
  verse,
  position,
  playing,
  reduceMotion,
  rate,
  fontSize,
  fontFamily,
  lineSpacing,
  foregroundColor,
}: ReaderLyricsPassageProps): ReactNode {
  const [areaHeight, setAreaHeight] = useState(0)
  const [displayed, setDisplayed] = useState<LyricFrame | null>(null)
  const [outgoing, setOutgoing] = useState<LyricFrame | null>(null)
  const displayedRef = useRef<LyricFrame | null>(null)
  const outgoingRef = useRef<LyricFrame | null>(null)
  const progress = useRef(new Animated.Value(0)).current
  const reduceMotionRef = useRef(reduceMotion)
  reduceMotionRef.current = reduceMotion
  const rateRef = useRef(rate)
  rateRef.current = rate

  const shownVerses = verse === null ? NO_VERSE_LIST : verse.verses
  const drawn = useMemo(
    () => lyricBlocksForVerse(chapterBlocks, book, chapter, shownVerses),
    [book, chapter, chapterBlocks, shownVerses],
  )
  const frameKey =
    verse === null
      ? `${book}.${chapter}:chapter`
      : `${book}.${chapter}:${verse.verses.join(',')}:${verse.startSeconds}`
  const ink = foregroundColor === undefined ? null : toHex6(foregroundColor)
  const look: LookInput = { rtl, fontFamily, lineSpacing, ink }
  const fontScale = PixelRatio.getFontScale()
  const sizes = useMemo(() => {
    const fitted = lyricFontSizes(fontSize, 26 * fontScale)
    if (verse !== null) {
      return fitted
    }
    const smallest = fitted[fitted.length - 1]
    if (smallest === undefined) {
      return fitted
    }
    return [smallest]
  }, [fontScale, fontSize, verse])

  const commit = useCallback((ready: LyricFrame) => {
    const previous = displayedRef.current
    if (previous !== null && previous.key === ready.key && previous.fontSize === ready.fontSize) {
      if (
        previous.scrolling === ready.scrolling &&
        previous.height === ready.height &&
        previous.blocks === ready.blocks
      ) {
        return
      }
      displayedRef.current = ready
      setDisplayed(ready)
      return
    }
    if (outgoingRef.current !== null) {
      // Rapid taps: land on the latest verse at rest rather than restart the change from a half-faded one.
      outgoingRef.current = null
      progress.stopAnimation()
      setOutgoing(null)
    } else if (previous !== null && !reduceMotionRef.current) {
      progress.setValue(0)
      outgoingRef.current = previous
      setOutgoing(previous)
    }
    displayedRef.current = ready
    setDisplayed(ready)
  }, [progress])

  useEffect(() => {
    if (outgoing === null) {
      return
    }
    progress.setValue(0)
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: lyricVerseMotionMs(rateRef.current),
      useNativeDriver: true,
    })
    animation.start(({ finished }) => {
      if (finished) {
        if (outgoingRef.current === outgoing) {
          outgoingRef.current = null
        }
        setOutgoing((current) => (current === outgoing ? null : current))
      }
    })
    return () => {
      animation.stop()
    }
  }, [outgoing, progress])

  const movesBackward = verseMovesBackward(outgoing, displayed)
  const onArea = (event: LayoutChangeEvent) => {
    setAreaHeight(event.nativeEvent.layout.height)
  }

  return (
    <View style={styles.stage} onLayout={onArea}>
      {displayed !== null && (
        <VerseMotion
          progress={outgoing === null ? null : progress}
          outgoing={false}
          movesBackward={movesBackward}
        >
          <PlacedVerse
            frame={displayed}
            areaHeight={areaHeight}
            look={look}
            position={position}
            playing={playing}
            reduceMotion={reduceMotion}
          />
        </VerseMotion>
      )}
      {outgoing !== null && (
        <View testID="readerLyricsOutgoing" style={styles.outgoing} pointerEvents="none">
          <VerseMotion progress={progress} outgoing movesBackward={movesBackward}>
            <PlacedVerse
              frame={outgoing}
              areaHeight={areaHeight}
              look={look}
              position={position}
              playing={false}
              reduceMotion={reduceMotion}
            />
          </VerseMotion>
        </View>
      )}
      <VerseMeasurer
        key={`${frameKey}:${fontSize}`}
        frameKey={frameKey}
        blocks={drawn}
        verse={verse}
        sizes={sizes}
        areaHeight={areaHeight}
        look={look}
        onReady={commit}
      />
    </View>
  )
}

function verseMovesBackward(outgoing: LyricFrame | null, displayed: LyricFrame | null): boolean {
  if (outgoing === null || displayed === null) {
    return false
  }
  if (outgoing.verse === null || displayed.verse === null) {
    return false
  }
  return displayed.verse.startSeconds < outgoing.verse.startSeconds
}

function VerseMotion({
  progress,
  outgoing,
  movesBackward,
  children,
}: {
  progress: Animated.Value | null
  outgoing: boolean
  movesBackward: boolean
  children: ReactNode
}): ReactNode {
  const frames = useMemo(
    () => lyricVerseMotionFrames(outgoing, movesBackward),
    [movesBackward, outgoing],
  )
  if (progress === null) {
    return <View style={styles.motion}>{children}</View>
  }
  const opacity = progress.interpolate({
    inputRange: frames.input,
    outputRange: frames.opacity,
    extrapolate: 'clamp',
  })
  const scale = progress.interpolate({
    inputRange: frames.input,
    outputRange: frames.scale,
    extrapolate: 'clamp',
  })
  const translateY = progress.interpolate({
    inputRange: frames.input,
    outputRange: frames.translateY,
    extrapolate: 'clamp',
  })
  return (
    <Animated.View style={[styles.motion, { opacity, transform: [{ translateY }, { scale }] }]}>
      {children}
    </Animated.View>
  )
}

function PlacedVerse({
  frame,
  areaHeight,
  look,
  position,
  playing,
  reduceMotion,
}: {
  frame: LyricFrame
  areaHeight: number
  look: LookInput
  position: number
  playing: boolean
  reduceMotion: boolean
}): ReactNode {
  if (frame.scrolling) {
    return (
      <ScrollingVerse
        frame={frame}
        areaHeight={areaHeight}
        look={look}
        position={position}
        playing={playing}
        reduceMotion={reduceMotion}
      />
    )
  }
  const top = centeredTop(areaHeight, frame.height)
  return (
    <View style={{ marginTop: top }}>
      <LyricColumn blocks={frame.blocks} fontSize={frame.fontSize} look={look} labeled />
    </View>
  )
}

function ScrollingVerse({
  frame,
  areaHeight,
  look,
  position,
  playing,
  reduceMotion,
}: {
  frame: LyricFrame
  areaHeight: number
  look: LookInput
  position: number
  playing: boolean
  reduceMotion: boolean
}): ReactNode {
  const scrollRef = useRef<ScrollView>(null)
  const content = useRef(0)
  const resumeAt = useRef(0)
  const viewport = Math.max(0, areaHeight - LYRIC_BACK_CLEARANCE)
  const verse = frame.verse

  useEffect(() => {
    if (!playing || verse === null) {
      return
    }
    if (Date.now() < resumeAt.current) {
      return
    }
    const overflow = content.current - viewport
    if (overflow <= 0) {
      return
    }
    const fraction = lyricScrollFraction(position, verse.startSeconds, verse.endSeconds)
    scrollRef.current?.scrollTo({ y: fraction * overflow, animated: !reduceMotion })
  }, [playing, position, reduceMotion, verse, viewport])

  return (
    <ScrollView
      ref={scrollRef}
      testID="readerLyricsScroll"
      style={{ marginTop: LYRIC_BACK_CLEARANCE, height: viewport }}
      onContentSizeChange={(_width, height) => {
        content.current = height
      }}
      onTouchStart={() => {
        resumeAt.current = Date.now() + SCROLL_PAUSE_MS
      }}
    >
      <LyricColumn blocks={frame.blocks} fontSize={frame.fontSize} look={look} labeled />
    </ScrollView>
  )
}

function VerseMeasurer({
  frameKey,
  blocks,
  verse,
  sizes,
  areaHeight,
  look,
  onReady,
}: {
  frameKey: string
  blocks: readonly Block[]
  verse: TimedVerse | null
  sizes: readonly number[]
  areaHeight: number
  look: LookInput
  onReady: (frame: LyricFrame) => void
}): ReactNode {
  const [index, setIndex] = useState(0)
  const indexRef = useRef(0)
  const lastHeight = useRef(0)
  const onReadyRef = useRef(onReady)
  onReadyRef.current = onReady
  const size = sizes[index] ?? sizes[sizes.length - 1] ?? 18
  const snapshot = useRef({ index, size, blocks, frameKey, verse, areaHeight })
  snapshot.current = { index, size, blocks, frameKey, verse, areaHeight }

  const evaluate = (height: number) => {
    const now = snapshot.current
    if (height <= 0 || now.areaHeight <= 0) {
      return
    }
    if (indexRef.current !== now.index) {
      return
    }
    const limit = Math.max(0, now.areaHeight - LYRIC_BACK_CLEARANCE - LYRIC_BOTTOM_CLEARANCE)
    const fits = height <= limit
    if (!fits && now.index < sizes.length - 1) {
      indexRef.current = now.index + 1
      setIndex(now.index + 1)
      return
    }
    onReadyRef.current({
      key: now.frameKey,
      blocks: now.blocks,
      fontSize: now.size,
      scrolling: !fits,
      height,
      verse: now.verse,
    })
  }

  const evaluateRef = useRef(evaluate)
  evaluateRef.current = evaluate
  // Refreshed text of the same height fires no layout event, so new blocks re-evaluate here too.
  useEffect(() => {
    if (lastHeight.current > 0) {
      evaluateRef.current(lastHeight.current)
    }
  }, [areaHeight, blocks])

  return (
    <View
      style={styles.hidden}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <LyricColumn
        blocks={blocks}
        fontSize={size}
        look={look}
        onHeight={(height) => {
          lastHeight.current = height
          evaluate(height)
        }}
      />
    </View>
  )
}

function LyricColumn({
  blocks,
  fontSize,
  look,
  onHeight,
  labeled = false,
}: {
  blocks: readonly Block[]
  fontSize: number
  look: LookInput
  onHeight?: (height: number) => void
  labeled?: boolean
}): ReactNode {
  const { look: passageLook } = usePassageStyle({
    passage: null,
    highlights: NO_HIGHLIGHTS,
    fontSize,
    lineMultiple: lineMultiple(look.lineSpacing),
    fontFamily: look.fontFamily,
    direction: look.rtl ? 'rtl' : 'ltr',
    ink: look.ink ?? undefined,
    label: look.ink ?? undefined,
  })
  return (
    <View
      testID={labeled ? 'readerLyricsVerse' : undefined}
      style={styles.column}
      onLayout={
        onHeight === undefined
          ? undefined
          : (event) => {
              onHeight(event.nativeEvent.layout.height)
            }
      }
    >
      <Passage
        blocks={blocks}
        look={passageLook}
        selected={NO_VERSES}
        paint={NO_PAINT}
        focus={null}
        onNotePress={ignoreNote}
      />
    </View>
  )
}

function centeredTop(area: number, height: number): number {
  const centered = Math.max(LYRIC_BACK_CLEARANCE, (area - height) / 2)
  const aboveBottom = area - LYRIC_BOTTOM_CLEARANCE - height
  return Math.min(centered, Math.max(0, aboveBottom))
}

function ignoreNote(_verse: number | null, _html: string): void {
  return
}

const NO_VERSE_LIST: readonly number[] = []

const styles = StyleSheet.create({
  stage: { flex: 1, overflow: 'hidden' },
  motion: { flex: 1 },
  outgoing: { ...StyleSheet.absoluteFill, zIndex: 1 },
  hidden: { ...StyleSheet.absoluteFill, opacity: 0 },
  column: {
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    paddingHorizontal: 48,
  },
})
