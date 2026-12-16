import * as core from '../../index'
import type {
  AudioBible,
  AudioBibleChapter,
  AudioBibleIndex,
  AudioBiblePlaybackSource,
  AudioBibleTiming,
  AudioBiblesApiError,
  AudioBiblesApiResult,
  BibleBook,
  BibleChapter,
  GetAudioBiblesOptions,
  UseAudioBiblesResult,
  YouVersionAudioBiblePage,
} from '../../index'

describe('audio bibles package exports', () => {
  it('exposes book and chapter types for useAudioBibles consumers', () => {
    const book: BibleBook = {
      id: 'JHN',
      title: 'John',
      full_title: 'John',
      canon: 'new_testament',
    }
    const chapter: BibleChapter = { id: '3', passage_id: 'JHN.3', title: '3' }
    expect(book.id).toBe('JHN')
    expect(chapter.id).toBe('3')
  })

  it('exposes playable chapter, index, playback source, and timing types', () => {
    const source = {
      url: 'https://cdn.example/JHN.3.m3u8',
      format: 'hls',
    } satisfies AudioBiblePlaybackSource
    const timing = {
      passage_id: 'JHN.3.16',
      start_ms: 0,
      end_ms: 1500,
    } satisfies AudioBibleTiming
    const playable = {
      id: '3',
      passage_id: 'JHN.3',
      duration_ms: 1500,
      playback_sources: [source],
      timings: [timing],
    } satisfies AudioBibleChapter
    const index = {
      books: [
        {
          id: 'JHN',
          title: 'John',
          full_title: 'John',
          canon: 'new_testament',
        },
      ],
    } satisfies AudioBibleIndex

    expect(source.format).toBe('hls')
    expect(timing.start_ms).toBe(0)
    expect(playable.duration_ms).toBe(1500)
    expect(index.books[0]?.id).toBe('JHN')
  })

  it('exposes the audio bibles hook', () => {
    expect(core.useAudioBibles).toEqual(expect.any(Function))
  })

  it('keeps AudioBiblesClient, factories, and the Result seam internal', () => {
    const names = Object.keys(core)
    expect(names).not.toContain('AudioBiblesClient')
    expect(names).not.toContain('createAudioBiblesApi')
    expect(names).not.toContain('ApiClient')
    expect(names).not.toContain('createApiClient')
    expect(names).not.toContain('DEFAULT_API_HOST')
    expect(names).not.toContain('ok')
    expect(names).not.toContain('err')
  })

  it('exports list options, page type, and typed results', () => {
    const options = { bible_id: 111, language_ranges: ['en'] } satisfies GetAudioBiblesOptions
    const page = {
      data: [
        {
          id: 'rec-1',
          stable_id: 'stable-rec-1',
          title: 'NIV',
          dramatized: false,
          has_timings: true,
          copyright: null,
          organization_id: null,
          bible_ids: [111],
          language_tag: 'en',
        },
      ],
      next_page_token: null,
      total_size: 1,
    } satisfies YouVersionAudioBiblePage
    const recording: AudioBible = {
      id: 'rec-1',
      stable_id: 'stable-rec-1',
      title: 'NIV',
      dramatized: false,
      has_timings: true,
      copyright: null,
      organization_id: null,
      bible_ids: [111],
      language_tag: 'en',
    }
    const success = { ok: true, value: page } satisfies AudioBiblesApiResult<YouVersionAudioBiblePage>
    const failure = {
      ok: false,
      error: { kind: 'not-found', status: 404, message: 'missing' },
    } satisfies AudioBiblesApiResult<YouVersionAudioBiblePage>
    const hook: UseAudioBiblesResult = {
      list: async () => success,
      get: async () => ({ ok: true, value: recording }),
      getIndex: async () => ({ ok: true, value: { books: [] } }),
      getBooks: async () => ({ ok: true, value: [] }),
      getBook: async () => ({
        ok: true,
        value: {
          id: 'JHN',
          title: 'John',
          full_title: 'John',
          canon: 'new_testament',
        },
      }),
      getChapters: async () => ({ ok: true, value: [] }),
      getChapter: async () => ({ ok: true, value: null }),
    }
    const missing: AudioBiblesApiError = { kind: 'not-found', status: 404, message: 'missing' }

    expect(options.bible_id).toBe(111)
    expect(recording.id).toBe('rec-1')
    expect(success.value.total_size).toBe(1)
    expect(failure.error.kind).toBe('not-found')
    expect(missing.kind).toBe('not-found')
    expect(hook.list).toEqual(expect.any(Function))
  })
})