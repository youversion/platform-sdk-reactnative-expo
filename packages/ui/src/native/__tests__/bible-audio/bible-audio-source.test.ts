import type {
  AudioBible,
  AudioBibleChapter,
  AudioBiblesApiResult,
} from '@youversion/platform-react-native-expo-core'

import {
  clearBibleAudioCatalogCache,
  loadCachedAudioBiblePage,
  loadCachedAudioChapter,
  MAX_CACHED_AUDIO_CHAPTERS,
  MAX_CACHED_AUDIO_PAGES,
  type AudioCatalogSource,
} from '../../bible-audio-catalog-cache'
import {
  loadVersionCatalog,
  mediaFromAudioChapter,
  preferredRecordingIdFromCatalog,
  recordingKeyFromCatalog,
  resolvePlayableClip,
  resolvePlayableClipFromCatalog,
  type AudioBiblesClipApi,
} from '../../bible-audio-source'
import type { AudioBiblePassage } from '../../bible-audio-types'

const testSource: AudioCatalogSource = {
  appKey: 'test-key',
  apiHost: 'api.test',
  installationId: 'install',
}

beforeEach(() => {
  clearBibleAudioCatalogCache()
})

describe('resolvePlayableClip', () => {
  it('skips missing and inexact chapters across catalog pages', async () => {
    const api = fakeApi()
    const clip = await resolvePlayableClip(api, testSource, versePassage(111))
    expect(clip?.url).toBe('https://example.test/exact.mp3')
    expect(clip?.startSeconds).toBe(0)
    expect(clip?.endSeconds).toBe(3.25)
  })

  it('returns a playable clip before requesting later catalog pages', async () => {
    const api = fakeApi()
    const clip = await resolvePlayableClip(api, testSource, versePassage(222))
    expect(clip?.url).toBe('https://example.test/exact.mp3')
    expect(api.listCalls).toEqual([{ bible_id: 222, page_size: 99, page_token: undefined }])
  })

  it('lets selection prefer a recording from a later page', async () => {
    const api = fakeApi()
    const passage = versePassage(333)
    const catalogs: string[][] = []
    const clip = await resolvePlayableClip(api, testSource, passage, (selectedPassage, recordings) => {
      expect(selectedPassage).toEqual(passage)
      catalogs.push(recordings.map((recording) => recording.id))
      return recordings.filter((recording) => recording.id === 'preferred')
    })
    expect(catalogs).toEqual([['first', 'untimed', 'preferred']])
    expect(api.listCalls).toHaveLength(2)
    expect(clip?.url).toBe('https://example.test/preferred.mp3')
  })

  it('loads later pages before choosing a narrator that was already on page one', async () => {
    const api = fakeApi()
    const catalogs: string[][] = []
    const clip = await resolvePlayableClip(api, testSource, versePassage(333), (_passage, recordings) => {
      catalogs.push(recordings.map((recording) => recording.id))
      return recordings.filter((recording) => recording.id === 'first')
    })
    expect(catalogs).toEqual([['first', 'untimed', 'preferred']])
    expect(api.listCalls).toHaveLength(2)
    expect(clip?.url).toBe('https://example.test/first.mp3')
  })

  it('does not choose a narrator when a later catalog page fails', async () => {
    const api = fakeApi()
    const originalList = api.list.bind(api)
    api.list = async (options) => {
      if (options?.page_token === 'page+2/=') {
        return fail('transient', 500)
      }
      return originalList(options)
    }
    const selector = jest.fn((_passage: AudioBiblePassage, recordings: readonly AudioBible[]) => {
      return recordings
    })
    const clip = await resolvePlayableClip(api, testSource, versePassage(111), selector)
    expect(clip).toBeNull()
    expect(selector).not.toHaveBeenCalled()
  })

  it('resolves a one-page selection from that page', async () => {
    const api = fakeApi()
    const clip = await resolvePlayableClip(api, testSource, versePassage(222), (_passage, recordings) =>
      recordings.filter((recording) => recording.id === 'exact'),
    )
    expect(clip?.url).toBe('https://example.test/exact.mp3')
    expect(api.listCalls).toHaveLength(1)
  })

  it.each([true, false])(
    'hides Play when selection excludes the default recording (keep untimed: %s)',
    async (keepsUntimedRecording) => {
      const api = fakeApi()
      const clip = await resolvePlayableClip(api, testSource, versePassage(333), (_passage, recordings) =>
        recordings.filter((recording) => keepsUntimedRecording && !recording.has_timings),
      )
      expect(clip).toBeNull()
    },
  )

  it.each(['combined', 'unavailable'])(
    'falls back within returned recordings when %s is first',
    async (firstRecordingId) => {
      const api = fakeApi()
      const clip = await resolvePlayableClip(api, testSource, versePassage(111), (_passage, recordings) =>
        recordings.filter(
          (recording) => recording.id === firstRecordingId || recording.id === 'exact',
        ),
      )
      expect(clip?.url).toBe('https://example.test/exact.mp3')
      expect(clip?.recordingId).toBe('exact')
    },
  )

  it('prefers mp3 over hls when both HTTPS sources exist', async () => {
    const api = fakeApi()
    const clip = await resolvePlayableClip(api, testSource, versePassage(444), (_passage, recordings) =>
      recordings.filter((recording) => recording.id === 'both-formats'),
    )
    expect(clip?.url).toBe('https://example.test/both.mp3')
  })

  it('falls back to hls when mp3 is not offered', async () => {
    const api = fakeApi()
    const clip = await resolvePlayableClip(api, testSource, versePassage(444), (_passage, recordings) =>
      recordings.filter((recording) => recording.id === 'hls-only'),
    )
    expect(clip?.url).toBe('https://example.test/chapter.m3u8')
  })

  it('shares one list and chapter fetch for the same recording', async () => {
    const api = fakeApi()
    const getChapter = jest.spyOn(api, 'getChapter')
    const first = await resolvePlayableClip(api, testSource, versePassage(222))
    const second = await resolvePlayableClip(api, testSource, versePassage(222))
    expect(first?.url).toBe('https://example.test/exact.mp3')
    expect(second?.url).toBe(first?.url)
    expect(api.listCalls).toHaveLength(1)
    expect(getChapter).toHaveBeenCalledTimes(1)
  })

  it('shares a catalog page when list functions differ for the same provider', async () => {
    const first = fakeApi()
    const second = fakeApi()
    const firstChapter = jest.spyOn(first, 'getChapter')
    const secondChapter = jest.spyOn(second, 'getChapter')
    const firstClip = await resolvePlayableClip(first, testSource, versePassage(222))
    const secondClip = await resolvePlayableClip(second, testSource, versePassage(222))
    expect(firstClip?.url).toBe('https://example.test/exact.mp3')
    expect(secondClip?.url).toBe(firstClip?.url)
    expect(first.listCalls).toHaveLength(1)
    expect(second.listCalls).toHaveLength(0)
    expect(firstChapter).toHaveBeenCalledTimes(1)
    expect(secondChapter).not.toHaveBeenCalled()
  })

  it('does not share a catalog page across providers', async () => {
    const first = fakeApi()
    const second = fakeApi()
    const otherSource: AudioCatalogSource = { ...testSource, appKey: 'other-key' }
    await resolvePlayableClip(first, testSource, versePassage(222))
    await resolvePlayableClip(second, otherSource, versePassage(222))
    expect(first.listCalls).toHaveLength(1)
    expect(second.listCalls).toHaveLength(1)
  })

  it('fetches a catalog page again after that page fails', async () => {
    const api = fakeApi()
    const originalList = api.list.bind(api)
    let failOnce = true
    api.list = async (options) => {
      if (failOnce && options?.bible_id === 222) {
        failOnce = false
        api.listCalls.push(options)
        return fail('transient', 500)
      }
      return originalList(options)
    }
    expect(await resolvePlayableClip(api, testSource, versePassage(222))).toBeNull()
    expect((await resolvePlayableClip(api, testSource, versePassage(222)))?.url).toBe(
      'https://example.test/exact.mp3',
    )
    expect(api.listCalls).toHaveLength(2)
  })

  it('does not apply a cached clip when the request is already aborted', async () => {
    const api = fakeApi()
    const clip = await resolvePlayableClip(api, testSource, versePassage(222))
    expect(clip).not.toBeNull()
    const controller = new AbortController()
    controller.abort()
    expect(
      await resolvePlayableClip(api, testSource, versePassage(222), undefined, controller.signal),
    ).toBeNull()
    expect(api.listCalls).toHaveLength(1)
  })

  it('cannot use a recording from another listing', async () => {
    const api = fakeApi()
    const otherPage = await api.list({ bible_id: 222, page_size: 99 })
    const otherRecordings = otherPage.ok ? otherPage.value.data : []
    const clip = await resolvePlayableClip(api, testSource, versePassage(333), () => otherRecordings)
    expect(clip).toBeNull()
  })
})

