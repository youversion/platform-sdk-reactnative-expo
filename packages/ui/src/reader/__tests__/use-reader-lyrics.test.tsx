import { act, renderHook } from '@testing-library/react-native'
import {
  mmkvStorage,
  type AudioBible,
  type AudioBibleChapter,
  type UseAudioBiblesResult,
} from '@youversion/platform-react-native-expo-core'
import { useState } from 'react'
import { AppState, type AppStateStatus } from 'react-native'

import { READER_AUDIO_BIBLE_STABLE_ID_PERSIST_KEY } from '../../lib/constants'
import { FakeAudioTransport } from '../../test-utils/fake-audio-transport'
import { youVersionProviderWrapper } from '../../test-utils/youversion-provider-wrapper'
import {
  clearBibleAudioCatalogCache,
  loadCachedAudioBiblePage,
  MAX_CACHED_AUDIO_PAGES,
} from '../../audio/bible-audio-catalog-cache'
import { BibleAudioPlayback } from '../../audio/bible-audio-playback'
import {
  getSharedBibleAudioPlayback,
  resetBibleAudioSessionForTests,
  setSharedBibleAudioPlayback,
} from '../../audio/bible-audio-session'
import type { AudioBibleSelection } from '../../audio/bible-audio-types'
import { useReaderLyrics, useReaderLyricsLive, type ReaderChapterStep } from '../use-reader-lyrics'

type Timing = { verse: string; start: number; end: number }
type ChapterAudio = { duration: number; timings: Timing[] | null }

/** Reader order used for adjacent chapters: John → Acts crosses a book; Revelation 22 ends the Bible. */
const ORDER = ['JHN.1', 'JHN.2', 'JHN.3', 'ACT.1', 'ACT.2', 'REV.22'] as const
const VERSES = new Map<string, number[]>([
  ['JHN.INTRO', [1]],
  ['JHN.1', [1, 2, 3, 4, 5]],
  ['JHN.2', [1, 2, 3]],
  ['JHN.3', [1, 2, 3]],
  ['ACT.1', [1, 2]],
  ['ACT.2', [1, 2]],
  ['REV.22', [1, 2]],
])

/** NIV John 1–3 with The Listener's Bible (3) and the synthetic voice (3112); timings are YPE-6873's. */
const CHAPTER_TABLE = {
  '3': {
    'JHN.1': {
      duration: 30,
      timings: [
        { verse: '1', start: 0.64, end: 5 },
        { verse: '2', start: 5, end: 10 },
        { verse: '3', start: 10, end: 15 },
        // Grouped cue, then a gap before verse 5.
        { verse: '4+JHN.1.5', start: 15, end: 20 },
      ],
    },
    'JHN.2': {
      duration: 20,
      timings: [
        { verse: '1', start: 0.36, end: 5 },
        { verse: '2', start: 5, end: 10 },
        { verse: '3', start: 10, end: 15 },
      ],
    },
    'JHN.3': {
      duration: 20,
      timings: [
        { verse: '1', start: 0.2, end: 5 },
        { verse: '2', start: 5, end: 10 },
        { verse: '3', start: 10, end: 15 },
      ],
    },
    'ACT.1': {
      duration: 12,
      timings: [
        { verse: '1', start: 1, end: 6 },
        { verse: '2', start: 6, end: 12 },
      ],
    },
    'REV.22': {
      duration: 12,
      timings: [
        { verse: '1', start: 1, end: 6 },
        { verse: '2', start: 6, end: 12 },
      ],
    },
  },
  '3112': {
    'JHN.1': {
      duration: 30,
      timings: [
        { verse: '1', start: 2, end: 7 },
        { verse: '2', start: 7, end: 12 },
        { verse: '3', start: 12, end: 17 },
        { verse: '4', start: 17, end: 20 },
        { verse: '5', start: 20, end: 24 },
      ],
    },
    'JHN.2': {
      duration: 20,
      timings: [
        { verse: '1', start: 2.3, end: 6 },
        { verse: '2', start: 6, end: 11 },
        { verse: '3', start: 11, end: 16 },
      ],
    },
  },
  untimed: {
    'JHN.1': { duration: 40, timings: null },
    'JHN.2': { duration: 40, timings: null },
  },
} satisfies Record<string, Record<string, ChapterAudio>>

const CHAPTERS = new Map<string, ChapterAudio>(
  Object.entries(CHAPTER_TABLE).flatMap(([id, chapters]) =>
    Object.entries(chapters).map(([passage, chapter]): [string, ChapterAudio] => [
      `${id}:${passage}`,
      chapter,
    ]),
  ),
)

function catalogEntry(
  id: string,
  versionId: number,
  stableId: string = versionId === 222 ? `other-${id}` : `stable-${id}`,
): AudioBible {
  return {
    id,
    stable_id: stableId,
    title: id === '3' ? "The Listener's Bible" : id,
    dramatized: false,
    has_timings: id !== 'untimed',
    copyright: `© ${id}`,
    organization_id: null,
    bible_ids: [versionId],
    language_tag: 'en',
  }
}

function deferred() {
  let resolve = () => {}
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve: () => resolve() }
}

class FakeAudioBibles {
  catalog = ['3', '3112', 'untimed']
  catalogFails = false
  holds = new Map<string, Promise<void>>()
  chapterCalls: string[] = []
  /** Maps a logical recording to the route id this catalog listing currently returns. */
  routeIds = new Map<string, string>()
  stableIds = new Map<string, string>()

  routeId(logicalId: string): string {
    return this.routeIds.get(logicalId) ?? logicalId
  }

  logicalId(routeId: string): string {
    for (const [logical, current] of this.routeIds) {
      if (current === routeId) {
        return logical
      }
    }
    return routeId
  }

  hold(recordingId: string, passage: string): () => void {
    const gate = deferred()
    this.holds.set(`${recordingId}:${passage}`, gate.promise)
    return () => gate.resolve()
  }

  private readonly unused = async () => ({
    ok: false as const,
    error: { kind: 'transient' as const, message: 'unused' },
  })

  readonly api: UseAudioBiblesResult = {
    list: async (params) =>
      this.catalogFails
        ? { ok: false as const, error: { kind: 'transient' as const, message: 'offline' } }
        : {
            ok: true as const,
            value: {
              data: this.catalog.map((id) =>
                catalogEntry(
                  this.routeId(id),
                  Number(params?.bible_id),
                  this.stableIds.get(id) ??
                    (Number(params?.bible_id) === 222 ? `other-${id}` : `stable-${id}`),
                ),
              ),
              next_page_token: null,
              total_size: this.catalog.length,
            },
          },
    get: this.unused,
    getIndex: this.unused,
    getBooks: this.unused,
    getBook: this.unused,
    getChapters: this.unused,
    getChapter: async (id, bookId, chapterId) => {
      const logicalId = this.logicalId(id)
      const passage = `${bookId}.${chapterId}`
      this.chapterCalls.push(`${id}:${passage}`)
      await this.holds.get(`${logicalId}:${passage}`)
      const audio = CHAPTERS.get(`${logicalId}:${passage}`)
      if (audio === undefined) {
        return { ok: true as const, value: null }
      }
      const value: AudioBibleChapter = {
        id: chapterId,
        passage_id: passage,
        duration_ms: audio.duration * 1000,
        playback_sources: [{ format: 'mp3', url: `https://audio.test/${id}/${passage}.mp3` }],
        timings:
          audio.timings === null
            ? null
            : audio.timings.map((timing) => ({
                passage_id: `${passage}.${timing.verse}`,
                start_ms: Math.round(timing.start * 1000),
                end_ms: Math.round(timing.end * 1000),
              })),
      }
      return { ok: true as const, value }
    },
  }
}

