import {
  useAudioBibles,
  useYouVersion,
  type AudioBible,
} from '@youversion/platform-react-native-expo-core'
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { AppState } from 'react-native'

import type { TimedVerse } from '../audio/bible-audio-clip'
import type { BibleAudioPlayback } from '../audio/bible-audio-playback'
import { getSharedBibleAudioPlayback } from '../audio/bible-audio-session'
import type { AudioBibleSelection } from '../audio/bible-audio-types'
import {
  loadReaderRecordings,
  readerSelectionKey,
  recordingIdsKey,
  type ReaderRecording,
} from './reader-audio-load'
import {
  preferredRouteId,
  readPreferredAudioBibleStableId,
  stableIdForRecordingId,
  writePreferredAudioBibleStableId,
} from './reader-audio-preference'
import { ReaderLyricsController } from './lyrics/reader-lyrics-controller'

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
  /** The Reader could not load this chapter's text, or its version is refused, and shows a message instead. */
  textFailed?: boolean
  selection?: AudioBibleSelection
  nextChapter: ReaderChapterStep | null
  /** The book list is still loading, so a null `nextChapter` is not yet the end of the Bible. */
  nextChapterPending?: boolean
  previousChapter: ReaderChapterStep | null
  onChapterChange: (next: { book: string; chapter: string }) => void
}

