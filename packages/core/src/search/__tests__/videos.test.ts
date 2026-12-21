import { createSearchApi } from '../api'

const mockFetch: jest.MockedFunction<typeof fetch> = jest.fn()

beforeEach(() => {
  mockFetch.mockReset()
  global.fetch = mockFetch
})

const organizationIds = [
  '550e8400-e29b-41d4-a716-446655440000',
  '09d8dc67-6b79-4db8-95fb-b9055258b85b',
]

function jsonResponse<Body>(body: Body, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function lastCall() {
  const call = mockFetch.mock.calls[mockFetch.mock.calls.length - 1]
  if (call === undefined) {
    throw new Error('expected fetch to have been called')
  }
  return { url: new URL(String(call[0])), init: call[1] ?? {} }
}

const api = () =>
  createSearchApi({
    appKey: 'appkey',
    apiHost: 'api.example.com',
    installationId: 'inst-1',
  })

describe('createSearchApi videos', () => {
  it('searches videos on the stable route through platform-core', async () => {
    mockFetch.mockResolvedValue(
      jsonResponse({
        videos: [
          {
            id: 'opaque-video-id',
            title: 'Teaching clip',
            description: null,
            thumbnail: {
              url: 'https://cdn.example/video.jpg?size=card&token=x%2Fy#poster',
              width: 640,
              height: 360,
            },
            playback_sources: [],
            playback_preview_sources: [],
          },
        ],
        user_intent: 'topical',
        did_you_mean: ['teaching clip'],
        search_instead_for: null,
        next_page_token: 'last-page',
      }),
    )

    const result = await api().videos({
      query: 'teaching clips',
      organizationIds,
      pageSize: 12,
      pageToken: 'a+/=&b',
    })

    expect(result).toEqual({
      ok: true,
      value: {
        videos: [
          {
            id: 'opaque-video-id',
            title: 'Teaching clip',
            description: null,
            thumbnail: {
              url: 'https://cdn.example/video.jpg?token=x%2Fy#poster',
              width: 640,
              height: 360,
            },
            playback_sources: [],
            playback_preview_sources: [],
          },
        ],
        userIntent: 'topical',
        didYouMean: ['teaching clip'],
        searchInsteadFor: null,
        nextPageToken: 'last-page',
      },
    })
    const { url, init } = lastCall()
    expect(url.pathname).toBe('/v1/search-videos')
    expect(url.searchParams.get('query')).toBe('teaching clips')
    expect(url.searchParams.getAll('organization_ids[]')).toEqual(organizationIds)
    expect(url.searchParams.get('page_size')).toBe('12')
    expect(url.searchParams.get('page_token')).toBe('a+/=&b')
    expect(new Headers(init.headers).get('Accept-Language')).toBe('en')
  })

  it('rejects invalid search input before fetching', async () => {
    const empty = await api().videos({ query: '' })
    const long = await api().videos({ query: 'a'.repeat(101) })
    const page = await api().videos({ query: 'hope', pageSize: 100 })
    const org = await api().videos({ query: 'hope', organizationIds: ['not-a-uuid'] })
    for (const result of [empty, long, page, org]) {
      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error.kind).toBe('invalid-parameter')
    }
    if (!empty.ok) expect(empty.error.message).toContain('Query must be between 1 and 100 characters')
    if (!org.ok) expect(org.error.message).toContain('Organization ID must be a valid UUID')
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('maps a bad page, an empty body, and a missing app key', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({
        videos: [{ id: '', playback_sources: [], playback_preview_sources: [] }],
        user_intent: null,
        did_you_mean: [],
        search_instead_for: null,
        next_page_token: null,
      }),
    )
    const malformed = await api().videos({ query: 'malformed' })
    expect(malformed.ok).toBe(false)
    if (malformed.ok) return
    expect(malformed.error.kind).toBe('transient')
    if (malformed.error.kind !== 'transient') return
    expect(malformed.error.message.startsWith('Unexpected search-videos API response')).toBe(true)

    mockFetch.mockResolvedValueOnce(new Response(null, { status: 204 }))
    const emptyBody = await api().videos({ query: 'empty-body' })
    expect(emptyBody.ok).toBe(false)
    if (!emptyBody.ok) expect(emptyBody.error.kind).toBe('transient')

    mockFetch.mockResolvedValueOnce(new Response('', { status: 401 }))
    const missingKey = await createSearchApi({
      appKey: '',
      apiHost: 'api.example.com',
      installationId: 'inst-1',
    }).videos({ query: 'faith' })
    expect(missingKey.ok).toBe(false)
    if (!missingKey.ok) expect(missingKey.error).toMatchObject({ kind: 'auth', status: 401 })
    expect(new Headers(lastCall().init.headers).get('X-YVP-App-Key')).toBe('')
  })

  it('maps HTTP 424 to transient and keeps the status and message', async () => {
    mockFetch.mockResolvedValueOnce(new Response('', { status: 424 }))
    const failed = await api().videos({ query: 'hope' })
    expect(failed).toEqual({
      ok: false,
      error: {
        kind: 'transient',
        status: 424,
        message: 'HTTP error! status: 424',
      },
    })

    mockFetch.mockResolvedValueOnce(new Response('', { status: 400 }))
    const rejected = await api().videos({ query: 'hope' })
    expect(rejected).toEqual({
      ok: false,
      error: {
        kind: 'invalid-parameter',
        status: 400,
        message: 'HTTP error! status: 400',
      },
    })
  })
})