function step(passage: string | undefined): ReaderChapterStep | null {
  if (passage === undefined) {
    return null
  }
  const [bookId = '', chapterId = ''] = passage.split('.')
  return { bookId, chapterId }
}

type HarnessProps = {
  selection?: AudioBibleSelection
  versionId?: number
  verses?: number[]
  /** Passages whose verse text has not arrived, as in the Reader between a location change and its fetch. */
  heldVerses?: string[]
  /** Passages whose verse text failed to load, as the Reader reports behind its error and Retry. */
  failedVerses?: string[]
  /** The book list has not arrived, so the next chapter is not known yet. */
  booksPending?: boolean
  /** The book list settled without naming a next chapter. */
  booksFailed?: boolean
}

let harnessRenders = 0

function useHarness(
  start: string,
  {
    selection,
    versionId = 111,
    verses,
    heldVerses,
    failedVerses,
    booksPending = false,
    booksFailed = false,
  }: HarnessProps,
) {
  harnessRenders += 1
  const [location, setLocation] = useState(() => {
    const [book = '', chapter = ''] = start.split('.')
    return { book, chapter }
  })
  const passage = `${location.book}.${location.chapter}`
  const index = ORDER.findIndex((entry) => entry === passage)
  const go = (passage: string) => {
    const [book = '', chapter = ''] = passage.split('.')
    setLocation({ book, chapter })
  }
  const lyrics = useReaderLyrics({
    enabled: true,
    versionId,
    book: location.book,
    chapter: location.chapter,
    verseNumbers:
      heldVerses?.includes(passage) || failedVerses?.includes(passage)
        ? null
        : (verses ?? VERSES.get(passage) ?? null),
    textFailed: failedVerses?.includes(passage) ?? false,
    selection,
    nextChapter: booksPending || booksFailed ? null : step(ORDER[index + 1]),
    nextChapterPending: booksPending,
    previousChapter: index > 0 ? step(ORDER[index - 1]) : null,
    onChapterChange: (next) => setLocation(next),
  })
  const live = useReaderLyricsLive(lyrics.live)
  return { passage, go, lyrics: { ...lyrics, ...live } }
}

let transport: FakeAudioTransport
let audio: FakeAudioBibles

async function flush(): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await act(async () => {})
  }
}

async function mount(start = 'JHN.1', props: HarnessProps = {}) {
  const wrapper = youVersionProviderWrapper('light', undefined, { useAudioBibles: () => audio.api })
  const hook = renderHook((current: HarnessProps) => useHarness(start, current), {
    wrapper,
    initialProps: props,
  })
  await flush()
  return hook
}

async function progress(seconds: number): Promise<void> {
  await act(async () => {
    transport.setPosition(seconds)
  })
}

async function press(action: () => void): Promise<void> {
  await act(async () => {
    action()
  })
  await flush()
}

beforeEach(() => {
  jest.useRealTimers()
  resetBibleAudioSessionForTests()
  clearBibleAudioCatalogCache()
  mmkvStorage.clearAll()
  transport = new FakeAudioTransport()
  setSharedBibleAudioPlayback(new BibleAudioPlayback(transport))
  audio = new FakeAudioBibles()
})

function savedStableId(): string | undefined {
  return mmkvStorage.getString(READER_AUDIO_BIBLE_STABLE_ID_PERSIST_KEY)
}

describe('useReaderLyrics — entry, collapse, and back', () => {
  it('opens Lyrics from Reader Play and starts the chapter at offset 0', async () => {
    const { result } = await mount()
    expect(result.current.lyrics.available).toBe(true)

    await press(() => result.current.lyrics.openLyrics())

    expect(result.current.lyrics.showsLyrics).toBe(true)
    expect(result.current.lyrics.showsDrawer).toBe(true)
    expect(result.current.lyrics.isPlaying).toBe(true)
    expect(transport.url).toBe('https://audio.test/3/JHN.1.mp3')
    expect(transport.startSeconds).toBe(0)
    expect(result.current.lyrics.verse?.verses).toEqual([1])
  })

  it('opens the reader drawer on the first Play, then collapse and reopen keep playback', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openReaderDrawer())

    expect(result.current.lyrics.showsLyrics).toBe(false)
    expect(result.current.lyrics.showsDrawer).toBe(true)
    expect(result.current.lyrics.readerSession).toBe(true)
    expect(result.current.lyrics.isPlaying).toBe(true)
    const plays = transport.playCalls

    await press(() => result.current.lyrics.collapseReaderDrawer())
    expect(result.current.lyrics.showsDrawer).toBe(false)
    expect(result.current.lyrics.readerSession).toBe(true)
    expect(result.current.lyrics.isPlaying).toBe(true)

    await press(() => result.current.lyrics.openReaderDrawer())
    expect(result.current.lyrics.showsDrawer).toBe(true)
    expect(result.current.lyrics.isPlaying).toBe(true)
    expect(transport.playCalls).toBe(plays)
  })

  it('re-renders when the shown second changes, not on every status tick', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    await progress(2.1)
    const before = harnessRenders

    await progress(2.3)
    await progress(2.6)
    await progress(2.95)
    expect(harnessRenders).toBe(before)
    expect(result.current.lyrics.position).toBe(2.1)

    await progress(3.05)
    expect(harnessRenders).toBe(before + 1)
    expect(result.current.lyrics.position).toBe(3.05)
  })

  it('collapses only the controls and keeps the verse, position, and paused state', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    await progress(6)
    await press(() => result.current.lyrics.togglePlay())
    expect(result.current.lyrics.isPlaying).toBe(false)

    await press(() => result.current.lyrics.toggleDrawer())
    expect(result.current.lyrics.showsLyrics).toBe(true)
    expect(result.current.lyrics.showsDrawer).toBe(false)
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(result.current.lyrics.position).toBe(6)
    expect(result.current.lyrics.verse?.verses).toEqual([2])

    await press(() => result.current.lyrics.toggleDrawer())
    expect(result.current.lyrics.showsDrawer).toBe(true)
    expect(result.current.lyrics.position).toBe(6)

    await press(() => result.current.lyrics.togglePlay())
    expect(result.current.lyrics.isPlaying).toBe(true)
    expect(result.current.lyrics.position).toBe(6)
  })

  it('keeps playing while collapsed', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.toggleDrawer())
    expect(result.current.lyrics.isPlaying).toBe(true)
    await press(() => result.current.lyrics.toggleDrawer())
    expect(result.current.lyrics.isPlaying).toBe(true)
  })

  it('backgrounding stops playback but keeps the verse and resume point', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    await progress(7)
    expect(result.current.lyrics.verse?.verses).toEqual([2])

    await press(() => getSharedBibleAudioPlayback().stopAll())
    expect(result.current.lyrics.showsLyrics).toBe(true)
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(result.current.lyrics.verse?.verses).toEqual([2])

    await press(() => result.current.lyrics.togglePlay())
    expect(result.current.lyrics.isPlaying).toBe(true)
    expect(transport.startSeconds).toBe(7)
  })

  it('Back returns to reading and ends playback', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.dismiss())
    expect(result.current.lyrics.showsLyrics).toBe(false)
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(transport.url).toBeNull()

    // Reopening starts a new session.
    await press(() => result.current.lyrics.openLyrics())
    expect(result.current.lyrics.isPlaying).toBe(true)
    expect(transport.startSeconds).toBe(0)
  })
})

