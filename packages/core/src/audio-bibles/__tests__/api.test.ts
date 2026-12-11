import { AUDIO_BIBLES_PATH } from '../../interim/platform-core-audio-bibles'
import { createAudioBiblesApi } from '../api'

const mockFetch: jest.MockedFunction<typeof fetch> = jest.fn()

beforeEach(() => {
  mockFetch.mockReset()
  global.fetch = mockFetch
})

type LastRequest = {
  url: URL
  init: RequestInit
}

function jsonResponse<Body>(body: Body, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    statusText: String(status),
    headers: { 'content-type': 'application/json' },
  })
}

function errorResponse(status: number): Response {
  return new Response('', { status, statusText: String(status) })
}

function lastRequest(): LastRequest {
  const call = mockFetch.mock.calls[0]
  if (call === undefined) {
    throw new Error('expected fetch to have been called')
  }
  return { url: new URL(String(call[0])), init: call[1] ?? {} }
}

const recording = {
  id: 'rec-1',
  title: 'NIV',
  dramatized: false,
  has_timings: true,
  copyright: null,
  organization_id: null,
  bible_ids: [111],
  language_tag: 'en',
}

const bibleBook = {
  id: 'JHN',
  title: 'John',
  full_title: 'John',
  canon: 'new_testament' as const,
}

const chapterMeta = {
  id: '3',
  passage_id: 'JHN.3',
  title: '3',
}

const playableChapter = {
  id: '3',
  passage_id: 'JHN.3',
  duration_ms: 279_300,
  playback_sources: [
    { url: 'https://cdn.example.com/chapter.m3u8', format: 'hls' as const },
    { url: 'https://cdn.example.com/chapter.mp3', format: 'mp3' as const },
  ],
  timings: [{ passage_id: 'JHN.3.1', start_ms: 0, end_ms: 6640 }],
}

const api = () =>
  createAudioBiblesApi({
    appKey: 'appkey',
    apiHost: 'api.example.com',
    installationId: 'inst-1',
  })