describe('catalog clip helpers', () => {
  it('loads every catalog page once', async () => {
    const api = fakeApi()
    const catalog = await loadVersionCatalog(api, testSource, versePassage(333), undefined)
    expect(catalog?.map((entry) => entry.id)).toEqual(['first', 'untimed', 'preferred'])
    expect(api.listCalls).toHaveLength(2)
  })

  it('does not publish a partial catalog when a later page fails', async () => {
    const api = fakeApi()
    const originalList = api.list.bind(api)
    api.list = async (options) => {
      if (options?.page_token === 'page+2/=') {
        return fail('transient', 500)
      }
      return originalList(options)
    }
    const pages: string[][] = []
    const catalog = await loadVersionCatalog(api, testSource, versePassage(111), undefined, (loaded) => {
      pages.push(loaded.map((entry) => entry.id))
    })
    expect(pages).toEqual([])
    expect(catalog).toBeNull()
  })

  it('does not publish a catalog when a page token repeats', async () => {
    const api = fakeApi()
    api.list = async (options) => {
      api.listCalls.push(options)
      if (options?.page_token === 'again') {
        return page(['preferred'], 'again', 333)
      }
      return page(['first'], 'again', 333)
    }
    const pages: string[][] = []
    const catalog = await loadVersionCatalog(api, testSource, versePassage(333), undefined, (loaded) => {
      pages.push(loaded.map((entry) => entry.id))
    })
    expect(pages).toEqual([])
    expect(catalog).toBeNull()
  })

  it('joins selected recording ids', () => {
    const catalog = [
      recording('first', 333),
      recording('untimed', 333),
      recording('preferred', 333),
    ]
    expect(
      recordingKeyFromCatalog(versePassage(333), catalog, (_passage, recordings) =>
        recordings.filter((entry) => entry.id === 'preferred'),
      ),
    ).toBe('preferred')
    expect(recordingKeyFromCatalog(versePassage(333), catalog, () => [])).toBe('')
  })

  it('names the first timed recording the selection would try', () => {
    const catalog = [
      recording('untimed', 333),
      recording('first', 333),
      recording('preferred', 333),
    ]
    expect(
      preferredRecordingIdFromCatalog(versePassage(333), catalog, (_passage, recordings) => recordings),
    ).toBe('first')
    expect(
      preferredRecordingIdFromCatalog(versePassage(333), catalog, (_passage, recordings) =>
        recordings.filter((entry) => entry.id === 'preferred'),
      ),
    ).toBe('preferred')
    expect(preferredRecordingIdFromCatalog(versePassage(333), catalog, () => [])).toBeNull()
  })

  it('resolves a clip from a loaded catalog without listing again', async () => {
    const api = fakeApi()
    const catalog = await loadVersionCatalog(api, testSource, versePassage(111), undefined)
    expect(catalog).not.toBeNull()
    if (catalog === null) {
      throw new Error('expected a catalog')
    }
    const listCalls = api.listCalls.length
    const clip = await resolvePlayableClipFromCatalog(
      api,
      testSource,
      versePassage(111),
      catalog,
      (_passage, recordings) => recordings.filter((entry) => entry.id === 'exact'),
    )
    expect(api.listCalls).toHaveLength(listCalls)
    expect(clip?.url).toBe('https://example.test/exact.mp3')
  })
})

