import type {
  AudioBible,
  AudioBibleChapter,
  AudioBiblesApiResult,
} from '@youversion/platform-react-native-expo-core'

import { resolvePlayableClip, type AudioBiblesClipApi } from '../../bible-audio-source'
import type { AudioBiblePassage } from '../../bible-audio-types'

describe('resolvePlayableClip', () => {
  it('skips missing and inexact chapters across catalog pages', async () => {
    const api = fakeApi()
    const clip = await resolvePlayableClip(api, versePassage(111))
    expect(clip?.url).toBe('https://example.test/exact.mp3')
    expect(clip?.startSeconds).toBe(0)
    expect(clip?.endSeconds).toBe(3.25)
  })

  it('returns a playable clip before requesting later catalog pages', async () => {
    const api = fakeApi()
    const clip = await resolvePlayableClip(api, versePassage(222))
    expect(clip?.url).toBe('https://example.test/exact.mp3')
    expect(api.listCalls).toEqual([{ bible_id: 222, page_size: 99, page_token: undefined }])
  })

  it('lets selection prefer a recording from a later page', async () => {
    const api = fakeApi()
    const passage = versePassage(333)
    const catalogs: string[][] = []
    const clip = await resolvePlayableClip(api, passage, (selectedPassage, recordings) => {
      expect(selectedPassage).toEqual(passage)
      catalogs.push(recordings.map((recording) => recording.id))
      return recordings.filter((recording) => recording.id === 'preferred')
    })
    expect(catalogs).toEqual([
      ['first', 'untimed'],
      ['first', 'untimed', 'preferred'],
    ])
    expect(api.listCalls).toHaveLength(2)
    expect(clip?.url).toBe('https://example.test/preferred.mp3')
  })

  it('stops catalog pagination once selection yields a playable clip', async () => {
    const api = fakeApi()
    const clip = await resolvePlayableClip(api, versePassage(222), (_passage, recordings) =>
      recordings.filter((recording) => recording.id === 'exact'),
    )
    expect(clip?.url).toBe('https://example.test/exact.mp3')
    expect(api.listCalls).toHaveLength(1)
  })

  it.each([true, false])(
    'hides Play when selection excludes the default recording (keep untimed: %s)',
    async (keepsUntimedRecording) => {
      const api = fakeApi()
      const clip = await resolvePlayableClip(api, versePassage(333), (_passage, recordings) =>
        recordings.filter((recording) => keepsUntimedRecording && !recording.has_timings),
      )
      expect(clip).toBeNull()
    },
  )

  it.each(['combined', 'unavailable'])(
    'falls back within returned recordings when %s is first',
    async (firstRecordingId) => {
      const api = fakeApi()
      const clip = await resolvePlayableClip(api, versePassage(111), (_passage, recordings) =>
        recordings.filter(
          (recording) => recording.id === firstRecordingId || recording.id === 'exact',
        ),
      )
      expect(clip?.url).toBe('https://example.test/exact.mp3')
    },
  )

  it('cannot use a recording from another listing', async () => {
    const api = fakeApi()
    const otherPage = await api.list({ bible_id: 222, page_size: 99 })
    const otherRecordings = otherPage.ok ? otherPage.value.data : []
    const clip = await resolvePlayableClip(
      api,
      versePassage(333),
      () => otherRecordings,
    )
    expect(clip).toBeNull()
  })
})

function versePassage(versionId: number): AudioBiblePassage {
  return {
    reference: 'GEN.1.1',
    versionId,
    bookId: 'GEN',
    chapter: 1,
    verseStart: 1,
    verseEnd: 1,
  }
}

function fakeApi(): AudioBiblesClipApi & { listCalls: unknown[] } {
  const listCalls: unknown[] = []
  const api: AudioBiblesClipApi & { listCalls: unknown[] } = {
    listCalls,
    async list(options) {
      listCalls.push(options)
      const bibleId = options?.bible_id
      const pageToken = options?.page_token
      if (bibleId === 222) {
        if (pageToken != null) {
          return fail('transient', 500)
        }
        return page(['exact'], null, 222)
      }
      if (bibleId === 111) {
        if (pageToken === 'page+2/=') {
          return page(['exact'], null)
        }
        if (pageToken == null) {
          return page(['missing', 'combined', 'invalid', 'untimed', 'unavailable'], 'page+2/=')
        }
      }
      if (bibleId === 333) {
        if (pageToken === 'selection-next') {
          return page(['preferred'], null, 333)
        }
        return page(['first', 'untimed', 'different-version'], 'selection-next', 333)
      }
      return fail('invalid-parameter', 400)
    },
    async getChapter(audioBibleId, bookId, chapterId) {
      if (bookId !== 'GEN' || chapterId !== '1') {
        return fail('invalid-parameter', 400)
      }
      switch (audioBibleId) {
        case 'missing':
          return { ok: true, value: null }
        case 'unavailable':
          return fail('transient', 500)
        case 'combined':
          return chapter('https://example.test/combined.mp3', 'GEN.1.1-2', 5000)
        case 'invalid':
          return chapter('file:///invalid.mp3', 'GEN.1.1', 3250)
        case 'untimed':
          return {
            ok: true,
            value: {
              id: '1',
              passage_id: 'GEN.1',
              duration_ms: 6000,
              playback_sources: [{ url: 'https://example.test/untimed.mp3', format: 'mp3' }],
              timings: null,
            },
          }
        case 'exact':
          return chapter('https://example.test/exact.mp3', 'GEN.1.1', 3250)
        case 'first':
          return chapter('https://example.test/first.mp3', 'GEN.1.1', 3000)
        case 'preferred':
          return chapter('https://example.test/preferred.mp3', 'GEN.1.1', 4100)
        default:
          return fail('invalid-parameter', 400)
      }
    },
  }
  return api
}

function page(
  ids: readonly string[],
  nextPage: string | null,
  bibleId = 111,
): AudioBiblesApiResult<{
  data: AudioBible[]
  next_page_token: string | null
  total_size: number
}> {
  return {
    ok: true,
    value: {
      data: ids.map((id) => recording(id, bibleId)),
      next_page_token: nextPage,
      total_size: 5,
    },
  }
}

function recording(id: string, bibleId: number): AudioBible {
  return {
    id,
    title: 'Narrator',
    dramatized: false,
    has_timings: id !== 'untimed',
    copyright: 'Audio copyright',
    organization_id: null,
    bible_ids: [id === 'different-version' ? 444 : bibleId],
    language_tag: 'en',
  }
}

function chapter(
  url: string,
  cue: string,
  end: number,
): AudioBiblesApiResult<AudioBibleChapter | null> {
  return {
    ok: true,
    value: {
      id: '1',
      passage_id: 'GEN.1',
      duration_ms: 6000,
      playback_sources: [{ format: 'mp3', url }],
      timings: [{ passage_id: cue, start_ms: 200, end_ms: end }],
    },
  }
}

function fail(
  kind: 'transient' | 'invalid-parameter',
  status: number,
): AudioBiblesApiResult<never> {
  return { ok: false, error: { kind, status, message: kind } }
}
