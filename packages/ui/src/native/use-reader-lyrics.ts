import { useAudioBibles, useYouVersion } from '@youversion/platform-react-native-expo-core'
import { useEffect, useId, useRef, useSyncExternalStore } from 'react'

import type { TimedVerse } from './bible-audio-clip'
import type { BibleAudioPlayback } from './bible-audio-playback'
import { getSharedBibleAudioPlayback } from './bible-audio-session'
import type { AudioBibleSelection } from './bible-audio-types'
import { loadReaderRecordings, type ReaderRecording } from './reader-audio-load'
import { ReaderLyricsController } from './reader-lyrics-controller'

export type ReaderChapterStep = {
  bookId: string
  chapterId: string
}

type UseReaderLyricsOptions = {
  enabled: boolean
  versionId: number
  book: string
  chapter: string
  verseNumbers: readonly number[] | null
  selection?: AudioBibleSelection
  nextChapter: ReaderChapterStep | null
  previousChapter: ReaderChapterStep | null
  onChapterChange: (next: { book: string; chapter: string }) => void
}

export type ReaderLyricsApi = {
  available: boolean
  showsLyrics: boolean
  showsDrawer: boolean
  changingChapter: boolean
  rate: number
  sleepMinutes: number | null
  recording: ReaderRecording | null
  recordings: readonly ReaderRecording[]
  narratorsLoading: boolean
  position: number
  isPlaying: boolean
  verse: TimedVerse | null
  canPreviousChapter: boolean
  canNextChapter: boolean
  canPreviousVerse: boolean
  canNextVerse: boolean
  previousVerseTarget: TimedVerse | null
  nextVerseTarget: TimedVerse | null
  openLyrics: () => void
  dismiss: () => void
  toggleDrawer: () => void
  togglePlay: () => void
  previousVerse: () => void
  nextVerse: () => void
  previousChapter: () => void
  nextChapter: () => void
  seek: (seconds: number) => void
  setRate: (rate: number) => void
  setSleep: (minutes: number | null) => void
  selectNarrator: (id: string) => void
}

