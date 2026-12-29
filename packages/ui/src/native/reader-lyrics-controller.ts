import type { TimedVerse } from './bible-audio-clip'
import { adjacentVerse, displayedVerse, verseContains } from './reader-audio-cues'
import type { ReaderRecording } from './reader-audio-load'

export const SLEEP_MINUTES = [5, 10, 15, 30, 60, 120] as const
export const PLAYBACK_RATES = [2, 1.5, 1.25, 1, 0.75] as const

export type ReaderLyricsSnapshot = {
  showsLyrics: boolean
  showsDrawer: boolean
  changingChapter: boolean
  rate: number
  recordings: readonly ReaderRecording[]
  /** Other narrators are still loading after the first one could play. */
  narratorsPending: boolean
  recording: ReaderRecording | null
  sleepMinutes: number | null
  sleepUntil: number | null
  available: boolean
  /** True while this chapter's audio lookup has not finished. */
  checking: boolean
  /**
   * Last finished lookup. Null until the first one finishes. Stays true while the
   * next chapter is checking if the previous chapter had audio.
   */
  confirmed: boolean | null
  /** Drawer mode has started. Survives collapse. Cleared when the session ends. */
  readerSession: boolean
  /** Where playback resumes while the player holds no position. Published so a paused step redraws. */
  idlePosition: number | null
  /** Bumps on every seek, skip, and narrator jump so Read Along can resume following. */
  seekCount: number
}

type ChapterIntent = {
  key: string
  shouldPlay: boolean
}

type ReaderLoadStart = {
  generation: number
  shouldPlay: boolean
}

const EMPTY: ReaderLyricsSnapshot = {
  showsLyrics: false,
  showsDrawer: false,
  changingChapter: false,
  rate: 1,
  recordings: [],
  narratorsPending: false,
  recording: null,
  sleepMinutes: null,
  sleepUntil: null,
  available: false,
  checking: true,
  confirmed: null,
  readerSession: false,
  idlePosition: null,
  seekCount: 0,
}

/** Reader Lyrics presentation. Playback stays in the shared audio player. */
export class ReaderLyricsController {
  private snapshot: ReaderLyricsSnapshot = EMPTY
  private readonly listeners = new Set<() => void>()
  private generation = 0
  private hasOpenedAudio = false
  private preferredId: string | null = null
  private catalog: string | null = null
  private chapterIntent: ChapterIntent | null = null
  private pendingPlay = false
  private enteredKey: string | null = null
  /** A finished chapter whose next chapter is not known yet. Any later action by the listener drops it. */
  private deferredAdvanceKey: string | null = null

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = (): ReaderLyricsSnapshot => this.snapshot

  position(live: number | null): number {
    if (live !== null) {
      return live
    }
    return this.snapshot.idlePosition ?? this.snapshot.recording?.clip.startSeconds ?? 0
  }

  displayed(live: number | null): TimedVerse | null {
    const verses = this.snapshot.recording?.verses
    if (verses === undefined || verses.length === 0) {
      return null
    }
    return displayedVerse(verses, this.position(live))
  }

  neighbor(live: number | null, isNext: boolean): TimedVerse | null {
    const verses = this.snapshot.recording?.verses ?? []
    return adjacentVerse(verses, this.position(live), isNext)
  }

  open(): boolean {
    if (this.snapshot.recording === null || this.snapshot.showsLyrics) {
      return false
    }
    const play = !this.hasOpenedAudio
    this.hasOpenedAudio = true
    this.patch({ showsLyrics: true, showsDrawer: true })
    return play
  }

  /**
   * Opens the reader drawer over the chapter. The first open starts playback.
   * A later open, after collapse, only shows the drawer again.
   */
  openReaderDrawer(): boolean {
    if (
      this.snapshot.recording === null ||
      this.snapshot.changingChapter ||
      this.snapshot.showsLyrics
    ) {
      return false
    }
    if (this.snapshot.readerSession && this.snapshot.showsDrawer) {
      return false
    }
    const play = !this.snapshot.readerSession
    this.hasOpenedAudio = true
    this.patch({ showsLyrics: false, showsDrawer: true, readerSession: true })
    return play
  }

  /** Hides the reader drawer. Playback and the session stay. */
  collapseReaderDrawer(): void {
    if (!this.snapshot.readerSession || this.snapshot.showsLyrics) {
      return
    }
    this.patch({ showsDrawer: false })
  }

  /**
   * A toolbar chapter or version change keeps a reader-drawer session, the way
   * Lyrics keeps its session across a prepared chapter step.
   */
  followLocation(key: string, shouldPlay: boolean): void {
    if (!this.snapshot.readerSession) {
      return
    }
    if (this.chapterIntent?.key === key || key === this.enteredKey) {
      return
    }
    this.prepareChapter(key, shouldPlay)
  }