describe('useReaderLyrics — verse navigation and cues (YPE-6873)', () => {
  it('Next Verse during the announcement goes straight to verse 2', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    expect(result.current.lyrics.position).toBe(0)
    expect(result.current.lyrics.canPreviousVerse).toBe(false)

    await press(() => result.current.lyrics.nextVerse())
    expect(transport.positionSeconds).toBe(5)
    expect(result.current.lyrics.verse?.verses).toEqual([2])
  })

  it.each([
    ['JHN.1', 0.64],
    ['JHN.2', 0.36],
    ['JHN.3', 0.2],
  ])('seeking back to verse 1 in %s uses the verse 1 cue, not offset 0', async (passage, cue) => {
    const { result } = await mount(passage)
    await press(() => result.current.lyrics.openLyrics())
    expect(transport.startSeconds).toBe(0)

    await press(() => result.current.lyrics.nextVerse())
    expect(result.current.lyrics.verse?.verses).toEqual([2])
    await press(() => result.current.lyrics.previousVerse())
    expect(transport.positionSeconds).toBe(cue)
    expect(result.current.lyrics.verse?.verses).toEqual([1])
  })

  it('seeking back to verse 1 with the synthetic voice uses its 2.3s cue', async () => {
    const { result } = await mount('JHN.2')
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.selectNarrator('3112'))
    await press(() => result.current.lyrics.nextVerse())
    expect(transport.positionSeconds).toBe(6)
    await press(() => result.current.lyrics.previousVerse())
    expect(transport.positionSeconds).toBe(2.3)
  })

  it('shows grouped cues together and holds the last verse through a gap', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    await progress(16)
    expect(result.current.lyrics.verse?.verses).toEqual([4, 5])
    await progress(25)
    expect(result.current.lyrics.verse?.verses).toEqual([4, 5])
    expect(result.current.lyrics.canNextVerse).toBe(false)
  })

  it('follows cues through a seek', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.seek(11))
    expect(result.current.lyrics.verse?.verses).toEqual([3])
    await press(() => result.current.lyrics.seek(2))
    expect(result.current.lyrics.verse?.verses).toEqual([1])
  })

  it('verse steps while paused move the resume point', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.togglePlay())
    await press(() => result.current.lyrics.nextVerse())
    expect(result.current.lyrics.verse?.verses).toEqual([2])
    expect(result.current.lyrics.isPlaying).toBe(false)
    await press(() => result.current.lyrics.togglePlay())
    expect(transport.positionSeconds).toBe(5)
  })
  it('verse steps after a paused chapter change update the screen', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.togglePlay())
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(result.current.lyrics.verse?.verses).toEqual([1])

    await press(() => result.current.lyrics.nextVerse())
    expect(result.current.lyrics.verse?.verses).toEqual([2])
    expect(result.current.lyrics.position).toBe(5)
    await press(() => result.current.lyrics.previousVerse())
    expect(result.current.lyrics.verse?.verses).toEqual([1])
    expect(result.current.lyrics.position).toBe(0.36)
    await press(() => result.current.lyrics.togglePlay())
    expect(transport.startSeconds).toBe(0.36)
  })
})

describe('useReaderLyrics — untimed audio', () => {
  it('plays an untimed whole chapter without verse stepping', async () => {
    audio.catalog = ['untimed']
    const { result } = await mount()
    expect(result.current.lyrics.available).toBe(true)
    await press(() => result.current.lyrics.openLyrics())
    expect(result.current.lyrics.isPlaying).toBe(true)
    expect(result.current.lyrics.recording?.clip).toMatchObject({ startSeconds: 0, endSeconds: 40 })
    expect(result.current.lyrics.verse).toBeNull()
    expect(result.current.lyrics.canNextVerse).toBe(false)
    expect(result.current.lyrics.canPreviousVerse).toBe(false)
  })

  it('plays every narrator as a whole file for a chapter with no verse text, cues or not', async () => {
    const { result } = await mount('JHN.1', { verses: [] })
    expect(result.current.lyrics.available).toBe(true)
    expect(result.current.lyrics.recordings.map((recording) => recording.id)).toEqual([
      '3',
      '3112',
      'untimed',
    ])
    expect(result.current.lyrics.recording?.clip).toMatchObject({ startSeconds: 0, endSeconds: 30 })
    expect(result.current.lyrics.recording?.verses).toEqual([])
    await press(() => result.current.lyrics.openLyrics())
    expect(result.current.lyrics.isPlaying).toBe(true)
    expect(result.current.lyrics.verse).toBeNull()
    expect(result.current.lyrics.canNextVerse).toBe(false)
  })
})

