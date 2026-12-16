import { act, render, renderHook, waitFor } from '@testing-library/react-native'
import {
  YouVersionProvider as CoreYouVersionProvider,
  mmkvStorage,
} from '@youversion/platform-react-native-expo-core'

import { defaultHookOverrides } from '../../test-utils/default-hook-overrides'
import { youVersionProviderWrapper as wrapper } from '../../test-utils/youversion-provider-wrapper'
import {
  clearBibleVersionAbbreviationCache,
  useBibleVersionAbbreviation,
  type BibleVersionAbbreviation,
} from '../use-bible-version-abbreviation'

function shown(value: BibleVersionAbbreviation) {
  return {
    abbreviation: value.abbreviation,
    languageId: value.languageId,
    isLoading: value.isLoading,
    error: value.error,
  }
}

const fetchMock = jest.mocked(global.fetch)
const defaultFetchImpl = fetchMock.getMockImplementation()

function urlFromFetchInput(input: RequestInfo | URL): string {
  if (input instanceof Request) {
    return input.url
  }
  if (input instanceof URL) {
    return input.href
  }
  return input
}

function isVersionUrl(url: string): boolean {
  return /\/v1\/bibles\/\d+(?:\?|$)/.test(url)
}

function restoreDefaultFetch() {
  if (defaultFetchImpl) {
    fetchMock.mockImplementation(defaultFetchImpl)
  }
}

function fontResponse() {
  return Promise.resolve(
    new Response(
      JSON.stringify({ id: 1, slug: 'untitled-serif', family: 'Untitled Serif', variants: [] }),
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
      },
    ),
  )
}

function versionResponse(
  abbreviation: string,
  languageTag: string,
  localizedAbbreviation?: string,
) {
  const payload =
    localizedAbbreviation === undefined
      ? { abbreviation, language_tag: languageTag }
      : { abbreviation, localized_abbreviation: localizedAbbreviation, language_tag: languageTag }
  return Promise.resolve(
    new Response(JSON.stringify(payload), {
      status: 200,
      headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' },
    }),
  )
}

/** A `/v1/bibles/{id}` body exactly as written, so a test can omit a field the API may omit. */
function versionBodyResponse(payload: {
  abbreviation?: string
  localized_abbreviation?: string
  language_tag?: string
}) {
  return Promise.resolve(
    new Response(JSON.stringify(payload), {
      status: 200,
      headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' },
    }),
  )
}