describe('bible audio catalog cache bounds', () => {
  it('evicts the oldest chapter when the cache is full', async () => {
    const getChapter = jest.fn(async (audioBibleId: string, bookId: string, chapterId: string) => ({
      ok: true as const,
      value: {
        id: chapterId,
        passage_id: `${bookId}.${chapterId}`,
        duration_ms: 1000,
        playback_sources: [{ format: 'mp3' as const, url: `https://example.test/${audioBibleId}.mp3` }],
        timings: [{ passage_id: `${bookId}.${chapterId}.1`, start_ms: 0, end_ms: 500 }],
      },
    }))

    await loadCachedAudioChapter(testSource, getChapter, 'rec-0', 'GEN', '1')
    for (let index = 1; index <= MAX_CACHED_AUDIO_CHAPTERS; index += 1) {
      await loadCachedAudioChapter(testSource, getChapter, `rec-${index}`, 'GEN', '1')
    }
    expect(getChapter).toHaveBeenCalledTimes(MAX_CACHED_AUDIO_CHAPTERS + 1)

    await loadCachedAudioChapter(testSource, getChapter, 'rec-0', 'GEN', '1')
    expect(getChapter).toHaveBeenCalledTimes(MAX_CACHED_AUDIO_CHAPTERS + 2)
  })

  it('evicts the oldest catalog page when the cache is full', async () => {
    const list = jest.fn(async (options?: { bible_id?: number }) => ({
      ok: true as const,
      value: {
        data: [recording(`bible-${options?.bible_id ?? 0}`, options?.bible_id ?? 0)],
        next_page_token: null,
        total_size: 1,
      },
    }))

    await loadCachedAudioBiblePage(testSource, list, 0, 99, undefined)
    for (let bibleId = 1; bibleId <= MAX_CACHED_AUDIO_PAGES; bibleId += 1) {
      await loadCachedAudioBiblePage(testSource, list, bibleId, 99, undefined)
    }
    expect(list).toHaveBeenCalledTimes(MAX_CACHED_AUDIO_PAGES + 1)

    await loadCachedAudioBiblePage(testSource, list, 0, 99, undefined)
    expect(list).toHaveBeenCalledTimes(MAX_CACHED_AUDIO_PAGES + 2)
  })

  it('keeps a recently reused chapter ahead of newer unused ones', async () => {
    const getChapter = jest.fn(async (audioBibleId: string, bookId: string, chapterId: string) => ({
      ok: true as const,
      value: {
        id: chapterId,
        passage_id: `${bookId}.${chapterId}`,
        duration_ms: 1000,
        playback_sources: [{ format: 'mp3' as const, url: `https://example.test/${audioBibleId}.mp3` }],
        timings: [{ passage_id: `${bookId}.${chapterId}.1`, start_ms: 0, end_ms: 500 }],
      },
    }))

    await loadCachedAudioChapter(testSource, getChapter, 'keep', 'GEN', '1')
    for (let index = 1; index < MAX_CACHED_AUDIO_CHAPTERS; index += 1) {
      await loadCachedAudioChapter(testSource, getChapter, `fill-${index}`, 'GEN', '1')
    }
    await loadCachedAudioChapter(testSource, getChapter, 'keep', 'GEN', '1')
    await loadCachedAudioChapter(testSource, getChapter, 'new', 'GEN', '1')
    const callsBefore = getChapter.mock.calls.length

    await loadCachedAudioChapter(testSource, getChapter, 'keep', 'GEN', '1')
    expect(getChapter).toHaveBeenCalledTimes(callsBefore)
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
      if (bibleId === 444) {
        return page(['hls-only', 'both-formats'], null, 444)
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
        case 'hls-only':
          return chapterWithSources('GEN.1.1', 3250, [
            { format: 'hls', url: 'https://example.test/chapter.m3u8' },
          ])
        case 'both-formats':
          return chapterWithSources('GEN.1.1', 3250, [
            { format: 'hls', url: 'https://example.test/both.m3u8' },
            { format: 'mp3', url: 'https://example.test/both.mp3' },
          ])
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
    stable_id: `stable-${id}`,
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
  return chapterWithSources(cue, end, [{ format: 'mp3', url }])
}

function chapterWithSources(
  cue: string,
  end: number,
  playback_sources: AudioBibleChapter['playback_sources'],
): AudioBiblesApiResult<AudioBibleChapter | null> {
  return {
    ok: true,
    value: {
      id: '1',
      passage_id: 'GEN.1',
      duration_ms: 6000,
      playback_sources,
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

describe('mediaFromAudioChapter', () => {
  const chapter = {
    id: '1',
    passage_id: 'JHN.1',
    duration_ms: 410277,
    playback_sources: [{ url: 'https://example.test/john.mp3', format: 'mp3' as const }],
  }

  it('keeps a last verse that ends just after the chapter audio', () => {
    const media = mediaFromAudioChapter('JHN', 1, {
      ...chapter,
      timings: [
        { passage_id: 'JHN.1.1', start_ms: 3020, end_ms: 10780 },
        { passage_id: 'JHN.1.51', start_ms: 397900, end_ms: 410320 },
      ],
    })
    expect(media?.cues.map((cue) => cue.passageId)).toEqual(['JHN.1.1', 'JHN.1.51'])
    expect(media?.cues[1]?.endSeconds).toBeCloseTo(410.277)
  })

  it('drops a verse that runs well past the chapter audio', () => {
    const media = mediaFromAudioChapter('JHN', 1, {
      ...chapter,
      timings: [{ passage_id: 'JHN.1.1', start_ms: 3020, end_ms: 420000 }],
    })
    expect(media?.cues).toEqual([])
  })
})