export function useReaderLyrics({
  enabled,
  versionId,
  book,
  chapter,
  verseNumbers,
  selection,
  nextChapter,
  previousChapter,
  onChapterChange,
}: UseReaderLyricsOptions): ReaderLyricsApi {
  const audio = useAudioBibles()
  const { appKey, apiHost, installationId } = useYouVersion()
  const ownerId = `reader-lyrics:${useId()}`
  const controller = useRef(new ReaderLyricsController()).current
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot)
  const live = useSyncExternalStore(subscribePlayback, getLive)
  const selectionRef = useRef(selection)
  selectionRef.current = selection
  const nextRef = useRef(nextChapter)
  nextRef.current = nextChapter
  const changeRef = useRef(onChapterChange)
  changeRef.current = onChapterChange
  const chapterNumber = Number(chapter)
  const chapterReady = Number.isInteger(chapterNumber) && chapterNumber >= 1
  const numbersKey = verseNumbers === null ? '' : verseNumbers.join(',')
  const loadKey = `${versionId}:${book}:${chapter}:${numbersKey}`

  useEffect(() => {
    return subscribePlayback(() => {
      const playback = sharedPlayback()
      if (playback === null) {
        return
      }
      if (playback.getCompletedOwnerId() !== ownerId) {
        return
      }
      playback.acknowledgeCompleted(ownerId)
      const next = nextRef.current
      if (next === null) {
        return
      }
      controller.prepareChapter(chapterKey(versionId, next.bookId, next.chapterId), true)
      changeRef.current({ book: next.bookId, chapter: next.chapterId })
    })
  }, [book, controller, ownerId, versionId])

  useEffect(() => {
    if (!enabled || !chapterReady || verseNumbers === null) {
      return
    }
    const playback = sharedPlayback()
    if (playback === null) {
      return
    }
    const key = chapterKey(versionId, book, chapter)
    const { generation } = controller.startLoad(key)
    playback.stopOwner(ownerId)
    const abort = new AbortController()
    let started = false
    void loadReaderRecordings(
      audio,
      {
        source: { appKey, apiHost, installationId },
        versionId,
        bookId: book,
        chapter: chapterNumber,
        verseNumbers,
        selection: selectionRef.current,
        preferredId: controller.preferredRecordingId(),
        signal: abort.signal,
      },
      (recording, hasMore) => {
        if (abort.signal.aborted) {
          return
        }
        const play = controller.offerFirst(generation, key, recording, hasMore)
        if (play) {
          started = true
          playRecording(playback, controller, ownerId, recording.clip, null)
        }
      },
    )
      .then((recordings) => {
        if (recordings === null || abort.signal.aborted) {
          return
        }
        const play = controller.finishLoad(generation, key, recordings)
        const recording = controller.getSnapshot().recording
        if (play && recording !== null && !started) {
          playRecording(playback, controller, ownerId, recording.clip, null)
        }
      })
      .catch(() => {
        if (!abort.signal.aborted) {
          controller.finishLoad(generation, key, [])
        }
      })
    return () => {
      abort.abort()
    }
  }, [
    apiHost,
    appKey,
    audio,
    book,
    chapter,
    chapterNumber,
    chapterReady,
    controller,
    enabled,
    installationId,
    loadKey,
    numbersKey,
    ownerId,
    verseNumbers,
    versionId,
  ])

  useEffect(() => {
    if (snapshot.sleepUntil === null) {
      return
    }
    const delay = snapshot.sleepUntil - Date.now()
    const timer = setTimeout(() => {
      controller.expireSleep()
      const playback = sharedPlayback()
      playback?.pauseOwned(ownerId)
      const position = playback?.getOwnerPosition(ownerId) ?? null
      if (position !== null) {
        controller.noteIdle(position)
      }
    }, Math.max(0, delay))
    return () => {
      clearTimeout(timer)
    }
  }, [controller, ownerId, snapshot.sleepUntil])

  useEffect(() => {
    return () => {
      controller.dismiss()
      sharedPlayback()?.stopOwner(ownerId)
    }
  }, [controller, ownerId])

  const position = controller.position(live.ownerId === ownerId ? live.position : null)
  const isPlaying = live.ownerId === ownerId && live.playing
  const verse = controller.displayed(live.ownerId === ownerId ? live.position : null)
  const previousVerseTarget = controller.neighbor(live.ownerId === ownerId ? live.position : null, false)
  const nextVerseTarget = controller.neighbor(live.ownerId === ownerId ? live.position : null, true)

  const playFrom = (at: number | null) => {
    const recording = controller.getSnapshot().recording
    const playback = sharedPlayback()
    if (recording === null || playback === null) {
      return
    }
    playRecording(playback, controller, ownerId, recording.clip, at)
  }

  return {
    available: enabled && snapshot.available,
    showsLyrics: snapshot.showsLyrics,
    showsDrawer: snapshot.showsDrawer,
    changingChapter: snapshot.changingChapter,
    rate: snapshot.rate,
    sleepMinutes: snapshot.sleepMinutes,
    recording: snapshot.recording,
    recordings: snapshot.recordings,
    narratorsLoading: snapshot.narratorsLoading,
    position,
    isPlaying,
    verse,
    canPreviousChapter: previousChapter !== null,
    canNextChapter: nextChapter !== null,
    canPreviousVerse: previousVerseTarget !== null,
    canNextVerse: nextVerseTarget !== null,
    previousVerseTarget,
    nextVerseTarget,
    openLyrics(): void {
      const play = controller.open()
      if (play) {
        playFrom(null)
      }
    },
    dismiss(): void {
      controller.dismiss()
      sharedPlayback()?.stopOwner(ownerId)
    },
    toggleDrawer(): void {
      controller.toggleDrawer()
    },
    togglePlay(): void {
      const playback = sharedPlayback()
      if (playback === null) {
        return
      }
      if (playback.isOwnerPlaying(ownerId)) {
        const current = playback.getOwnerPosition(ownerId)
        if (current !== null) {
          controller.noteIdle(current)
        }
        playback.pauseOwned(ownerId)
        return
      }
      playFrom(null)
    },
    previousVerse(): void {
      const target = controller.moveVerse(false, live.ownerId === ownerId ? live.position : null)
      if (target !== null) {
        seekOrRemember(ownerId, target)
      }
    },
    nextVerse(): void {
      const target = controller.moveVerse(true, live.ownerId === ownerId ? live.position : null)
      if (target !== null) {
        seekOrRemember(ownerId, target)
      }
    },
    previousChapter(): void {
      if (previousChapter === null) {
        return
      }
      goToChapter(controller, ownerId, controller.intendsPlay(isPlaying), versionId, previousChapter, changeRef.current)
    },
    nextChapter(): void {
      if (nextChapter === null) {
        return
      }
      goToChapter(controller, ownerId, controller.intendsPlay(isPlaying), versionId, nextChapter, changeRef.current)
    },
    seek(seconds: number): void {
      const target = controller.seek(seconds)
      if (target !== null) {
        seekOrRemember(ownerId, target)
      }
    },
    setRate(rate: number): void {
      controller.setRate(rate)
      sharedPlayback()?.setOwnedRate(ownerId, rate)
    },
    setSleep(minutes: number | null): void {
      controller.setSleep(minutes, Date.now())
    },
    selectNarrator(id: string): void {
      const result = controller.select(
        id,
        live.ownerId === ownerId ? live.position : null,
        isPlaying,
      )
      if (result === null) {
        return
      }
      const playback = sharedPlayback()
      if (playback === null) {
        return
      }
      playback.stopOwner(ownerId)
      if (result.play) {
        playFrom(result.at)
      }
    },
  }
}