describe('useBibleVersionAbbreviation', () => {
  beforeEach(() => {
    mmkvStorage.clearAll()
    clearBibleVersionAbbreviationCache()
    fetchMock.mockClear()
  })

  afterEach(() => {
    jest.restoreAllMocks()
    restoreDefaultFetch()
  })

  it('returns the abbreviation and language after a successful lookup', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/111')) {
        return versionResponse('NIV', 'en')
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error(`unexpected fetch in UI tests: ${url}`))
    })

    const { result } = renderHook(() => useBibleVersionAbbreviation(111), { wrapper: wrapper() })

    expect(shown(result.current)).toEqual({ abbreviation: null, languageId: null, isLoading: true, error: null })
    await waitFor(() => {
      expect(shown(result.current)).toEqual({ abbreviation: 'NIV', languageId: 'en', isLoading: false, error: null })
    })
  })

  it('keeps the previous short name, with loading true, while the new version fetches', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/111')) {
        return versionResponse('NIV', 'en')
      }
      if (isVersionUrl(url) && url.includes('/128')) {
        return versionResponse('NIV', 'es', 'NVI')
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error(`unexpected fetch in UI tests: ${url}`))
    })

    const { result, rerender } = renderHook(
      ({ versionId }: { versionId: number }) => useBibleVersionAbbreviation(versionId),
      { wrapper: wrapper(), initialProps: { versionId: 111 } },
    )

    await waitFor(() => {
      expect(result.current.abbreviation).toBe('NIV')
    })

    rerender({ versionId: 128 })
    expect(shown(result.current)).toEqual({ abbreviation: 'NIV', languageId: 'en', isLoading: true, error: null })
    await waitFor(() => {
      expect(shown(result.current)).toEqual({ abbreviation: 'NVI', languageId: 'es', isLoading: false, error: null })
    })
  })

  it('drops the previous short name when the new version lookup fails', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/111')) {
        return versionResponse('NIV', 'en')
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error('network down'))
    })

    const { result, rerender } = renderHook(
      ({ versionId }: { versionId: number }) => useBibleVersionAbbreviation(versionId),
      { wrapper: wrapper(), initialProps: { versionId: 111 } },
    )

    await waitFor(() => {
      expect(result.current.abbreviation).toBe('NIV')
    })

    // Holding NIV here would name version 128 after the one before it, and hand the consumer
    // its language too. Once the lookup settles empty, the toolbar shows Select version.
    rerender({ versionId: 128 })
    await waitFor(() => {
      expect(shown(result.current)).toEqual({
        abbreviation: null,
        languageId: null,
        isLoading: false,
        error: 'offline',
      })
    })
  })

  it('paints a seen version from cache without a loading flash', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/111')) {
        return versionResponse('NIV', 'en')
      }
      if (isVersionUrl(url) && url.includes('/128')) {
        return versionResponse('NIV', 'es', 'NVI')
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error(`unexpected fetch in UI tests: ${url}`))
    })

    const { result, rerender } = renderHook(
      ({ versionId }: { versionId: number }) => useBibleVersionAbbreviation(versionId),
      { wrapper: wrapper(), initialProps: { versionId: 111 } },
    )

    await waitFor(() => {
      expect(result.current.abbreviation).toBe('NIV')
    })
    rerender({ versionId: 128 })
    await waitFor(() => {
      expect(result.current.abbreviation).toBe('NVI')
    })

    rerender({ versionId: 111 })
    expect(shown(result.current)).toEqual({ abbreviation: 'NIV', languageId: 'en', isLoading: false, error: null })
    await waitFor(() => {
      expect(result.current.abbreviation).toBe('NIV')
    })
  })

  it('does not pair a new short name with the last version language', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/111')) {
        return versionResponse('NIV', 'en')
      }
      if (isVersionUrl(url) && url.includes('/128')) {
        return versionBodyResponse({ abbreviation: 'NVI' })
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error(`unexpected fetch in UI tests: ${url}`))
    })

    const { result, rerender } = renderHook(
      ({ versionId }: { versionId: number }) => useBibleVersionAbbreviation(versionId),
      { wrapper: wrapper(), initialProps: { versionId: 111 } },
    )

    await waitFor(() => {
      expect(result.current.languageId).toBe('en')
    })

    rerender({ versionId: 128 })
    await waitFor(() => {
      expect(shown(result.current)).toEqual({ abbreviation: 'NVI', languageId: null, isLoading: false, error: null })
    })

    // The cache has to agree with the live lookup: same version, same pair.
    rerender({ versionId: 111 })
    await waitFor(() => {
      expect(result.current.abbreviation).toBe('NIV')
    })
    rerender({ versionId: 128 })
    expect(shown(result.current)).toEqual({ abbreviation: 'NVI', languageId: null, isLoading: false, error: null })
  })

  it('does not fetch when disabled', () => {
    const { result } = renderHook(() => useBibleVersionAbbreviation(111, { enabled: false }), {
      wrapper: wrapper(),
    })

    expect(shown(result.current)).toEqual({ abbreviation: null, languageId: null, isLoading: false, error: null })
    expect(fetchMock.mock.calls.some(([input]) => isVersionUrl(urlFromFetchInput(input)))).toBe(
      false,
    )
  })

  it('hydrates from cache when a request finishes after the hook is disabled', async () => {
    let resolveVersion!: (value: Response) => void
    const pending = new Promise<Response>((resolve) => {
      resolveVersion = resolve
    })
    let versionCalls = 0

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/111')) {
        versionCalls += 1
        return pending
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error(`unexpected fetch in UI tests: ${url}`))
    })

    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) => useBibleVersionAbbreviation(111, { enabled }),
      { wrapper: wrapper(), initialProps: { enabled: true } },
    )

    await waitFor(() => {
      expect(versionCalls).toBe(1)
    })
    rerender({ enabled: false })

    await act(async () => {
      resolveVersion(
        new Response(JSON.stringify({ abbreviation: 'NIV', language_tag: 'en' }), {
          status: 200,
          headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' },
        }),
      )
      await pending
    })

    rerender({ enabled: true })
    await waitFor(() => {
      expect(shown(result.current)).toEqual({ abbreviation: 'NIV', languageId: 'en', isLoading: false, error: null })
    })
    expect(versionCalls).toBe(1)
  })

  it('stays null when the lookup fails', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error('network down'))
    })

    const { result } = renderHook(() => useBibleVersionAbbreviation(3034), { wrapper: wrapper() })

    expect(shown(result.current)).toEqual({ abbreviation: null, languageId: null, isLoading: true, error: null })
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })
    expect(shown(result.current)).toEqual({
      abbreviation: null,
      languageId: null,
      isLoading: false,
      error: 'offline',
    })
  })

  it('loads the version after a failed lookup is retried', async () => {
    let fail = true
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/3034')) {
        if (fail) {
          return Promise.reject(new Error('network down'))
        }
        return versionResponse('BSB', 'en')
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error(`unexpected fetch in UI tests: ${url}`))
    })

    const { result } = renderHook(() => useBibleVersionAbbreviation(3034), { wrapper: wrapper() })

    await waitFor(() => {
      expect(result.current.error).toBe('offline')
    })

    fail = false
    act(() => {
      result.current.retry()
    })

    await waitFor(() => {
      expect(shown(result.current)).toEqual({
        abbreviation: 'BSB',
        languageId: 'en',
        isLoading: false,
        error: null,
      })
    })
  })

  it('treats language_tag without abbreviation as a settled success and caches it', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/111')) {
        return versionBodyResponse({ language_tag: 'en' })
      }
      if (isVersionUrl(url) && url.includes('/128')) {
        return versionResponse('NVI', 'es')
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error(`unexpected fetch in UI tests: ${url}`))
    })

    const { result, rerender } = renderHook(
      ({ versionId }: { versionId: number }) => useBibleVersionAbbreviation(versionId),
      { wrapper: wrapper(), initialProps: { versionId: 111 } },
    )

    await waitFor(() => {
      expect(shown(result.current)).toEqual({ abbreviation: null, languageId: 'en', isLoading: false, error: null })
    })

    rerender({ versionId: 128 })
    await waitFor(() => {
      expect(shown(result.current)).toEqual({ abbreviation: 'NVI', languageId: 'es', isLoading: false, error: null })
    })
    rerender({ versionId: 111 })
    expect(shown(result.current)).toEqual({ abbreviation: null, languageId: 'en', isLoading: false, error: null })
    await waitFor(() => {
      expect(shown(result.current)).toEqual({ abbreviation: null, languageId: 'en', isLoading: false, error: null })
    })
  })

  it('caches an empty 200 as a settled miss', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/111')) {
        return versionBodyResponse({})
      }
      if (isVersionUrl(url) && url.includes('/128')) {
        return versionResponse('NVI', 'es')
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error(`unexpected fetch in UI tests: ${url}`))
    })

    const { result, rerender } = renderHook(
      ({ versionId }: { versionId: number }) => useBibleVersionAbbreviation(versionId),
      { wrapper: wrapper(), initialProps: { versionId: 111 } },
    )

    await waitFor(() => {
      expect(shown(result.current)).toEqual({ abbreviation: null, languageId: null, isLoading: false, error: null })
    })

    rerender({ versionId: 128 })
    await waitFor(() => {
      expect(shown(result.current)).toEqual({ abbreviation: 'NVI', languageId: 'es', isLoading: false, error: null })
    })
    rerender({ versionId: 111 })
    expect(shown(result.current)).toEqual({ abbreviation: null, languageId: null, isLoading: false, error: null })
    await waitFor(() => {
      expect(shown(result.current)).toEqual({ abbreviation: null, languageId: null, isLoading: false, error: null })
    })
  })

  it('rejoins an in-flight version lookup instead of starting a second request', async () => {
    let resolveFirst!: (value: Response) => void
    const first = new Promise<Response>((resolve) => {
      resolveFirst = resolve
    })
    let versionCalls = 0

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/111')) {
        versionCalls += 1
        return first
      }
      if (isVersionUrl(url) && url.includes('/128')) {
        return versionResponse('NVI', 'es')
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error(`unexpected fetch in UI tests: ${url}`))
    })

    const { result, rerender } = renderHook(
      ({ versionId }: { versionId: number }) => useBibleVersionAbbreviation(versionId),
      { wrapper: wrapper(), initialProps: { versionId: 111 } },
    )

    await waitFor(() => {
      expect(versionCalls).toBe(1)
    })
    rerender({ versionId: 128 })
    await waitFor(() => {
      expect(result.current.abbreviation).toBe('NVI')
    })
    rerender({ versionId: 111 })
    await waitFor(() => {
      expect(versionCalls).toBe(1)
      expect(result.current.isLoading).toBe(true)
    })

    await act(async () => {
      resolveFirst(
        new Response(JSON.stringify({ abbreviation: 'NIV', language_tag: 'en' }), {
          status: 200,
          headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' },
        }),
      )
      await first
    })
    await waitFor(() => {
      expect(result.current.abbreviation).toBe('NIV')
    })

    rerender({ versionId: 128 })
    await waitFor(() => {
      expect(result.current.abbreviation).toBe('NVI')
    })
    rerender({ versionId: 111 })
    expect(result.current.abbreviation).toBe('NIV')
    expect(versionCalls).toBe(1)
  })

  it('shares one in-flight lookup across hooks in the same provider', async () => {
    let resolveVersion!: (value: Response) => void
    const pending = new Promise<Response>((resolve) => {
      resolveVersion = resolve
    })
    let versionCalls = 0

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/111')) {
        versionCalls += 1
        return pending
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error(`unexpected fetch in UI tests: ${url}`))
    })

    const { result } = renderHook(
      () => ({
        first: useBibleVersionAbbreviation(111),
        second: useBibleVersionAbbreviation(111),
      }),
      { wrapper: wrapper() },
    )

    await waitFor(() => {
      expect(versionCalls).toBe(1)
    })
    expect(result.current.first.isLoading).toBe(true)
    expect(result.current.second.isLoading).toBe(true)

    await act(async () => {
      resolveVersion(
        new Response(JSON.stringify({ abbreviation: 'NIV', language_tag: 'en' }), {
          status: 200,
          headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' },
        }),
      )
      await pending
    })
    await waitFor(() => {
      expect(shown(result.current.first).abbreviation).toBe('NIV')
      expect(shown(result.current.second).abbreviation).toBe('NIV')
    })
    expect(versionCalls).toBe(1)
  })

  it('refetches a shared failure when both hooks retry', async () => {
    let fail = true
    let versionCalls = 0

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/3034')) {
        versionCalls += 1
        if (fail) {
          return Promise.reject(new Error('network down'))
        }
        return versionResponse('BSB', 'en')
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error(`unexpected fetch in UI tests: ${url}`))
    })

    const { result } = renderHook(
      () => ({
        first: useBibleVersionAbbreviation(3034),
        second: useBibleVersionAbbreviation(3034),
      }),
      { wrapper: wrapper() },
    )

    await waitFor(() => {
      expect(result.current.first.error).toBe('offline')
      expect(result.current.second.error).toBe('offline')
    })
    expect(versionCalls).toBe(1)

    fail = false
    act(() => {
      result.current.first.retry()
      result.current.second.retry()
    })

    await waitFor(() => {
      expect(shown(result.current.first)).toEqual({
        abbreviation: 'BSB',
        languageId: 'en',
        isLoading: false,
        error: null,
      })
      expect(shown(result.current.second)).toEqual({
        abbreviation: 'BSB',
        languageId: 'en',
        isLoading: false,
        error: null,
      })
    })
    expect(versionCalls).toBe(2)
  })

  it('asks Core again when a no-store lookup unmounts', async () => {
    let abbreviation = 'OLD'
    let versionCalls = 0
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/111')) {
        versionCalls += 1
        return Promise.resolve(
          new Response(JSON.stringify({ abbreviation, language_tag: 'en' }), {
            status: 200,
            headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
          }),
        )
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error(`unexpected fetch in UI tests: ${url}`))
    })

    let shownAbbreviation: string | null = null
    function Lookup() {
      const value = useBibleVersionAbbreviation(111)
      shownAbbreviation = value.abbreviation
      return null
    }
    function Fixture({ show }: { show: boolean }) {
      if (!show) {
        return null
      }
      return <Lookup />
    }

    const { rerender } = render(<Fixture show />, { wrapper: wrapper() })
    await waitFor(() => {
      expect(shownAbbreviation).toBe('OLD')
    })
    expect(versionCalls).toBe(1)

    rerender(<Fixture show={false} />)
    abbreviation = 'NEW'
    rerender(<Fixture show />)
    await waitFor(() => {
      expect(shownAbbreviation).toBe('NEW')
    })
    expect(versionCalls).toBe(2)
  })

  it('loads again when the provider API host changes', async () => {
    let abbreviation = 'OLD'
    let versionCalls = 0
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/111')) {
        versionCalls += 1
        return Promise.resolve(
          new Response(JSON.stringify({ abbreviation, language_tag: 'en' }), {
            status: 200,
            headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
          }),
        )
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error(`unexpected fetch in UI tests: ${url}`))
    })

    let shownAbbreviation: string | null = null
    function Lookup() {
      const value = useBibleVersionAbbreviation(111)
      shownAbbreviation = value.abbreviation
      return null
    }
    function Host({ apiHost }: { apiHost: string }) {
      return (
        <CoreYouVersionProvider appKey="test-key" apiHost={apiHost} hookOverrides={defaultHookOverrides}>
          <Lookup />
        </CoreYouVersionProvider>
      )
    }

    const { rerender } = render(<Host apiHost="api-old.test" />)
    await waitFor(() => {
      expect(shownAbbreviation).toBe('OLD')
    })
    expect(versionCalls).toBe(1)

    abbreviation = 'NEW'
    rerender(<Host apiHost="api-new.test" />)
    await waitFor(() => {
      expect(shownAbbreviation).toBe('NEW')
    })
    expect(versionCalls).toBe(2)
  })

  it('keeps a fresh Core entry when a card remounts', async () => {
    let versionCalls = 0
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/111')) {
        versionCalls += 1
        return versionResponse('NIV', 'en')
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error(`unexpected fetch in UI tests: ${url}`))
    })

    let shownAbbreviation: string | null = null
    let shownLoading = true
    function Lookup() {
      const value = useBibleVersionAbbreviation(111)
      shownAbbreviation = value.abbreviation
      shownLoading = value.isLoading
      return null
    }
    function Fixture({ show }: { show: boolean }) {
      if (!show) {
        return null
      }
      return <Lookup />
    }

    const { rerender } = render(<Fixture show />, { wrapper: wrapper() })
    await waitFor(() => {
      expect(shownAbbreviation).toBe('NIV')
    })
    expect(versionCalls).toBe(1)

    rerender(<Fixture show={false} />)
    rerender(<Fixture show />)
    await waitFor(() => {
      expect(shownAbbreviation).toBe('NIV')
      expect(shownLoading).toBe(false)
    })
    expect(versionCalls).toBe(1)
  })

  it('does not share a lookup across providers', async () => {
    let versionCalls = 0
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = urlFromFetchInput(input)
      if (isVersionUrl(url) && url.includes('/111')) {
        versionCalls += 1
        return versionResponse('NIV', 'en')
      }
      if (url.includes('/v1/fonts/')) {
        return fontResponse()
      }
      return Promise.reject(new Error(`unexpected fetch in UI tests: ${url}`))
    })

    renderHook(() => useBibleVersionAbbreviation(111), { wrapper: wrapper() })
    renderHook(() => useBibleVersionAbbreviation(111), { wrapper: wrapper() })

    await waitFor(() => {
      expect(versionCalls).toBe(2)
    })
  })
})