describe('useReaderLyrics — chapter navigation', () => {
  it.each([true, false])(
    'manual next chapter preserves play intent (playing: %s)',
    async (playing) => {
      const { result } = await mount()
      await press(() => result.current.lyrics.openLyrics())
      if (!playing) {
        await press(() => result.current.lyrics.togglePlay())
      }
      await press(() => result.current.lyrics.nextChapter())

      expect(result.current.passage).toBe('JHN.2')
      expect(result.current.lyrics.showsLyrics).toBe(true)
      expect(result.current.lyrics.showsDrawer).toBe(true)
      expect(result.current.lyrics.isPlaying).toBe(playing)
      expect(result.current.lyrics.recording?.clip.url).toBe('https://audio.test/3/JHN.2.mp3')
    },
  )

  it.each([true, false])(
    'a manual chapter change after a verse step starts the new chapter at 0 (playing: %s)',
    async (playing) => {
      const { result } = await mount()
      await press(() => result.current.lyrics.openLyrics())
      await press(() => result.current.lyrics.nextVerse())
      await press(() => result.current.lyrics.nextVerse())
      if (!playing) {
        await press(() => result.current.lyrics.togglePlay())
      }
      await press(() => result.current.lyrics.nextChapter())
      expect(result.current.lyrics.position).toBe(0)
      expect(result.current.lyrics.verse?.verses).toEqual([1])
      if (!playing) {
        await press(() => result.current.lyrics.togglePlay())
      }
      expect(transport.url).toBe('https://audio.test/3/JHN.2.mp3')
      expect(transport.startSeconds).toBe(0)
    },
  )

  it('a paused chapter change cannot replay the old chapter before the new verses arrive', async () => {
    const { result, rerender } = await mount('JHN.1', { heldVerses: ['JHN.2'] })
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.togglePlay())
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.passage).toBe('JHN.2')
    expect(result.current.lyrics.changingChapter).toBe(true)

    const loads = transport.loadCalls
    await press(() => result.current.lyrics.togglePlay())
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(transport.loadCalls).toBe(loads)
    expect(transport.url).toBeNull()

    rerender({ heldVerses: [] })
    await flush()
    expect(result.current.lyrics.changingChapter).toBe(false)
    expect(result.current.lyrics.recording?.clip.url).toBe('https://audio.test/3/JHN.2.mp3')
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(transport.url).toBeNull()
  })

  it('stops and closes when the Reader withdraws the current chapter text', async () => {
    const { result, rerender } = await mount('JHN.1')
    await press(() => result.current.lyrics.openLyrics())
    expect(result.current.lyrics.isPlaying).toBe(true)

    rerender({ heldVerses: ['JHN.1'] })
    await flush()
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(result.current.lyrics.showsLyrics).toBe(false)
    expect(result.current.lyrics.available).toBe(false)
    expect(result.current.lyrics.recording).toBeNull()
  })

  it('a playing chapter change stops the old chapter at once and plays the new one', async () => {
    const { result, rerender } = await mount('JHN.1', { heldVerses: ['JHN.2'] })
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.changingChapter).toBe(true)
    expect(result.current.lyrics.isPlaying).toBe(false)

    rerender({ heldVerses: [] })
    await flush()
    expect(result.current.lyrics.isPlaying).toBe(true)
    expect(transport.url).toBe('https://audio.test/3/JHN.2.mp3')
  })

  it('previous chapter follows reader order across books', async () => {
    const { result } = await mount('ACT.1')
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.previousChapter())
    expect(result.current.passage).toBe('JHN.3')
    expect(result.current.lyrics.isPlaying).toBe(true)
  })

  it('keeps the controls and loading state during a slow chapter, then plays it', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    const release = audio.hold('3', 'JHN.2')
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.showsLyrics).toBe(true)
    expect(result.current.lyrics.showsDrawer).toBe(true)
    expect(result.current.lyrics.changingChapter).toBe(true)
    expect(result.current.lyrics.recording).not.toBeNull()

    release()
    await flush()
    expect(result.current.lyrics.changingChapter).toBe(false)
    expect(result.current.lyrics.isPlaying).toBe(true)
    expect(transport.url).toBe('https://audio.test/3/JHN.2.mp3')
  })

  it('backgrounding during a playing chapter change lands the new chapter paused', async () => {
    const changeHandlers: ((state: string) => void)[] = []
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, handler) => {
      // SAFETY: test stub matches AppState's change listener signature.
      changeHandlers.push(handler as (state: string) => void)
      return { remove: jest.fn() }
    })
    resetBibleAudioSessionForTests()
    setSharedBibleAudioPlayback(new BibleAudioPlayback(transport))
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    const release = audio.hold('3', 'JHN.2')
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.changingChapter).toBe(true)

    await press(() => {
      for (const handler of changeHandlers) {
        handler('background')
      }
    })
    release()
    await flush()
    jest.restoreAllMocks()

    expect(result.current.lyrics.recording?.clip.url).toBe('https://audio.test/3/JHN.2.mp3')
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(result.current.lyrics.showsLyrics).toBe(true)
  })

  it('leaves Lyrics for the Reader error when the next chapter text fails, then offers Play once it loads', async () => {
    const { result, rerender } = await mount('JHN.1', { failedVerses: ['JHN.2'] })
    await press(() => result.current.lyrics.openLyrics())
    expect(result.current.lyrics.isPlaying).toBe(true)

    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.passage).toBe('JHN.2')
    expect(result.current.lyrics.showsLyrics).toBe(false)
    expect(result.current.lyrics.changingChapter).toBe(false)
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(result.current.lyrics.audioChecking).toBe(false)
    expect(result.current.lyrics.audioConfirmed).toBe(false)

    // Retry succeeds: the chapter's audio loads, but nothing plays until the listener asks.
    rerender({})
    await flush()
    expect(result.current.lyrics.available).toBe(true)
    expect(result.current.lyrics.recording?.clip.url).toBe('https://audio.test/3/JHN.2.mp3')
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(result.current.lyrics.showsLyrics).toBe(false)
  })

  it('closes the drawer and hides Play on a book introduction, and the next chapter stays paused', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openReaderDrawer())
    expect(result.current.lyrics.isPlaying).toBe(true)

    await press(() => result.current.go('JHN.INTRO'))
    expect(result.current.passage).toBe('JHN.INTRO')
    expect(result.current.lyrics.showsDrawer).toBe(false)
    expect(result.current.lyrics.readerSession).toBe(false)
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(result.current.lyrics.available).toBe(false)
    expect(result.current.lyrics.audioChecking).toBe(false)
    expect(result.current.lyrics.audioConfirmed).toBe(false)

    await press(() => result.current.go('JHN.2'))
    expect(result.current.passage).toBe('JHN.2')
    expect(result.current.lyrics.available).toBe(true)
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(result.current.lyrics.showsDrawer).toBe(false)
  })

  it.each([
    { pending: 'text', heldVerses: ['JHN.2'] },
    { pending: 'audio', heldVerses: [] },
  ])('closes when the chapter is refused with its $pending pending, and stays paused once allowed', async ({ heldVerses }) => {
    const { result, rerender } = await mount('JHN.1', { heldVerses })
    await press(() => result.current.lyrics.openLyrics())
    const release = audio.hold('3', 'JHN.2')
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.changingChapter).toBe(true)

    rerender({ failedVerses: ['JHN.2'] })
    await flush()
    expect(result.current.lyrics.showsLyrics).toBe(false)
    expect(result.current.lyrics.changingChapter).toBe(false)
    expect(result.current.lyrics.available).toBe(false)
    expect(result.current.lyrics.audioChecking).toBe(false)
    expect(result.current.lyrics.audioConfirmed).toBe(false)

    // Allowed again: the text reloads, then the audio lands.
    rerender({ heldVerses: ['JHN.2'] })
    await flush()
    rerender({})
    release()
    await flush()
    expect(result.current.lyrics.available).toBe(true)
    expect(result.current.lyrics.recording?.clip.url).toBe('https://audio.test/3/JHN.2.mp3')
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(result.current.lyrics.showsLyrics).toBe(false)
  })

  it('a BibleCard started during a chapter load keeps playing, and the chapter lands paused', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    const release = audio.hold('3', 'JHN.2')
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.changingChapter).toBe(true)

    const card = { url: 'https://audio.test/card.mp3', startSeconds: 0, endSeconds: 10 }
    await press(() =>
      getSharedBibleAudioPlayback().toggle(card, 'card-1', 'card-1', undefined, undefined),
    )
    expect(getSharedBibleAudioPlayback().getSnapshot()).toMatchObject({
      status: 'playing',
      ownerId: 'card-1',
    })

    release()
    await flush()
    expect(result.current.lyrics.recording?.clip.url).toBe('https://audio.test/3/JHN.2.mp3')
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(getSharedBibleAudioPlayback().getSnapshot()).toMatchObject({
      status: 'playing',
      ownerId: 'card-1',
    })
    expect(transport.url).toBe('https://audio.test/card.mp3')
  })

  it('ignores a stale chapter response after rapid navigation', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    const releaseTwo = audio.hold('3', 'JHN.2')
    await press(() => result.current.lyrics.nextChapter())
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.passage).toBe('JHN.3')
    await flush()
    expect(transport.url).toBe('https://audio.test/3/JHN.3.mp3')

    releaseTwo()
    await flush()
    expect(result.current.lyrics.recording?.clip.url).toBe('https://audio.test/3/JHN.3.mp3')
    expect(transport.url).toBe('https://audio.test/3/JHN.3.mp3')
  })

  it.each([
    { state: 'playing', playing: true },
    { state: 'paused', playing: false },
  ])('keeps a $state session when the refreshed text of a retained chapter arrives', async ({ playing }) => {
    const { result, rerender } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    if (!playing) {
      await press(() => result.current.lyrics.togglePlay())
    }
    await press(() => result.current.lyrics.setSleep(5))

    // John 2 stays pending, so the Reader still holds John 1 and reports it at once on the way back.
    rerender({ heldVerses: ['JHN.2'] })
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.changingChapter).toBe(true)
    await press(() => result.current.lyrics.previousChapter())
    expect(result.current.passage).toBe('JHN.1')
    expect(result.current.lyrics.isPlaying).toBe(playing)
    if (playing) {
      await progress(6)
    }
    const position = result.current.lyrics.position

    // The refreshed copy: the same verses in a new array.
    rerender({ heldVerses: ['JHN.2'], verses: [1, 2, 3, 4, 5] })
    await flush()

    expect(result.current.lyrics.showsLyrics).toBe(true)
    expect(result.current.lyrics.sleepMinutes).toBe(5)
    expect(result.current.lyrics.isPlaying).toBe(playing)
    expect(result.current.lyrics.position).toBe(position)
  })

  it('reloads the audio when the refreshed text has different verses', async () => {
    const { result, rerender } = await mount()
    const narrated = () => result.current.lyrics.recording?.verses.flatMap((verse) => verse.verses)
    expect(narrated()).toEqual([1, 2, 3, 4, 5])

    rerender({ verses: [1, 2, 3] })
    await flush()

    expect(narrated()).toEqual([1, 2, 3])
  })

  it('continues into the next book when a chapter finishes', async () => {
    const { result } = await mount('JHN.3')
    await press(() => result.current.lyrics.openLyrics())
    await act(async () => {
      transport.end()
    })
    await flush()
    expect(result.current.passage).toBe('ACT.1')
    expect(result.current.lyrics.showsLyrics).toBe(true)
    expect(result.current.lyrics.isPlaying).toBe(true)
    expect(transport.url).toBe('https://audio.test/3/ACT.1.mp3')
    expect(transport.startSeconds).toBe(0)
  })

  it('stops at the end of the Bible', async () => {
    const { result } = await mount('REV.22')
    await press(() => result.current.lyrics.openLyrics())
    expect(result.current.lyrics.canNextChapter).toBe(false)
    await act(async () => {
      transport.end()
    })
    await flush()
    expect(result.current.passage).toBe('REV.22')
    expect(result.current.lyrics.isPlaying).toBe(false)
  })

  describe('when the chapter finishes before the book list loads', () => {
    async function finishWhilePending() {
      const hook = await mount('JHN.1', { booksPending: true })
      await press(() => hook.result.current.lyrics.openLyrics())
      await act(async () => {
        transport.end()
      })
      await flush()
      expect(hook.result.current.passage).toBe('JHN.1')
      expect(hook.result.current.lyrics.isPlaying).toBe(false)
      return hook
    }

    it('continues once the list names the next chapter', async () => {
      const { result, rerender } = await finishWhilePending()
      rerender({ booksPending: false })
      await flush()
      expect(result.current.passage).toBe('JHN.2')
      expect(result.current.lyrics.isPlaying).toBe(true)
      expect(transport.url).toBe('https://audio.test/3/JHN.2.mp3')
    })

    it('stays put when the list settles without a next chapter', async () => {
      const { result, rerender } = await finishWhilePending()
      rerender({ booksFailed: true })
      await flush()
      rerender({})
      await flush()
      expect(result.current.passage).toBe('JHN.1')
      expect(result.current.lyrics.isPlaying).toBe(false)
    })

    it.each<[string, (reader: ReturnType<typeof useHarness>) => void, string]>([
      ['closes the audio', ({ lyrics }) => lyrics.dismiss(), 'JHN.1'],
      ['seeks', ({ lyrics }) => lyrics.seek(6), 'JHN.1'],
      ['replays the chapter', ({ lyrics }) => lyrics.togglePlay(), 'JHN.1'],
      ['opens another chapter', ({ go }) => go('ACT.1'), 'ACT.1'],
    ])('does not continue after the listener %s', async (_name, action, passage) => {
      const { result, rerender } = await finishWhilePending()
      await press(() => action(result.current))
      rerender({ booksPending: false })
      await flush()
      expect(result.current.passage).toBe(passage)
    })

    it('does not continue after the app goes to the background', async () => {
      const listeners: ((state: AppStateStatus) => void)[] = []
      jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
        listeners.push(listener)
        return { remove: () => {} }
      })
      const { result, rerender } = await finishWhilePending()
      await press(() => listeners.forEach((listener) => listener('background')))
      rerender({ booksPending: false })
      await flush()
      expect(result.current.passage).toBe('JHN.1')
    })
  })

  it('closes Lyrics when the catalog fails during a chapter step', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    clearBibleAudioCatalogCache()
    audio.catalogFails = true
    await press(() => result.current.lyrics.nextChapter())

    expect(result.current.passage).toBe('JHN.2')
    expect(result.current.lyrics.changingChapter).toBe(false)
    expect(result.current.lyrics.showsLyrics).toBe(false)
    expect(result.current.lyrics.available).toBe(false)
  })

  it('Play after the last chapter finishes restarts it, not the last seek', async () => {
    const { result } = await mount('REV.22')
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.togglePlay())
    await press(() => result.current.lyrics.seek(6))
    await press(() => result.current.lyrics.togglePlay())
    await act(async () => {
      transport.end()
    })
    await flush()
    expect(result.current.lyrics.isPlaying).toBe(false)

    await press(() => result.current.lyrics.togglePlay())
    expect(result.current.lyrics.isPlaying).toBe(true)
    expect(transport.url).toBe('https://audio.test/3/REV.22.mp3')
    expect(transport.startSeconds).toBe(0)
  })

  it('stops at the first adjacent chapter without eligible audio', async () => {
    const { result } = await mount('ACT.1')
    await press(() => result.current.lyrics.openLyrics())
    await act(async () => {
      transport.end()
    })
    await flush()
    expect(result.current.passage).toBe('ACT.2')
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(result.current.lyrics.available).toBe(false)
    expect(result.current.lyrics.showsLyrics).toBe(false)
    // No further hop past the gap.
    expect(audio.chapterCalls.some((call) => call.endsWith('REV.22'))).toBe(false)
  })
})

