import { createVideosApi } from '../api'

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
    headers: { 'content-type': 'application/json' },
  })
}

function lastRequest(): LastRequest {
  const call = mockFetch.mock.calls[mockFetch.mock.calls.length - 1]
  if (call === undefined) {
    throw new Error('expected fetch to have been called')
  }
  return { url: new URL(String(call[0])), init: call[1] ?? {} }
}

const api = () =>
  createVideosApi({
    appKey: 'appkey',
    apiHost: 'api.example.com',
    installationId: 'inst-1',
  })

const videoBody = {
  id: 'video/id',
  title: 'La historia',
  description: null,
  passage_id: 'JHN.3.16',
  language_tag: 'es',
  runtime: 90,
  orientation: 'landscape',
  thumbnail: {
    url: 'https://cdn.example/video.jpg?size=thumb&token=a%2Fb#frame',
    width: 1280,
    height: 720,
  },
  playback_sources: [{ url: 'https://cdn.example/video.m3u8', format: 'hls' }],
  playback_preview_sources: [{ url: 'https://cdn.example/preview.mp4', format: 'mp4' }],
  share_url: 'https://www.bible.com/videos/video-id',
  references: ['JHN.3.16'],
  ignored: true,
}

describe('createVideosApi', () => {
  const organizationId = '550e8400-e29b-41d4-a716-446655440000'

  it.each([
    [{ organizationIds: [organizationId] }, 'organization_ids[]', organizationId],
    [{ playlistIds: [3669] }, 'playlist_ids[]', '3669'],
    [{ languageRanges: ['es'] }, 'language_ranges[]', 'es'],
    [{ runtimeRanges: ['900-'] }, 'runtime_ranges[]', '900-'],
  ] as const)('lists with only %j', async (options, key, value) => {
    mockFetch.mockResolvedValue(new Response(null, { status: 204 }))

    expect((await api().list(options)).ok).toBe(true)
    expect([...lastRequest().url.searchParams]).toEqual([[key, value]])
  })

  it('accepts continuation after empty and short pages and starts new filters without a cursor', async () => {
    const videos = api()
    const options = {
      organizationIds: [organizationId],
      playlistIds: [17, 29],
      languageRanges: ['es', 'en'],
      runtimeRanges: ['0-300', '900-'],
      acceptLanguage: 'es, en;q=0.5',
      pageSize: 10,
    }
    mockFetch
      .mockResolvedValueOnce(jsonResponse({ data: [], next_page_token: 'a+b', total_size: 0 }))
      .mockResolvedValueOnce(
        jsonResponse({ data: [videoBody], next_page_token: 'b', total_size: 1 }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))

    const first = await videos.list(options)
    if (!first.ok) throw first.error
    expect(first.value.next_page_token).toBe('a+b')
    const second = await videos.list({ ...options, pageToken: first.value.next_page_token })
    if (!second.ok) throw second.error
    expect(second.value.data).toMatchObject([{ id: 'video/id', title: 'La historia' }])
    expect(second.value.next_page_token).toBe('b')
    const last = await videos.list({ ...options, pageToken: second.value.next_page_token })
    expect(last).toEqual({ ok: true, value: { data: [], next_page_token: null, total_size: 0 } })

    expect(mockFetch).toHaveBeenCalledTimes(3)
    for (const [index, [url, init]] of mockFetch.mock.calls.entries()) {
      const params = new URL(String(url)).searchParams
      expect(params.getAll('organization_ids[]')).toEqual([organizationId])
      expect(params.getAll('playlist_ids[]')).toEqual(['17', '29'])
      expect(params.getAll('language_ranges[]')).toEqual(['es', 'en'])
      expect(params.getAll('runtime_ranges[]')).toEqual(['0-300', '900-'])
      expect(params.get('page_size')).toBe('10')
      expect(params.get('page_token')).toBe([null, 'a+b', 'b'][index])
      expect(new Headers(init?.headers).get('Accept-Language')).toBe('es, en;q=0.5')
    }

    await videos.list({ playlistIds: [42] })
    expect([...lastRequest().url.searchParams]).toEqual([['playlist_ids[]', '42']])
    expect(new Headers(lastRequest().init.headers).get('Accept-Language')).toBe('en')
  })

  it('returns Expo errors for invalid filters, denied access and transport failures', async () => {
    const videos = api()
    expect(await videos.list({ runtimeRanges: ['invalid'] })).toMatchObject({
      ok: false,
      error: { kind: 'invalid-parameter' },
    })
    expect(mockFetch).not.toHaveBeenCalled()
    mockFetch.mockResolvedValueOnce(new Response(null, { status: 403 }))
    expect(await videos.list()).toMatchObject({ ok: false, error: { kind: 'auth', status: 403 } })
    mockFetch.mockRejectedValueOnce(new TypeError('Offline'))
    expect(await videos.list()).toEqual({
      ok: false,
      error: { kind: 'transient', message: 'Offline' },
    })
  })

  it('gets a video by an opaque id and resolves the thumbnail without an app key', async () => {
    mockFetch.mockResolvedValue(jsonResponse(videoBody))

    const result = await api().get('video/id', {
      acceptLanguage: 'es',
      thumbnailSize: 'card',
    })

    expect(result).toEqual({
      ok: true,
      value: {
        id: 'video/id',
        title: 'La historia',
        description: null,
        passage_id: 'JHN.3.16',
        language_tag: 'es',
        runtime: 90,
        orientation: 'landscape',
        thumbnail: {
          url: 'https://cdn.example/video.jpg?token=a%2Fb&size=card#frame',
          width: 1280,
          height: 720,
        },
        playback_sources: [{ url: 'https://cdn.example/video.m3u8', format: 'hls' }],
        playback_preview_sources: [{ url: 'https://cdn.example/preview.mp4', format: 'mp4' }],
        references: ['JHN.3.16'],
        share_url: 'https://www.bible.com/videos/video-id',
      },
    })
    const { url, init } = lastRequest()
    expect(url.href).toBe('https://api.example.com/v1/videos/video%2Fid')
    expect(new Headers(init.headers).get('Accept-Language')).toBe('es')
    expect(new Headers(init.headers).get('X-YVP-App-Key')).toBe('appkey')
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it('does not coerce a numeric id or invent a passage from references', async () => {
    mockFetch.mockResolvedValue(
      jsonResponse({
        id: 52186,
        references: ['JHN.3.16'],
        playback_sources: [],
        playback_preview_sources: [],
      }),
    )

    const result = await api().get('52186')

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.kind).toBe('transient')
    if (result.error.kind !== 'transient') return
    expect(result.error.message.startsWith('Unexpected videos API response')).toBe(true)
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it('surfaces a metadata 404 and does not retry', async () => {
    mockFetch.mockResolvedValue(new Response('', { status: 404 }))

    const result = await api().get('search-issued-id')

    expect(result).toEqual({
      ok: false,
      error: { kind: 'not-found', status: 404, message: 'HTTP error! status: 404' },
    })
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it('maps auth, client, and transport failures', async () => {
    mockFetch.mockResolvedValueOnce(new Response('', { status: 401 }))
    const missingKey = await createVideosApi({
      appKey: '',
      apiHost: 'api.example.com',
      installationId: 'inst-1',
    }).get('video-id')
    expect(missingKey.ok).toBe(false)
    if (missingKey.ok) return
    expect(missingKey.error).toMatchObject({ kind: 'auth', status: 401 })
    expect(new Headers(lastRequest().init.headers).get('X-YVP-App-Key')).toBe('')

    mockFetch.mockResolvedValueOnce(new Response('', { status: 403 }))
    const forbidden = await api().get('video-id')
    expect(forbidden.ok).toBe(false)
    if (forbidden.ok) return
    expect(forbidden.error).toMatchObject({ kind: 'auth', status: 403 })

    mockFetch.mockResolvedValueOnce(new Response('', { status: 400 }))
    const invalid = await api().get('video-id')
    expect(invalid.ok).toBe(false)
    if (invalid.ok) return
    expect(invalid.error).toMatchObject({ kind: 'invalid-parameter', status: 400 })

    mockFetch.mockResolvedValueOnce(new Response('', { status: 408 }))
    const timeout = await api().get('video-id')
    expect(timeout.ok).toBe(false)
    if (timeout.ok) return
    expect(timeout.error).toMatchObject({ kind: 'transient', status: 408 })

    mockFetch.mockResolvedValueOnce(new Response('', { status: 429 }))
    const limited = await api().get('video-id')
    expect(limited.ok).toBe(false)
    if (limited.ok) return
    expect(limited.error).toMatchObject({ kind: 'transient', status: 429 })

    mockFetch.mockResolvedValueOnce(new Response('', { status: 500 }))
    const failed = await api().get('video-id')
    expect(failed.ok).toBe(false)
    if (failed.ok) return
    expect(failed.error).toMatchObject({ kind: 'transient', status: 500 })

    mockFetch.mockRejectedValueOnce(new TypeError('Network request failed'))
    const network = await api().get('video-id')
    expect(network).toEqual({
      ok: false,
      error: { kind: 'transient', message: 'Network request failed' },
    })
  })

  it('rejects blank, dot, and lone-surrogate ids before fetching', async () => {
    const blank = await api().get('   ')
    const dot = await api().get('..')
    const surrogate = await api().get('\ud800')
    const badSize = await api().get('video-id', {
      // @ts-expect-error poster is not a thumbnail rendition
      thumbnailSize: 'poster',
    })

    expect(blank.ok).toBe(false)
    expect(dot.ok).toBe(false)
    expect(surrogate.ok).toBe(false)
    expect(badSize.ok).toBe(false)
    if (!blank.ok) expect(blank.error.kind).toBe('invalid-parameter')
    if (!dot.ok) expect(dot.error.message).toContain('Video ID must not be a URL dot segment')
    if (!surrogate.ok)
      expect(surrogate.error.message).toContain('Video ID must contain valid Unicode')
    expect(mockFetch).not.toHaveBeenCalled()
  })
})