  /** Leaves Lyrics and stops the session. */
  dismiss(): void {
    // A lookup in flight still lands, so Play returns; clearing pendingPlay keeps it from auto-playing.
    this.hasOpenedAudio = false
    this.chapterIntent = null
    this.pendingPlay = false
    this.deferredAdvanceKey = null
    this.patch({
      idlePosition: null,
      showsLyrics: false,
      showsDrawer: false,
      readerSession: false,
      changingChapter: false,
      sleepMinutes: null,
      sleepUntil: null,
      seekCount: 0,
    })
  }

  toggleDrawer(): void {
    this.patch({ showsDrawer: !this.snapshot.showsDrawer })
  }

  setRate(rate: number): void {
    this.patch({ rate })
  }

  setSleep(minutes: number | null, now: number): void {
    if (minutes === null) {
      this.patch({ sleepMinutes: null, sleepUntil: null })
      return
    }
    this.patch({ sleepMinutes: minutes, sleepUntil: now + minutes * 60_000 })
  }

  expireSleep(): void {
    this.cancelPlayIntent()
    this.patch({ sleepMinutes: null, sleepUntil: null })
  }

  /** A load still in flight lands paused, so a late response cannot start audio. */
  cancelPlayIntent(): void {
    if (this.chapterIntent !== null) {
      this.chapterIntent = { ...this.chapterIntent, shouldPlay: false }
    }
    this.pendingPlay = false
    this.deferredAdvanceKey = null
  }

  select(id: string, live: number | null, playing: boolean): { play: boolean; at: number } | null {
    const replacement = this.snapshot.recordings.find((recording) => recording.id === id)
    if (replacement === undefined) {
      return null
    }
    this.preferredId = id
    this.deferredAdvanceKey = null
    if (this.snapshot.recording?.id === id) {
      return null
    }
    const at = this.sameVerseIn(replacement, live)
    this.patch({
      recording: replacement,
      idlePosition: at,
      seekCount: this.snapshot.seekCount + 1,
    })
    return { play: playing, at }
  }

  /** Where `replacement` narrates the verse on screen, or its start. */
  private sameVerseIn(replacement: ReaderRecording, live: number | null): number {
    const verseNumber = this.displayed(live)?.verses[0]
    if (verseNumber !== undefined) {
      const match = replacement.verses.find((verse) => verseContains(verse, verseNumber))
      if (match !== undefined) {
        return match.startSeconds
      }
    }
    return replacement.clip.startSeconds
  }

  /** Lets a selection refresh notice that a newer chapter load superseded it. */
  currentGeneration(): number {
    return this.generation
  }

  /**
   * Applies a changed `audioBibleSelection` to the chapter on screen. Returns true when playback must
   * stop because its narrator was dropped, or null when a newer load superseded this refresh.
   */
  applySelection(
    generation: number,
    recordings: readonly ReaderRecording[],
    live: number | null,
    preferredId: string | null = null,
  ): boolean | null {
    if (generation !== this.generation) {
      return null
    }
    // The new selection supersedes the chapter load still fetching other narrators.
    this.generation += 1
    const current = this.snapshot.recording
    if (recordings.length === 0) {
      this.clearRecordings()
      return current !== null
    }
    const preferred =
      preferredId === null
        ? undefined
        : recordings.find((recording) => recording.id === preferredId)
    if (preferred !== undefined) {
      if (current !== null && current.id === preferred.id) {
        this.patch({
          recordings,
          narratorsPending: false,
          available: true,
          checking: false,
          confirmed: true,
        })
        return false
      }
      this.patch({
        recordings,
        narratorsPending: false,
        recording: preferred,
        available: true,
        checking: false,
        confirmed: true,
        idlePosition: current === null ? null : this.sameVerseIn(preferred, live),
      })
      return current !== null
    }
    if (current !== null && recordings.some((recording) => recording.id === current.id)) {
      this.patch({
        recordings,
        narratorsPending: false,
        available: true,
        checking: false,
        confirmed: true,
      })
      return false
    }
    // The narrator on screen was dropped: show the first selected one at the same verse, paused.
    const replacement = recordings[0]
    if (replacement === undefined) {
      return null
    }
    this.patch({
      recordings,
      narratorsPending: false,
      recording: replacement,
      available: true,
      checking: false,
      confirmed: true,
      idlePosition: current === null ? null : this.sameVerseIn(replacement, live),
    })
    return current !== null
  }

  moveVerse(isNext: boolean, live: number | null): number | null {
    const verse = this.neighbor(live, isNext)
    if (verse === null) {
      return null
    }
    return this.seek(verse.startSeconds)
  }

  seek(seconds: number): number | null {
    const clip = this.snapshot.recording?.clip
    if (clip === undefined || !Number.isFinite(seconds)) {
      return null
    }
    this.deferredAdvanceKey = null
    const target = Math.min(Math.max(seconds, clip.startSeconds), clip.endSeconds)
    this.patch({ idlePosition: target, seekCount: this.snapshot.seekCount + 1 })
    return target
  }

  noteIdle(seconds: number): void {
    this.patch({ idlePosition: seconds })
  }

  preferredRecordingId(): string | null {
    return this.preferredId
  }