describe('useReaderLyrics — narrators', () => {
  it('passes the reference and the catalog in server order; keeps the host subset and order', async () => {
    const seen: { reference: string; ids: string[] }[] = []
    const selection: AudioBibleSelection = (passage, catalog) => {
      seen.push({ reference: passage.reference, ids: catalog.map((entry) => entry.id) })
      return [...catalog].reverse().filter((entry) => entry.id !== 'untimed')
    }
    const { result } = await mount('JHN.1', { selection })
    expect(seen[0]).toEqual({ reference: 'JHN.1', ids: ['3', '3112', 'untimed'] })
    expect(result.current.lyrics.recordings.map((entry) => entry.id)).toEqual(['3112', '3'])
    expect(result.current.lyrics.recording?.id).toBe('3112')
  })

  it('makes audio unavailable for an empty selection', async () => {
    const { result } = await mount('JHN.1', { selection: () => [] })
    expect(result.current.lyrics.available).toBe(false)
    expect(result.current.lyrics.recording).toBeNull()
  })

  describe('when the host changes the selection mid-chapter', () => {
    const without =
      (id: string): AudioBibleSelection =>
      (_passage, catalog) =>
        catalog.filter((entry) => entry.id !== id)

    it('an empty selection stops playback, closes Lyrics, and hides Play until it allows audio again', async () => {
      const { result, rerender } = await mount('JHN.1')
      await press(() => result.current.lyrics.openLyrics())
      expect(result.current.lyrics.isPlaying).toBe(true)

      rerender({ selection: () => [] })
      await flush()
      expect(result.current.lyrics.isPlaying).toBe(false)
      expect(result.current.lyrics.showsLyrics).toBe(false)
      expect(result.current.lyrics.available).toBe(false)

      rerender({})
      await flush()
      expect(result.current.lyrics.available).toBe(true)
      expect(result.current.lyrics.isPlaying).toBe(false)
    })

    it('dropping the playing narrator stops it and shows the next one paused at the same verse', async () => {
      const { result, rerender } = await mount('JHN.2')
      await press(() => result.current.lyrics.openLyrics())
      await press(() => result.current.lyrics.nextVerse())
      expect(result.current.lyrics.recording?.id).toBe('3')

      rerender({ selection: without('3') })
      await flush()
      expect(result.current.lyrics.recording?.id).toBe('3112')
      expect(result.current.lyrics.recordings.map((entry) => entry.id)).not.toContain('3')
      expect(result.current.lyrics.isPlaying).toBe(false)
      expect(result.current.lyrics.showsLyrics).toBe(true)
      expect(result.current.lyrics.verse?.verses).toEqual([2])
      expect(result.current.lyrics.position).toBe(6)
    })

    it('keeps playing when the playing narrator is still selected', async () => {
      const { result, rerender } = await mount('JHN.1')
      await press(() => result.current.lyrics.openLyrics())
      const loads = transport.loadCalls

      rerender({ selection: without('3112') })
      await flush()
      expect(result.current.lyrics.recordings.map((entry) => entry.id)).not.toContain('3112')
      expect(result.current.lyrics.recording?.id).toBe('3')
      expect(result.current.lyrics.isPlaying).toBe(true)
      expect(transport.loadCalls).toBe(loads)
    })

    it('a narrator still loading cannot restore recordings the new selection removed', async () => {
      const release = audio.hold('3112', 'JHN.1')
      const { result, rerender } = await mount('JHN.1')
      expect(result.current.lyrics.available).toBe(true)

      rerender({ selection: () => [] })
      await flush()
      expect(result.current.lyrics.available).toBe(false)
      expect(result.current.lyrics.narratorsPending).toBe(false)

      release()
      await flush()
      expect(result.current.lyrics.available).toBe(false)
      expect(result.current.lyrics.recordings).toEqual([])
    })

    it('a new inline callback with the same result reloads nothing', async () => {
      const { result, rerender } = await mount('JHN.1')
      await press(() => result.current.lyrics.openLyrics())
      const chapterCalls = audio.chapterCalls.length
      const loads = transport.loadCalls

      rerender({ selection: (_passage, catalog) => [...catalog] })
      await flush()
      rerender({ selection: (_passage, catalog) => [...catalog] })
      await flush()
      expect(audio.chapterCalls.length).toBe(chapterCalls)
      expect(transport.loadCalls).toBe(loads)
      expect(result.current.lyrics.isPlaying).toBe(true)
    })
  })

  it('drops a selected narrator without eligible audio for the chapter', async () => {
    const { result } = await mount('JHN.3')
    expect(result.current.lyrics.recordings.map((entry) => entry.id)).toEqual(['3'])
  })

  it('keeps the chosen narrator while eligible and falls back when it is not', async () => {
    const { result } = await mount('JHN.1')
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.selectNarrator('3112'))
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.recording?.id).toBe('3112')
    await press(() => result.current.lyrics.nextChapter())
    // 3112 has no John 3 — fall back to the first eligible option.
    expect(result.current.lyrics.recording?.id).toBe('3')
    expect(result.current.lyrics.isPlaying).toBe(true)
  })

  it('does not carry a narrator id into another version catalog', async () => {
    const { result, rerender } = await mount('JHN.1')
    await press(() => result.current.lyrics.selectNarrator('3112'))
    expect(result.current.lyrics.recording?.id).toBe('3112')
    expect(savedStableId()).toBe('stable-3112')
    rerender({ versionId: 222 })
    await flush()
    expect(result.current.lyrics.recording?.id).toBe('3')
    expect(savedStableId()).toBe('stable-3112')
    rerender({ versionId: 111 })
    await flush()
    expect(result.current.lyrics.recording?.id).toBe('3112')
  })

  it.each([true, false])(
    'switching narrator keeps the displayed verse and play intent (playing: %s)',
    async (playing) => {
      const { result } = await mount('JHN.2')
      await press(() => result.current.lyrics.openLyrics())
      await press(() => result.current.lyrics.nextVerse())
      if (!playing) {
        await press(() => result.current.lyrics.togglePlay())
      }
      await press(() => result.current.lyrics.selectNarrator('3112'))
      expect(result.current.lyrics.recording?.id).toBe('3112')
      expect(result.current.lyrics.verse?.verses).toEqual([2])
      expect(result.current.lyrics.position).toBe(6)
      expect(result.current.lyrics.isPlaying).toBe(playing)
    },
  )

  it('during the preamble, a narrator switch seeks to the new verse 1 cue', async () => {
    const { result } = await mount('JHN.2')
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.selectNarrator('3112'))
    expect(result.current.lyrics.position).toBe(2.3)
    expect(result.current.lyrics.verse?.verses).toEqual([1])
  })

  it('falls back to the clip start when the new narrator has no matching cue', async () => {
    const { result } = await mount('JHN.1')
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.nextVerse())
    await press(() => result.current.lyrics.selectNarrator('untimed'))
    expect(result.current.lyrics.recording?.id).toBe('untimed')
    expect(result.current.lyrics.position).toBe(0)
    expect(result.current.lyrics.isPlaying).toBe(true)
  })

  it('enables playback once the preferred narrator is ready, before the others load', async () => {
    const release = audio.hold('3112', 'JHN.1')
    const { result } = await mount('JHN.1')
    expect(result.current.lyrics.available).toBe(true)
    expect(result.current.lyrics.recordings.map((entry) => entry.id)).toEqual(['3'])
    expect(result.current.lyrics.narratorsPending).toBe(true)
    await press(() => result.current.lyrics.openLyrics())
    expect(result.current.lyrics.isPlaying).toBe(true)

    release()
    await flush()
    expect(result.current.lyrics.recordings.map((entry) => entry.id)).toEqual([
      '3',
      '3112',
      'untimed',
    ])
    expect(result.current.lyrics.narratorsPending).toBe(false)
    expect(result.current.lyrics.recording?.id).toBe('3')
  })

  it('does not save a preference on initial load or automatic selection', async () => {
    const { result } = await mount('JHN.1')
    expect(result.current.lyrics.recording?.id).toBe('3')
    expect(savedStableId()).toBeUndefined()
    await press(() => result.current.lyrics.openLyrics())
    expect(savedStableId()).toBeUndefined()
  })

  it('saves only the chosen recording stable_id and restores it after relaunch', async () => {
    const first = await mount('JHN.1')
    await press(() => first.result.current.lyrics.selectNarrator('missing'))
    expect(savedStableId()).toBeUndefined()
    await press(() => first.result.current.lyrics.selectNarrator('3112'))
    expect(savedStableId()).toBe('stable-3112')
    expect(savedStableId()).not.toBe('3112')
    first.unmount()

    const restored = await mount('JHN.1')
    expect(restored.result.current.lyrics.recording?.id).toBe('3112')
    expect(restored.result.current.lyrics.recordings.map((entry) => entry.id)).toEqual([
      '3',
      '3112',
      'untimed',
    ])
    expect(savedStableId()).toBe('stable-3112')
  })

  it('restores a saved narrator after its catalog route id changes', async () => {
    const first = await mount('JHN.1')
    await press(() => first.result.current.lyrics.selectNarrator('3112'))
    first.unmount()

    audio.routeIds.set('3112', 'fresh-route')
    clearBibleAudioCatalogCache()
    const restored = await mount('JHN.1')
    expect(restored.result.current.lyrics.recording?.id).toBe('fresh-route')
    expect(restored.result.current.lyrics.recording?.clip.url).toBe(
      'https://audio.test/fresh-route/JHN.1.mp3',
    )
    expect(savedStableId()).toBe('stable-3112')
  })

  it('falls back when the host filters out the saved narrator and keeps the choice', async () => {
    const first = await mount('JHN.1')
    await press(() => first.result.current.lyrics.selectNarrator('3112'))
    first.unmount()

    const filtered = await mount('JHN.1', {
      selection: (_passage, catalog) => catalog.filter((entry) => entry.stable_id !== 'stable-3112'),
    })
    expect(filtered.result.current.lyrics.recording?.id).toBe('3')
    expect(filtered.result.current.lyrics.recordings.map((entry) => entry.id)).not.toContain('3112')
    expect(savedStableId()).toBe('stable-3112')
    filtered.unmount()

    const restored = await mount('JHN.1')
    expect(restored.result.current.lyrics.recording?.id).toBe('3112')
  })

  it('falls back without overwriting the saved narrator and uses it again when eligible', async () => {
    const { result } = await mount('JHN.1')
    await press(() => result.current.lyrics.selectNarrator('3112'))
    expect(savedStableId()).toBe('stable-3112')
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.recording?.id).toBe('3112')
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.recording?.id).toBe('3')
    expect(savedStableId()).toBe('stable-3112')
    await press(() => result.current.lyrics.previousChapter())
    expect(result.current.lyrics.recording?.id).toBe('3112')
    expect(savedStableId()).toBe('stable-3112')
  })

  it('does not save a route id when the chosen recording has no stable_id', async () => {
    audio.stableIds.set('3112', '')
    const { result } = await mount('JHN.1')
    await press(() => result.current.lyrics.selectNarrator('3112'))
    expect(result.current.lyrics.recording?.id).toBe('3112')
    expect(savedStableId()).toBeUndefined()
  })

  it('keeps a later session-only pick ahead of an older saved narrator', async () => {
    audio.stableIds.set('3112', '')
    const { result } = await mount('JHN.1')
    await press(() => result.current.lyrics.selectNarrator('untimed'))
    expect(savedStableId()).toBe('stable-untimed')
    await press(() => result.current.lyrics.selectNarrator('3112'))
    expect(result.current.lyrics.recording?.id).toBe('3112')
    expect(savedStableId()).toBe('stable-untimed')
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.recording?.id).toBe('3112')
    expect(savedStableId()).toBe('stable-untimed')
  })

  it('restores a saved narrator on a live host refresh after the catalog route changes', async () => {
    const withoutSaved: AudioBibleSelection = (_passage, catalog) =>
      catalog.filter((entry) => entry.stable_id !== 'stable-3112')
    const { result, rerender } = await mount('JHN.1')
    await press(() => result.current.lyrics.selectNarrator('3112'))
    expect(savedStableId()).toBe('stable-3112')

    rerender({ selection: withoutSaved })
    await flush()
    expect(result.current.lyrics.recording?.id).toBe('3')
    expect(savedStableId()).toBe('stable-3112')

    const source = {
      appKey: 'test-key',
      apiHost: 'api.youversion.com',
      installationId: mmkvStorage.getString('yvp.installationId') ?? '',
    }
    for (let bibleId = 200; bibleId < 200 + MAX_CACHED_AUDIO_PAGES; bibleId += 1) {
      await loadCachedAudioBiblePage(source, audio.api.list, bibleId, 99, undefined)
    }
    audio.routeIds.set('3112', 'fresh-route')

    rerender({})
    await flush()
    expect(result.current.lyrics.recordings.map((entry) => entry.id)).toContain('fresh-route')
    expect(result.current.lyrics.recording?.id).toBe('fresh-route')
    expect(savedStableId()).toBe('stable-3112')

    await press(() => result.current.lyrics.selectNarrator('untimed'))
    expect(savedStableId()).toBe('stable-untimed')
    await press(() => result.current.lyrics.selectNarrator('fresh-route'))
    expect(result.current.lyrics.recording?.id).toBe('fresh-route')
    expect(result.current.lyrics.recording?.clip.url).toBe(
      'https://audio.test/fresh-route/JHN.1.mp3',
    )
    expect(savedStableId()).toBe('stable-3112')
  })

  it('pauses the fallback when the host allows the saved narrator again', async () => {
    const withoutSaved: AudioBibleSelection = (_passage, catalog) =>
      catalog.filter((entry) => entry.stable_id !== 'stable-3112')
    const { result, rerender } = await mount('JHN.1')
    await press(() => result.current.lyrics.selectNarrator('3112'))
    await press(() => result.current.lyrics.openLyrics())
    expect(result.current.lyrics.isPlaying).toBe(true)

    rerender({ selection: withoutSaved })
    await flush()
    expect(result.current.lyrics.recording?.id).toBe('3')
    expect(result.current.lyrics.isPlaying).toBe(false)

    await press(() => result.current.lyrics.togglePlay())
    expect(result.current.lyrics.isPlaying).toBe(true)

    rerender({})
    await flush()
    expect(result.current.lyrics.recording?.id).toBe('3112')
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(savedStableId()).toBe('stable-3112')
  })

  it('keeps an explicit pick of the current fallback after the saved narrator returns', async () => {
    const withoutSaved: AudioBibleSelection = (_passage, catalog) =>
      catalog.filter((entry) => entry.stable_id !== 'stable-3112')
    const { result, rerender } = await mount('JHN.1')
    await press(() => result.current.lyrics.selectNarrator('3112'))
    expect(savedStableId()).toBe('stable-3112')

    rerender({ selection: withoutSaved })
    await flush()
    expect(result.current.lyrics.recording?.id).toBe('3')

    await press(() => result.current.lyrics.selectNarrator('3'))
    expect(savedStableId()).toBe('stable-3')

    rerender({})
    await flush()
    expect(result.current.lyrics.recording?.id).toBe('3')
    expect(savedStableId()).toBe('stable-3')
  })

  it('keeps the playing narrator when the host filter changes while a catalog refresh is loading', async () => {
    mmkvStorage.set(READER_AUDIO_BIBLE_STABLE_ID_PERSIST_KEY, 'stable-untimed')
    audio.catalog = ['3', '3112']
    const reverse: AudioBibleSelection = (_passage, catalog) => [...catalog].reverse()
    const { result, rerender } = await mount('JHN.1', { selection: reverse })
    await press(() => result.current.lyrics.openLyrics())
    expect(result.current.lyrics.recording?.id).toBe('3112')
    expect(result.current.lyrics.isPlaying).toBe(true)

    const source = {
      appKey: 'test-key',
      apiHost: 'api.youversion.com',
      installationId: mmkvStorage.getString('yvp.installationId') ?? '',
    }
    for (let bibleId = 200; bibleId < 200 + MAX_CACHED_AUDIO_PAGES; bibleId += 1) {
      await loadCachedAudioBiblePage(source, audio.api.list, bibleId, 99, undefined)
    }
    audio.catalog = ['3', '3112', 'untimed']
    const release = audio.hold('untimed', 'JHN.1')

    rerender({ selection: (_passage, catalog) => [...catalog] })
    await flush()
    rerender({
      selection: (_passage, catalog) => catalog.filter((entry) => entry.id !== 'untimed'),
    })
    await flush()
    release()
    await flush()
    expect(result.current.lyrics.recordings.map((entry) => entry.id)).toEqual(['3', '3112'])
    expect(result.current.lyrics.recording?.id).toBe('3112')
    expect(result.current.lyrics.isPlaying).toBe(true)
  })

  it('keeps the playing narrator when one host filter excludes a narrator while a catalog refresh is loading', async () => {
    mmkvStorage.set(READER_AUDIO_BIBLE_STABLE_ID_PERSIST_KEY, 'stable-untimed')
    audio.catalog = ['3', '3112']
    const reverse: AudioBibleSelection = (_passage, catalog) => [...catalog].reverse()
    const { result, rerender } = await mount('JHN.1', { selection: reverse })
    await press(() => result.current.lyrics.openLyrics())
    expect(result.current.lyrics.recording?.id).toBe('3112')
    expect(result.current.lyrics.isPlaying).toBe(true)

    const source = {
      appKey: 'test-key',
      apiHost: 'api.youversion.com',
      installationId: mmkvStorage.getString('yvp.installationId') ?? '',
    }
    for (let bibleId = 200; bibleId < 200 + MAX_CACHED_AUDIO_PAGES; bibleId += 1) {
      await loadCachedAudioBiblePage(source, audio.api.list, bibleId, 99, undefined)
    }
    audio.catalog = ['3', '3112', 'untimed']
    const release = audio.hold('untimed', 'JHN.1')

    const excluded = new Set<string>()
    const selection: AudioBibleSelection = (_passage, catalog) =>
      catalog.filter((entry) => !excluded.has(entry.id))
    rerender({ selection })
    await flush()
    excluded.add('untimed')
    rerender({ selection })
    await flush()
    release()
    await flush()
    expect(result.current.lyrics.recordings.map((entry) => entry.id)).toEqual(['3', '3112'])
    expect(result.current.lyrics.recording?.id).toBe('3112')
    expect(result.current.lyrics.isPlaying).toBe(true)
  })

  it('uses the saved narrator while the host excludes a session-only pick', async () => {
    audio.stableIds.set('3112', '')
    const withoutPick: AudioBibleSelection = (_passage, catalog) =>
      catalog.filter((entry) => entry.id !== '3112')
    const { result, rerender } = await mount('JHN.1')
    await press(() => result.current.lyrics.selectNarrator('untimed'))
    await press(() => result.current.lyrics.selectNarrator('3112'))

    rerender({ selection: withoutPick })
    await flush()
    expect(result.current.lyrics.recording?.id).toBe('untimed')
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.recording?.id).toBe('untimed')

    rerender({})
    await flush()
    expect(result.current.lyrics.recording?.id).toBe('3112')
    expect(savedStableId()).toBe('stable-untimed')
  })
})

