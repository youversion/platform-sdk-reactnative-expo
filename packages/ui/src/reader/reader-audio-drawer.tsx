import { useMemo, useRef, useState, type ReactNode } from 'react'
import { PanResponder, StyleSheet, View } from 'react-native'

import type { FontFamily } from '../lib/reader-fonts'
import type { Block } from '../scripture/parse-passage'
import { READER_LYRICS_DRAWER_TAB_GAP } from '../theme/reader-lyrics-drawer'
import { ReaderAudioDrawerPanel } from './lyrics/reader-lyrics-view'
import {
  useReaderLyricsLive,
  type ReaderLyricsApi,
} from './use-reader-lyrics'

const COLLAPSE_DY = 36
const CAPTURE_DY = 12

/** A downward drag on the drawer collapses it. A sideways drag does not. */
export function readerAudioDrawerDragCollapses(dy: number, dx: number): boolean {
  return dy >= COLLAPSE_DY && dy > Math.abs(dx)
}

/** Take the drag from drawer controls once it is clearly downward. A scrubber drag stays with the scrubber. */
export function readerAudioDrawerDragShouldCapture(
  dy: number,
  dx: number,
  scrubbing: boolean,
): boolean {
  if (scrubbing) {
    return false
  }
  return dy > CAPTURE_DY && dy > Math.abs(dx) * 1.2
}

type ReaderAudioDrawerProps = {
  open: boolean
  title: string
  titleLoading: boolean
  versionLabel: string
  versionLoading: boolean
  blocks: readonly Block[] | null
  rtl: boolean
  book: string
  chapter: string
  fontSize: number
  fontFamily: FontFamily
  lineSpacing: number
  foregroundColor?: string
  lyrics: ReaderLyricsApi
  bottomChromeInset: number
  onCoveredHeight: (height: number) => void
}

/**
 * Non-modal reader audio drawer. Scripture keeps its scroll. A downward drag
 * that starts on the drawer collapses it. The scrubber keeps its own drag.
 */
export function ReaderAudioDrawer({
  open,
  title,
  titleLoading,
  versionLabel,
  versionLoading,
  blocks,
  rtl,
  book,
  chapter,
  fontSize,
  fontFamily,
  lineSpacing,
  foregroundColor,
  lyrics,
  bottomChromeInset,
  onCoveredHeight,
}: ReaderAudioDrawerProps): ReactNode {
  const live = useReaderLyricsLive(lyrics.live)
  const collapseRef = useRef(lyrics.collapseReaderDrawer)
  collapseRef.current = lyrics.collapseReaderDrawer
  const scrubbingRef = useRef(false)
  // Keep the card mounted until the finger lifts, so a caret tap cannot land on the verse below.
  const [linger, setLinger] = useState(false)
  const pan = useMemo(
    () =>
      PanResponder.create({
        // Capture, so a drag that starts on a drawer button still reaches the drawer.
        onMoveShouldSetPanResponderCapture: (_event, gesture) =>
          readerAudioDrawerDragShouldCapture(gesture.dy, gesture.dx, scrubbingRef.current),
        onPanResponderRelease: (_event, gesture) => {
          if (readerAudioDrawerDragCollapses(gesture.dy, gesture.dx)) {
            collapseRef.current()
          }
        },
      }),
    [],
  )

  if (!open && !linger) {
    return null
  }

  const dockBottom = bottomChromeInset + READER_LYRICS_DRAWER_TAB_GAP

  return (
    <View
      testID="readerAudioDrawer"
      pointerEvents="box-none"
      style={styles.overlay}
      onLayout={(event) => {
        onCoveredHeight(event.nativeEvent.layout.height)
      }}
      onTouchStart={() => setLinger(true)}
      onTouchEnd={() => {
        requestAnimationFrame(() => setLinger(false))
      }}
      onTouchCancel={() => {
        requestAnimationFrame(() => setLinger(false))
      }}
    >
      <View
        pointerEvents="auto"
        style={[styles.dock, { paddingBottom: dockBottom }]}
        {...pan.panHandlers}
      >
        <ReaderAudioDrawerPanel
          title={title}
          titleLoading={titleLoading}
          versionLabel={versionLabel}
          versionLoading={versionLoading}
          blocks={blocks}
          rtl={rtl}
          book={book}
          chapter={chapter}
          fontSize={fontSize}
          fontFamily={fontFamily}
          lineSpacing={lineSpacing}
          foregroundColor={foregroundColor}
          verse={live.verse}
          position={live.position}
          isPlaying={live.isPlaying}
          showsDrawer
          changingChapter={lyrics.changingChapter}
          rate={lyrics.rate}
          sleepMinutes={lyrics.sleepMinutes}
          recording={lyrics.recording}
          recordings={lyrics.recordings}
          narratorsPending={lyrics.narratorsPending}
          canPreviousChapter={lyrics.canPreviousChapter}
          canNextChapter={lyrics.canNextChapter}
          canPreviousVerse={live.canPreviousVerse}
          canNextVerse={live.canNextVerse}
          previousVerseTarget={live.previousVerseTarget}
          nextVerseTarget={live.nextVerseTarget}
          onBack={() => lyrics.collapseReaderDrawer()}
          onToggleDrawer={() => lyrics.collapseReaderDrawer()}
          onTogglePlay={() => lyrics.togglePlay()}
          onPreviousVerse={() => lyrics.previousVerse()}
          onNextVerse={() => lyrics.nextVerse()}
          onPreviousChapter={() => lyrics.previousChapter()}
          onNextChapter={() => lyrics.nextChapter()}
          onSeek={(seconds) => lyrics.seek(seconds)}
          onScrubbingChange={(scrubbing) => {
            scrubbingRef.current = scrubbing
          }}
          onRate={(rate) => lyrics.setRate(rate)}
          onSleep={(minutes) => lyrics.setSleep(minutes)}
          onSelectNarrator={(id) => lyrics.selectNarrator(id)}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2,
  },
  dock: {
    overflow: 'visible',
  },
})