  /** Uses a restored route id for later loads. Does not write the saved preference. */
  restorePreferredRecordingId(id: string): void {
    this.preferredId = id
  }

  /** The chapter finished before the book list could name the next one. */
  deferAdvance(key: string): void {
    this.deferredAdvanceKey = key
  }

  cancelDeferredAdvance(): void {
    this.deferredAdvanceKey = null
  }

  /** True once, when `key` finished and is still waiting for its next chapter. */
  takeDeferredAdvance(key: string): boolean {
    const deferred = this.deferredAdvanceKey === key
    this.deferredAdvanceKey = null
    return deferred
  }

  prepareChapter(key: string, shouldPlay: boolean): void {
    this.deferredAdvanceKey = null
    this.chapterIntent = { key, shouldPlay }
  }

  /** Play intent for the next chapter. A load in flight keeps the intent it started with. */
  intendsPlay(playing: boolean): boolean {
    if (playing) {
      return true
    }
    if (this.chapterIntent !== null) {
      return this.chapterIntent.shouldPlay
    }
    return this.snapshot.changingChapter && this.pendingPlay
  }

  /**
   * Runs when the Reader's location changes, before its verse text arrives, so the old
   * chapter's recording can't play under the new title.
   */
  enterChapter(key: string): void {
    if (key === this.enteredKey) {
      return
    }
    this.enteredKey = key
    this.deferredAdvanceKey = null
    if (this.chapterIntent?.key === key) {
      this.patch({ changingChapter: true, available: false, checking: true, idlePosition: null })
      return
    }
    this.resetChapter()
  }

  /** The Reader withdrew this chapter's text (its version became refused); end the session. */
  withdrawChapter(): void {
    this.generation += 1
    this.chapterIntent = null
    this.resetChapter()
  }

  /**
   * This chapter cannot play: an introduction, failed text, or a refused version.
   * Finish the lookup as a miss so Play does not stay disabled, and drop any play intent.
   */
  settleUnavailable(): void {
    this.generation += 1
    this.chapterIntent = null
    this.clearRecordings()
  }

  startLoad(key: string): ReaderLoadStart {
    this.generation += 1
    const intent = this.chapterIntent
    this.chapterIntent = null
    const continuing = intent?.key === key
    // Narrator ids are scoped to one version's catalog.
    const catalog = key.slice(0, key.indexOf(':'))
    if (catalog !== this.catalog) {
      this.catalog = catalog
      this.preferredId = null
    }
    if (!continuing) {
      this.resetChapter()
    } else {
      this.patch({
        changingChapter: true,
        available: false,
        checking: true,
        narratorsPending: false,
        idlePosition: null,
      })
    }
    this.pendingPlay = continuing && intent.shouldPlay
    return { generation: this.generation, shouldPlay: this.pendingPlay }
  }

  private resetChapter(): void {
    this.deferredAdvanceKey = null
    this.hasOpenedAudio = false
    this.pendingPlay = false
    this.patch({
      // A new chapter starts at its own beginning.
      idlePosition: null,
      showsLyrics: false,
      showsDrawer: false,
      readerSession: false,
      changingChapter: false,
      recordings: [],
      narratorsPending: false,
      recording: null,
      available: false,
      checking: true,
      sleepMinutes: null,
      sleepUntil: null,
      seekCount: 0,
    })
  }

  /** Stores the first playable narrator so playback can start before the rest load. */
  offerFirst(
    generation: number,
    key: string,
    recording: ReaderRecording,
    hasMore: boolean,
  ): boolean {
    if (generation !== this.generation) {
      return false
    }
    const play = this.pendingPlay
    this.pendingPlay = false
    this.patch({
      recording,
      recordings: [recording],
      narratorsPending: hasMore,
      changingChapter: false,
      available: true,
      checking: false,
      confirmed: true,
    })
    return play
  }

  finishLoad(generation: number, key: string, recordings: readonly ReaderRecording[]): boolean {
    if (generation !== this.generation) {
      return false
    }
    const preferred = recordings.find((recording) => recording.id === this.preferredId)
    const recording = preferred ?? recordings[0] ?? null
    if (recording === null) {
      this.clearRecordings()
      return false
    }
    const play = this.pendingPlay && this.snapshot.recording?.id !== recording.id
    this.pendingPlay = false
    this.patch({
      recordings,
      narratorsPending: false,
      recording: this.snapshot.recording ?? recording,
      changingChapter: false,
      available: true,
      checking: false,
      confirmed: true,
    })
    return play
  }

  private clearRecordings(): void {
    this.deferredAdvanceKey = null
    this.pendingPlay = false
    this.hasOpenedAudio = false
    this.patch({
      recordings: [],
      narratorsPending: false,
      recording: null,
      changingChapter: false,
      available: false,
      checking: false,
      confirmed: false,
      showsLyrics: false,
      showsDrawer: false,
      readerSession: false,
      sleepMinutes: null,
      sleepUntil: null,
    })
  }

  private patch(next: Partial<ReaderLyricsSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...next }
    for (const listener of this.listeners) {
      listener()
    }
  }
}