type LivePlayback = {
  ownerId: string | null
  playing: boolean
  position: number | null
}

let livePlayback: LivePlayback = { ownerId: null, playing: false, position: null }
const liveListeners = new Set<() => void>()

function sharedPlayback(): BibleAudioPlayback | null {
  try {
    return getSharedBibleAudioPlayback()
  } catch {
    return null
  }
}

function subscribePlayback(listener: () => void): () => void {
  liveListeners.add(listener)
  const playback = sharedPlayback()
  if (playback === null) {
    return () => {
      liveListeners.delete(listener)
    }
  }
  const unsubscribe = playback.subscribe(() => {
    publishLive(playback)
  })
  publishLive(playback)
  return () => {
    unsubscribe()
    liveListeners.delete(listener)
  }
}

function getLive(): LivePlayback {
  return livePlayback
}

function publishLive(playback: BibleAudioPlayback): void {
  const snapshot = playback.getSnapshot()
  const ownerId = snapshot.status === 'idle' ? null : snapshot.ownerId
  const next: LivePlayback = {
    ownerId,
    playing: snapshot.status === 'playing',
    position: ownerId === null ? null : playback.getOwnerPosition(ownerId),
  }
  if (
    livePlayback.ownerId === next.ownerId &&
    livePlayback.playing === next.playing &&
    livePlayback.position === next.position
  ) {
    return
  }
  livePlayback = next
  for (const listener of liveListeners) {
    listener()
  }
}

function playRecording(
  playback: BibleAudioPlayback,
  controller: ReaderLyricsController,
  ownerId: string,
  clip: { url: string; startSeconds: number; endSeconds: number },
  at: number | null,
): void {
  const livePosition = playback.getOwnerPosition(ownerId)
  const seconds = at ?? controller.position(livePosition)
  let start: number | null
  if (seconds >= clip.endSeconds) {
    start = clip.startSeconds
  } else if (at !== null) {
    start = at
  } else if (livePosition !== null) {
    start = null
  } else {
    start = seconds
  }
  playback.playOwned(clip, ownerId, ownerId, start, controller.getSnapshot().rate)
}

function seekOrRemember(ownerId: string, seconds: number): void {
  const playback = sharedPlayback()
  if (playback !== null && playback.getOwnerPosition(ownerId) !== null) {
    playback.seekOwned(ownerId, seconds)
  }
}

function goToChapter(
  controller: ReaderLyricsController,
  ownerId: string,
  playing: boolean,
  versionId: number,
  step: ReaderChapterStep,
  onChapterChange: (next: { book: string; chapter: string }) => void,
): void {
  controller.prepareChapter(chapterKey(versionId, step.bookId, step.chapterId), playing)
  sharedPlayback()?.stopOwner(ownerId)
  onChapterChange({ book: step.bookId, chapter: step.chapterId })
}

function chapterKey(versionId: number, book: string, chapter: string): string {
  return `${versionId}:${book}:${chapter}`
}