export type ReaderLyricsApi = {
  available: boolean
  /** True while this chapter's audio lookup has not finished. */
  audioChecking: boolean
  /** Last finished lookup. Null until the first one finishes. */
  audioConfirmed: boolean | null
  showsLyrics: boolean
  showsDrawer: boolean
  /** Drawer mode has started. Survives collapse. */
  readerSession: boolean
  changingChapter: boolean
  rate: number
  sleepMinutes: number | null
  recording: ReaderRecording | null
  recordings: readonly ReaderRecording[]
  narratorsPending: boolean
  canPreviousChapter: boolean
  canNextChapter: boolean
  seekCount: number
  /** Feeds `useReaderLyricsLive`; only the view that shows playback should subscribe. */
  live: ReaderLyricsLiveSource
  openLyrics: () => void
  /** Opens the reader drawer. The first open starts playback; a later open only shows it. */
  openReaderDrawer: () => void
  /** Hides the reader drawer without stopping playback. */
  collapseReaderDrawer: () => void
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

type AppliedSelection = {
  loadKey: string
  catalog: readonly AudioBible[]
  /** Null when the selection still has to be applied to this catalog. */
  selectionKey: string | null
}

export function useReaderLyrics({
  enabled,
  versionId,
  book,
  chapter,
  verseNumbers: reportedVerses,
  textFailed = false,
  selection,
  nextChapter,
  nextChapterPending = false,
  previousChapter,
  onChapterChange,
}: UseReaderLyricsOptions): ReaderLyricsApi {
  const audio = useAudioBibles()
  const { appKey, apiHost, installationId } = useYouVersion()
  const ownerId = `reader-lyrics:${useId()}`
  const controller = useRef(new ReaderLyricsController()).current
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot)
  const liveSource = useRef<ReaderLyricsLiveSource>({ controller, ownerId }).current
  const selectionRef = useRef(selection)
  selectionRef.current = selection
  const nextRef = useRef(nextChapter)
  nextRef.current = nextChapter
  const nextPendingRef = useRef(nextChapterPending)
  nextPendingRef.current = nextChapterPending
  const changeRef = useRef(onChapterChange)
  changeRef.current = onChapterChange
  const chapterNumber = Number(chapter)
  const chapterReady = Number.isInteger(chapterNumber) && chapterNumber >= 1
  // The Reader reports a retained chapter, then its refreshed copy: same verses, new array. Keep the
  // first array, or the second report reloads the audio and resets the session.
  const versesRef = useRef(reportedVerses)
  if (!sameVerses(versesRef.current, reportedVerses)) {
    versesRef.current = reportedVerses
  }
  const verseNumbers = versesRef.current
  const numbersKey = verseNumbers === null ? '' : verseNumbers.join(',')
  const loadKey = `${versionId}:${book}:${chapter}:${numbersKey}`
  const [applied, setApplied] = useState<AppliedSelection | null>(null)

  useEffect(() => {
    return subscribePlayback(() => {
      const playback = sharedPlayback()
      if (playback === null) {
        return
      }
      // The latest Play wins: a BibleCard started during a chapter load keeps the player, and the chapter lands paused.
      const current = playback.getSnapshot()
      if (current.status === 'playing' && current.ownerId !== ownerId) {
        controller.cancelPlayIntent()
      }
      const interrupted = playback.takeInterruptedPosition(ownerId)
      if (interrupted !== null) {
        controller.noteIdle(interrupted)
        return
      }
      if (playback.getCompletedOwnerId() !== ownerId) {
        return
      }
      playback.acknowledgeCompleted(ownerId)
      const next = nextRef.current
      if (next === null) {
        // Pin the finished position so Play restarts the chapter, as Swift's retainsPositionAtEnd does.
        const clip = controller.getSnapshot().recording?.clip
        if (clip !== undefined) {
          controller.noteIdle(clip.endSeconds)
        }
        if (nextPendingRef.current) {
          controller.deferAdvance(chapterKey(versionId, book, chapter))
        }
        return
      }
      controller.prepareChapter(chapterKey(versionId, next.bookId, next.chapterId), true)
      changeRef.current({ book: next.bookId, chapter: next.chapterId })
    })
  }, [book, chapter, controller, ownerId, versionId])

  // The chapter finished while the book list was loading: advance now that the list has settled.
  useEffect(() => {
    if (
      nextChapterPending ||
      !controller.takeDeferredAdvance(chapterKey(versionId, book, chapter))
    ) {
      return
    }
    const next = nextRef.current
    if (next === null) {
      return
    }
    controller.prepareChapter(chapterKey(versionId, next.bookId, next.chapterId), true)
    changeRef.current({ book: next.bookId, chapter: next.chapterId })
  }, [book, chapter, controller, nextChapterPending, versionId])

  // Backgrounding stops playback, but a chapter still loading would start it again when it lands.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        controller.cancelPlayIntent()
      }
    })
    return () => {
      subscription.remove()
    }
  }, [controller])

  // The Reader clears its verses as soon as the location changes; leave the old chapter now, not when they return.
  useEffect(() => {
    if (!enabled) {
      return
    }
    const key = chapterKey(versionId, book, chapter)
    const playing = sharedPlayback()?.isOwnerPlaying(ownerId) ?? false
    // A second chapter change can land while the first load has already stopped playback.
    controller.followLocation(key, controller.intendsPlay(playing))
    controller.enterChapter(key)
    sharedPlayback()?.stopOwner(ownerId)
  }, [book, chapter, controller, enabled, ownerId, versionId])

  // Introductions and other non-numeric chapters never start an audio lookup.
  useEffect(() => {
    if (!enabled || chapterReady) {
      return
    }
    controller.settleUnavailable()
    sharedPlayback()?.stopOwner(ownerId)
  }, [book, chapter, chapterReady, controller, enabled, ownerId, versionId])

  // Verses gone for the same chapter means the Reader withdrew its text; a chapter change already reset above.
  const textWithdrawn = verseNumbers === null
  useEffect(() => {
    if (!enabled || !textWithdrawn) {
      return
    }
    const { recording, changingChapter } = controller.getSnapshot()
    if (recording === null || changingChapter) {
      return
    }
    controller.withdrawChapter()
    sharedPlayback()?.stopOwner(ownerId)
  }, [controller, enabled, ownerId, textWithdrawn])

  // Pending text keeps the spinner; failed or refused text will not arrive, so return to the Reader's message.
  useEffect(() => {
    if (!enabled || !textFailed) {
      return
    }
    controller.settleUnavailable()
    sharedPlayback()?.stopOwner(ownerId)
  }, [controller, enabled, ownerId, textFailed])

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
    const selection = selectionRef.current
    const request = { versionId, bookId: book, chapter: chapterNumber, verseNumbers }
    void loadReaderRecordings(
      audio,
      {
        ...request,
        source: { appKey, apiHost, installationId },
        selection,
        preferredId: controller.preferredRecordingId(),
        preferredStableId: readPreferredAudioBibleStableId(),
        signal: abort.signal,
        onCatalog: (catalog) => {
          restoreSessionOrSavedPreference(controller, catalog)
          setApplied({ loadKey, catalog, selectionKey: readerSelectionKey(request, catalog, selection) })
        },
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
        if (abort.signal.aborted) {
          return
        }
        // A failed catalog closes Lyrics like a thrown load, or a chapter step keeps its spinner.
        if (recordings === null) {
          controller.finishLoad(generation, key, [])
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

  // A host can change `audioBibleSelection` mid-chapter; compare what it picks, not the function, so inline callbacks are free.
  const liveSelectionKey =
    enabled && applied !== null && applied.loadKey === loadKey && verseNumbers !== null
      ? readerSelectionKey(
          { versionId, bookId: book, chapter: chapterNumber, verseNumbers },
          applied.catalog,
          selection,
        )
      : null

  useEffect(() => {
    if (
      applied === null ||
      liveSelectionKey === null ||
      liveSelectionKey === applied.selectionKey ||
      verseNumbers === null ||
      snapshot.changingChapter
    ) {
      return
    }
    const generation = controller.currentGeneration()
    const abort = new AbortController()
    const request = { versionId, bookId: book, chapter: chapterNumber, verseNumbers }
    let refreshCatalog: readonly AudioBible[] | null = null
    let eligible: readonly AudioBible[] = []
    void loadReaderRecordings(audio, {
      ...request,
      source: { appKey, apiHost, installationId },
      selection: selectionRef.current,
      preferredId: controller.preferredRecordingId(),
      preferredStableId: readPreferredAudioBibleStableId(),
      signal: abort.signal,
      onCatalog: (catalog, selected) => {
        restoreSessionOrSavedPreference(controller, catalog)
        refreshCatalog = catalog
        eligible = selected
      },
    })
      .then((recordings) => {
        if (abort.signal.aborted || recordings === null) {
          return
        }
        const catalog = refreshCatalog ?? applied.catalog
        // Key what the load used: the same host function can pick differently by now.
        const selectionKey = recordingIdsKey(eligible)
        // The host changed its selection during the load: refresh again before touching playback.
        if (selectionKey !== readerSelectionKey(request, catalog, selectionRef.current)) {
          setApplied({ loadKey: applied.loadKey, catalog, selectionKey: null })
          return
        }
        const playback = sharedPlayback()
        // Resolve among allowed recordings only, so an excluded session pick falls back to the saved one.
        const storedId = preferredRouteId(
          eligible,
          controller.preferredRecordingId(),
          readPreferredAudioBibleStableId(),
        )
        const stop = controller.applySelection(
          generation,
          recordings,
          playback?.getOwnerPosition(ownerId) ?? null,
          storedId,
        )
        if (stop === null) {
          return
        }
        if (stop) {
          playback?.stopOwner(ownerId)
        }
        setApplied({ loadKey: applied.loadKey, catalog, selectionKey })
      })
      .catch(() => {})
    return () => {
      abort.abort()
    }
  }, [
    apiHost,
    appKey,
    applied,
    audio,
    book,
    chapterNumber,
    controller,
    installationId,
    liveSelectionKey,
    ownerId,
    snapshot.changingChapter,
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

  // Read at call time: subscribing here would re-render the whole Reader on every status tick.
  const ownerPosition = () => sharedPlayback()?.getOwnerPosition(ownerId) ?? null
  const ownerPlaying = () => sharedPlayback()?.isOwnerPlaying(ownerId) ?? false

  const playFrom = (at: number | null) => {
    const { recording, changingChapter } = controller.getSnapshot()
    const playback = sharedPlayback()
    // Until the new chapter loads, `recording` is still the old chapter's.
    if (recording === null || changingChapter || playback === null) {
      return
    }
    controller.cancelDeferredAdvance()
    playRecording(playback, controller, ownerId, recording.clip, at)
  }

  return {
    available: enabled && snapshot.available,
    audioChecking: !enabled || snapshot.checking,
    audioConfirmed: enabled ? snapshot.confirmed : null,
    showsLyrics: snapshot.showsLyrics,
    showsDrawer: snapshot.showsDrawer,
    readerSession: snapshot.readerSession,
    changingChapter: snapshot.changingChapter,
    rate: snapshot.rate,
    sleepMinutes: snapshot.sleepMinutes,
    recording: snapshot.recording,
    recordings: snapshot.recordings,
    narratorsPending: snapshot.narratorsPending,
    canPreviousChapter: previousChapter !== null,
    canNextChapter: nextChapter !== null,
    seekCount: snapshot.seekCount,
    live: liveSource,
    openLyrics(): void {
      const play = controller.open()
      if (play) {
        playFrom(null)
      }
    },
    openReaderDrawer(): void {
      const play = controller.openReaderDrawer()
      if (play) {
        playFrom(null)
      }
    },
    collapseReaderDrawer(): void {
      controller.collapseReaderDrawer()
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
      const target = controller.moveVerse(false, ownerPosition())
      if (target !== null) {
        seekOrRemember(ownerId, target)
      }
    },
    nextVerse(): void {
      const target = controller.moveVerse(true, ownerPosition())
      if (target !== null) {
        seekOrRemember(ownerId, target)
      }
    },
    previousChapter(): void {
      if (previousChapter === null) {
        return
      }
      goToChapter(
        controller,
        ownerId,
        controller.intendsPlay(ownerPlaying()),
        versionId,
        previousChapter,
        changeRef.current,
      )
    },
    nextChapter(): void {
      if (nextChapter === null) {
        return
      }
      goToChapter(
        controller,
        ownerId,
        controller.intendsPlay(ownerPlaying()),
        versionId,
        nextChapter,
        changeRef.current,
      )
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
      const playable = controller.getSnapshot().recordings.some((recording) => recording.id === id)
      if (playable && applied !== null) {
        const stableId = stableIdForRecordingId(applied.catalog, id)
        if (stableId !== null) {
          writePreferredAudioBibleStableId(stableId)
        }
      }
      const result = controller.select(id, ownerPosition(), ownerPlaying())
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

function restoreSessionOrSavedPreference(
  controller: ReaderLyricsController,
  catalog: readonly AudioBible[],
): void {
  const restoredId = preferredRouteId(
    catalog,
    controller.preferredRecordingId(),
    readPreferredAudioBibleStableId(),
  )
  if (restoredId !== null) {
    controller.restorePreferredRecordingId(restoredId)
  }
}

function sameVerses(left: readonly number[] | null, right: readonly number[] | null): boolean {
  if (left === null || right === null) {
    return left === right
  }
  return left.length === right.length && left.every((verse, index) => verse === right[index])
}

function sharedPlayback(): BibleAudioPlayback | null {
  try {
    return getSharedBibleAudioPlayback()
  } catch {
    return null
  }
}

/** Every playback change, including completion and interruption; a missing player has none to report. */
function subscribePlayback(listener: () => void): () => void {
  return sharedPlayback()?.subscribe(listener) ?? (() => {})
}

export type ReaderLyricsLiveSource = {
  readonly controller: ReaderLyricsController
  readonly ownerId: string
}

export type ReaderLyricsLive = {
  position: number
  isPlaying: boolean
  verse: TimedVerse | null
  canPreviousVerse: boolean
  canNextVerse: boolean
  previousVerseTarget: TimedVerse | null
  nextVerseTarget: TimedVerse | null
}

type LiveEntry = {
  value: ReaderLyricsLive
  controllerSnapshot: unknown
  display: string
}

/**
 * Playback state for the Lyrics view. Status ticks arrive every 50 ms; this re-renders only when
 * something on screen changes (a timer second, the verse, play state), about once a second.
 */
export function useReaderLyricsLive(source: ReaderLyricsLiveSource): ReaderLyricsLive {
  const { controller } = source
  const cache = useRef<LiveEntry | null>(null)
  const subscribe = useCallback(
    (listener: () => void) => {
      const stopPlayback = subscribePlayback(listener)
      const stopController = controller.subscribe(listener)
      return () => {
        stopPlayback()
        stopController()
      }
    },
    [controller],
  )
  const getSnapshot = (): ReaderLyricsLive => {
    const entry = readLive(controller, source.ownerId)
    const previous = cache.current
    if (
      previous !== null &&
      previous.controllerSnapshot === entry.controllerSnapshot &&
      previous.display === entry.display
    ) {
      return previous.value
    }
    cache.current = entry
    return entry.value
  }
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/**
 * The spoken verse only. Read Along uses this so a playback tick does not
 * redraw the Reader. `enabled` is false outside a drawer session.
 */
export function useReaderLyricsVerse(
  source: ReaderLyricsLiveSource,
  enabled: boolean,
): readonly number[] | null {
  const { controller } = source
  const cache = useRef<readonly number[] | null>(null)
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!enabled) {
        return () => {}
      }
      const stopPlayback = subscribePlayback(listener)
      const stopController = controller.subscribe(listener)
      return () => {
        stopPlayback()
        stopController()
      }
    },
    [controller, enabled],
  )
  const getSnapshot = (): readonly number[] | null => {
    if (!enabled) {
      cache.current = null
      return null
    }
    const playback = sharedPlayback()
    const snapshot = playback?.getSnapshot()
    const owns =
      snapshot !== undefined && snapshot.status !== 'idle' && snapshot.ownerId === source.ownerId
    const live = owns ? (playback?.getOwnerPosition(source.ownerId) ?? null) : null
    const next = controller.displayed(live)?.verses ?? null
    const previous = cache.current
    if (previous !== null && next !== null && sameVerseNumbers(previous, next)) {
      return previous
    }
    cache.current = next
    return next
  }
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function sameVerseNumbers(left: readonly number[], right: readonly number[]): boolean {
  if (left.length !== right.length) {
    return false
  }
  return left.every((verse, index) => verse === right[index])
}

function readLive(controller: ReaderLyricsController, ownerId: string): LiveEntry {
  const playback = sharedPlayback()
  const snapshot = playback?.getSnapshot()
  const owns = snapshot !== undefined && snapshot.status !== 'idle' && snapshot.ownerId === ownerId
  const live = owns ? (playback?.getOwnerPosition(ownerId) ?? null) : null
  const controllerSnapshot = controller.getSnapshot()
  const position = controller.position(live)
  const isPlaying = owns && snapshot.status === 'playing'
  const verse = controller.displayed(live)
  const previousVerseTarget = controller.neighbor(live, false)
  const nextVerseTarget = controller.neighbor(live, true)
  const clip = controllerSnapshot.recording?.clip
  return {
    value: {
      position,
      isPlaying,
      verse,
      canPreviousVerse: previousVerseTarget !== null,
      canNextVerse: nextVerseTarget !== null,
      previousVerseTarget,
      nextVerseTarget,
    },
    controllerSnapshot,
    display: [
      isPlaying,
      live === null,
      clip === undefined
        ? position
        : displayedSeconds(position, clip.startSeconds, clip.endSeconds),
      verseKey(verse),
      verseKey(previousVerseTarget),
      verseKey(nextVerseTarget),
    ].join('|'),
  }
}

/** The whole seconds the scrubber prints, elapsed and remaining. */
function displayedSeconds(position: number, start: number, end: number): string {
  const duration = Math.max(end - start, 0)
  const elapsed = Math.min(Math.max(position - start, 0), duration)
  return `${Math.floor(elapsed)}/${Math.floor(duration - elapsed)}`
}

function verseKey(verse: TimedVerse | null): string {
  return verse === null ? '' : `${verse.verses.join(',')}@${verse.startSeconds}`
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
