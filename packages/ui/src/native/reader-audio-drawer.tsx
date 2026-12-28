import { useMemo, useRef, type ReactNode } from 'react'
import { PanResponder, StyleSheet, View } from 'react-native'

import type { FontFamily } from '../lib/reader-fonts'
import type { Block } from './scripture/parse-passage'
import { READER_LYRICS_DRAWER_TAB_GAP } from '../theme/reader-lyrics-drawer'
import { ReaderAudioDrawerPanel } from './reader-lyrics-view'
import {
  useReaderLyricsLive,
  type ReaderLyricsApi,
} from './use-reader-lyrics'

const COLLAPSE_DY = 48

type ReaderAudioDrawerProps = {
  open: boolean
  title: string
  versionLabel: string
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
  versionLabel,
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
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) =>
          gesture.dy > 12 && gesture.dy > Math.abs(gesture.dx) * 1.2,
        onPanResponderRelease: (_event, gesture) => {
          if (gesture.dy >= COLLAPSE_DY) {
            collapseRef.current()
          }
        },
      }),
    [],
  )

  if (!open) {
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
    >
      <View
        pointerEvents="auto"
        style={[styles.dock, { paddingBottom: dockBottom }]}
        {...pan.panHandlers}
      >
        <ReaderAudioDrawerPanel
          title={title}
          versionLabel={versionLabel}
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