describe('createAudioBiblesApi', () => {
  it('lists recordings on the audio-bibles catalog path and maps HTTP 204 to an empty page', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({ data: [recording], next_page_token: null, total_size: 1 }),
    )
    const first = await api().list({ bible_id: 111 })
    expect(first).toEqual({
      ok: true,
      value: { data: [recording], next_page_token: null, total_size: 1 },
    })
    expect(lastRequest().url.pathname).toBe(AUDIO_BIBLES_PATH)
    expect(lastRequest().url.searchParams.get('bible_id')).toBe('111')

    mockFetch.mockResolvedValueOnce(new Response(null, { status: 204 }))
    const empty = await api().list({ bible_id: 999_999 })
    expect(empty).toEqual({ ok: true, value: { data: [], next_page_token: null } })
  })

  it('sends Authorization when an access token is passed', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(recording))
    await api().get('rec-1', 'user-token')
    expect(new Headers(lastRequest().init.headers).get('Authorization')).toBe('Bearer user-token')
  })

  it('works signed out with the app key and no Authorization header', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(recording))
    await api().get('rec-1')
    const { init } = lastRequest()
    expect(new Headers(init.headers).get('Authorization')).toBeNull()
    expect(new Headers(init.headers).get('X-YVP-App-Key')).toBe('appkey')
  })

  it('maps a missing recording on get to not-found', async () => {
    mockFetch.mockResolvedValueOnce(errorResponse(404))
    const result = await api().get('missing-recording')
    expect(result).toEqual({
      ok: false,
      error: {
        kind: 'not-found',
        status: 404,
        message: 'HTTP error! status: 404',
      },
    })
  })

  it('fetches the recording index', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ books: [bibleBook] }))
    const result = await api().getIndex('rec-1')
    expect(result).toEqual({ ok: true, value: { books: [bibleBook] } })
    expect(lastRequest().url.pathname).toBe(`${AUDIO_BIBLES_PATH}/rec-1/index`)
  })

  it('lists books for a recording', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: [bibleBook] }))
    const result = await api().getBooks('rec-1')
    expect(result).toEqual({ ok: true, value: [bibleBook] })
    expect(lastRequest().url.pathname).toBe(`${AUDIO_BIBLES_PATH}/rec-1/books`)
  })

  it('fetches one book', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(bibleBook))
    const result = await api().getBook('rec-1', 'JHN')
    expect(result).toEqual({ ok: true, value: bibleBook })
    expect(lastRequest().url.pathname).toBe(`${AUDIO_BIBLES_PATH}/rec-1/books/JHN`)
  })

  it('lists chapters for a book', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: [chapterMeta] }))
    const result = await api().getChapters('rec-1', 'JHN')
    expect(result).toEqual({ ok: true, value: [chapterMeta] })
    expect(lastRequest().url.pathname).toBe(`${AUDIO_BIBLES_PATH}/rec-1/books/JHN/chapters`)
  })

  it('maps a missing book on getBook to not-found', async () => {
    mockFetch.mockResolvedValueOnce(errorResponse(404))
    const result = await api().getBook('rec-1', 'XXX')
    expect(result).toEqual({
      ok: false,
      error: {
        kind: 'not-found',
        status: 404,
        message: 'HTTP error! status: 404',
      },
    })
  })

  it('returns null for an unavailable chapter without a not-found error', async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'not found' }), { status: 404 }),
    )
    const result = await api().getChapter('rec-1', 'JHN', '99')
    expect(result).toEqual({ ok: true, value: null })
  })

  it('returns playable chapter payload with sources and timings', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(playableChapter))
    const result = await api().getChapter('rec-1', 'JHN', '3')
    expect(result).toEqual({ ok: true, value: playableChapter })
    expect(lastRequest().url.pathname).toBe(`${AUDIO_BIBLES_PATH}/rec-1/books/JHN/chapters/3`)
  })

  it('maps transport failures to transient errors', async () => {
    mockFetch.mockRejectedValueOnce(new Error('offline'))
    const result = await api().get('rec-1')
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.kind).toBe('transient')
    }
  })

  it('normalizes language_ranges[] on list', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({ data: [recording], next_page_token: null, total_size: 1 }),
    )

    await api().list({ bible_id: 111, language_ranges: ['en-US', 'pt_BR'] })

    expect(lastRequest().url.searchParams.getAll('language_ranges[]')).toEqual(['en-us', 'pt-br'])
  })

  it('maps invalid page_size and empty language_ranges to invalid-parameter without fetching', async () => {
    const pageSizeZero = await api().list({ page_size: 0 })
    expect(pageSizeZero.ok).toBe(false)
    if (pageSizeZero.ok) return
    expect(pageSizeZero.error.kind).toBe('invalid-parameter')

    const emptyRanges = await api().list({ language_ranges: [] })
    expect(emptyRanges.ok).toBe(false)
    if (emptyRanges.ok) return
    expect(emptyRanges.error.kind).toBe('invalid-parameter')

    expect(mockFetch).not.toHaveBeenCalled()
  })

  it.each([
    [408, 'transient'],
    [429, 'transient'],
    [422, 'invalid-parameter'],
    [500, 'transient'],
  ] as const)('maps HTTP %s on list to %s', async (status, kind) => {
    mockFetch.mockResolvedValueOnce(errorResponse(status))
    const result = await api().list({ bible_id: 111 })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.kind).toBe(kind)
    if (result.error.kind === 'transient' || result.error.kind === 'invalid-parameter') {
      expect(result.error.status).toBe(status)
    }
  })

  it('maps 401 to auth and a bad list payload to transient', async () => {
    mockFetch.mockResolvedValueOnce(new Response('', { status: 401, statusText: '401' }))
    const unauthorized = await api().list({ bible_id: 111 })
    expect(unauthorized.ok).toBe(false)
    if (unauthorized.ok) return
    expect(unauthorized.error).toMatchObject({ kind: 'auth', status: 401 })

    mockFetch.mockResolvedValueOnce(
      jsonResponse({ unexpected: true }),
    )
    const badPayload = await api().list({ bible_id: 111 })
    expect(badPayload.ok).toBe(false)
    if (badPayload.ok) return
    expect(badPayload.error.kind).toBe('transient')
    if (badPayload.error.kind !== 'transient') return
    expect(badPayload.error.message.startsWith('Unexpected audio Bibles API response')).toBe(true)
  })
})