describe('useReaderLyrics — sleep timer', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] })
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  async function advance(ms: number): Promise<void> {
    await act(async () => {
      jest.advanceTimersByTime(ms)
    })
    await flush()
  }

  it('counts down through pause, collapse, and chapter changes, then pauses and clears', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.setSleep(5))
    expect(result.current.lyrics.sleepMinutes).toBe(5)

    await advance(60_000)
    await press(() => result.current.lyrics.togglePlay())
    await press(() => result.current.lyrics.toggleDrawer())
    await press(() => result.current.lyrics.toggleDrawer())
    await press(() => result.current.lyrics.togglePlay())
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.sleepMinutes).toBe(5)
    expect(result.current.lyrics.isPlaying).toBe(true)

    await advance(4 * 60_000)
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(result.current.lyrics.sleepMinutes).toBeNull()
    expect(result.current.lyrics.showsLyrics).toBe(true)
  })

  it('turning it off cancels the countdown', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.setSleep(5))
    await press(() => result.current.lyrics.setSleep(null))
    await advance(10 * 60_000)
    expect(result.current.lyrics.isPlaying).toBe(true)
  })

  it('a replaced timer never fires', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.setSleep(5))
    await press(() => result.current.lyrics.setSleep(10))
    await advance(6 * 60_000)
    expect(result.current.lyrics.isPlaying).toBe(true)
    expect(result.current.lyrics.sleepMinutes).toBe(10)
    await advance(4 * 60_000)
    expect(result.current.lyrics.isPlaying).toBe(false)
  })

  it('leaving the session cancels the countdown', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.setSleep(5))
    await press(() => result.current.lyrics.dismiss())
    expect(result.current.lyrics.sleepMinutes).toBeNull()
    await press(() => result.current.lyrics.openLyrics())
    await advance(6 * 60_000)
    expect(result.current.lyrics.isPlaying).toBe(true)
  })

  it('Back during a chapter load still offers Play once the load lands', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    const release = audio.hold('3', 'JHN.2')
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.changingChapter).toBe(true)

    await press(() => result.current.lyrics.dismiss())
    release()
    await flush()
    expect(result.current.lyrics.available).toBe(true)
    expect(result.current.lyrics.recording?.clip.url).toBe('https://audio.test/3/JHN.2.mp3')
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(result.current.lyrics.showsLyrics).toBe(false)
  })

  it('a chapter load in flight cannot restart playback after expiry', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.setSleep(5))
    const release = audio.hold('3', 'JHN.2')
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.changingChapter).toBe(true)

    await advance(5 * 60_000)
    expect(result.current.lyrics.sleepMinutes).toBeNull()
    release()
    await flush()
    expect(result.current.lyrics.changingChapter).toBe(false)
    expect(result.current.lyrics.recording?.clip.url).toBe('https://audio.test/3/JHN.2.mp3')
    expect(result.current.lyrics.isPlaying).toBe(false)
    expect(result.current.lyrics.showsLyrics).toBe(true)
  })

  it('after expiry, resuming and changing chapter plays the new chapter', async () => {
    const { result } = await mount()
    await press(() => result.current.lyrics.openLyrics())
    await press(() => result.current.lyrics.setSleep(5))
    await advance(5 * 60_000)
    expect(result.current.lyrics.isPlaying).toBe(false)
    await press(() => result.current.lyrics.togglePlay())
    expect(result.current.lyrics.isPlaying).toBe(true)
    await press(() => result.current.lyrics.nextChapter())
    expect(result.current.lyrics.isPlaying).toBe(true)
  })
})
