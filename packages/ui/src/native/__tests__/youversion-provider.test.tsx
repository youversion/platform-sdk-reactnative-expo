import { act, render, waitFor } from '@testing-library/react-native'
import { useYouVersion } from '@youversion/platform-react-native-expo-core'
import * as Font from 'expo-font'
import * as Localization from 'expo-localization'
import type { Locale } from 'expo-localization'
import { Text } from 'react-native'

import { useLocale } from '../../i18n/locale-context'
import { SDK_POPOVER_HOST_NAME } from '../../lib/sdk-portal-hosts'
import { defaultHookOverrides } from '../../test-utils/default-hook-overrides'
import type { UntitledSerifFont } from '../../theme/fonts'
import {
  bundledSans,
  bundledSansItalic,
  bundledSerif,
  untitledSerifFallback,
  useSansItalicReady,
  useSerifFamily,
} from '../../theme/use-fonts'
import { YouVersionProvider } from '../youversion-provider'

const UNTITLED_SERIF_TTF_URI = 'https://cdn.youversion.com/test-fixtures/regular.ttf'

const UNTITLED_SERIF_PAYLOAD = {
  id: 1,
  slug: 'untitled-serif',
  family: 'Untitled Serif',
  variants: [
    {
      weight: 400,
      style: 'normal',
      sources: [{ format: 'ttf', url: UNTITLED_SERIF_TTF_URI }],
    },
  ],
}

const WOFF2_ONLY_PAYLOAD = {
  id: 1,
  slug: 'untitled-serif',
  family: 'Untitled Serif',
  variants: [
    {
      weight: 400,
      style: 'normal',
      sources: [
        {
          format: 'woff2',
          url: 'https://cdn.youversion.com/test-fixtures/regular.woff2',
        },
      ],
    },
  ],
}

const mockFetch: jest.MockedFunction<typeof fetch> = jest.fn()

function deviceLocale(languageTag: string, languageCode: string): Locale {
  return {
    languageTag,
    languageCode,
    languageScriptCode: null,
    regionCode: null,
    languageRegionCode: null,
    currencyCode: null,
    currencySymbol: null,
    languageCurrencyCode: null,
    languageCurrencySymbol: null,
    decimalSeparator: '.',
    digitGroupingSeparator: ',',
    textDirection: 'ltr',
    measurementSystem: null,
    temperatureUnit: null,
  }
}

let latestCoreContext: ReturnType<typeof useYouVersion> | null = null

function LocaleProbe() {
  const { lng, i18n } = useLocale()
  return (
    <>
      <Text testID="locale-lng">{lng}</Text>
      <Text testID="i18n-language">{i18n.language}</Text>
    </>
  )
}

function ContextProbe() {
  latestCoreContext = useYouVersion()
  return <LocaleProbe />
}

function SerifFamilyProbe() {
  return <Text testID="serif-family">{useSerifFamily()}</Text>
}

function SansItalicReadyProbe() {
  return <Text testID="sans-italic-ready">{String(useSansItalicReady())}</Text>
}

type FontsApiJson = UntitledSerifFont | { error: string } | { id: number }

function jsonResponse(body: FontsApiJson, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function stubFontsFetch(): void {
  mockFetch.mockReset()
  mockFetch.mockResolvedValue(jsonResponse(UNTITLED_SERIF_PAYLOAD))
  global.fetch = mockFetch
  jest.mocked(Font.isLoaded).mockReturnValue(true)
  jest.mocked(Font.loadAsync).mockReset()
  jest.mocked(Font.loadAsync).mockResolvedValue(undefined)
}

async function waitForFontMaps(count = 3): Promise<unknown[]> {
  await waitFor(() => {
    expect(jest.mocked(Font.loadAsync).mock.calls.length).toBeGreaterThanOrEqual(count)
  })
  return jest.mocked(Font.loadAsync).mock.calls.map((call) => call[0])
}

describe('YouVersionProvider locale', () => {
  beforeEach(() => {
    latestCoreContext = null
    stubFontsFetch()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  // `xx` is not a real language code, so it stays unbundled as locales are synced.
  it('falls back to en when locale prop is omitted and device locale is unsupported', () => {
    jest.spyOn(Localization, 'useLocales').mockReturnValue([deviceLocale('xx-XX', 'xx')])

    const { getByTestId } = render(
      <YouVersionProvider appKey="test-key" hookOverrides={defaultHookOverrides}>
        <LocaleProbe />
      </YouVersionProvider>,
    )

    expect(getByTestId('locale-lng').children).toContain('en')
    expect(getByTestId('i18n-language').children).toContain('en')
  })

  it('passes the locale prop through locale context as lng', () => {
    const { getByTestId } = render(
      <YouVersionProvider appKey="test-key" locale="en" hookOverrides={defaultHookOverrides}>
        <LocaleProbe />
      </YouVersionProvider>,
    )

    expect(getByTestId('locale-lng').children).toContain('en')
  })

  it('initializes i18n with resolved lng on first render', () => {
    const { getByTestId } = render(
      <YouVersionProvider appKey="test-key" locale="en" hookOverrides={defaultHookOverrides}>
        <LocaleProbe />
      </YouVersionProvider>,
    )

    expect(getByTestId('i18n-language').children).toContain('en')
  })

  it('forwards version filter lists to core YouVersionProvider', () => {
    render(
      <YouVersionProvider
        appKey="test-key"
        permittedVersionIds={[111]}
        excludedVersionIds={[3034]}
        permittedLanguageTags={['en']}
        hookOverrides={defaultHookOverrides}
      >
        <ContextProbe />
      </YouVersionProvider>,
    )

    expect(latestCoreContext).toEqual(
      expect.objectContaining({
        appKey: 'test-key',
        permittedVersionIds: [111],
        excludedVersionIds: [3034],
        permittedLanguageTags: ['en'],
      }),
    )
  })

  it('forwards empty version filter arrays to core without coercing to undefined', () => {
    render(
      <YouVersionProvider
        appKey="test-key"
        permittedVersionIds={[]}
        excludedVersionIds={[]}
        permittedLanguageTags={[]}
        hookOverrides={defaultHookOverrides}
      >
        <ContextProbe />
      </YouVersionProvider>,
    )

    expect(latestCoreContext?.permittedVersionIds).toEqual([])
    expect(latestCoreContext?.excludedVersionIds).toEqual([])
    expect(latestCoreContext?.permittedLanguageTags).toEqual([])
  })
})

describe('YouVersionProvider brand fonts', () => {
  beforeEach(() => {
    stubFontsFetch()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('holds children until Inter registers, then fetches Untitled Serif with the app key', async () => {
    const registered = new Map<string, unknown>()
    jest.mocked(Font.isLoaded).mockImplementation((face: string) => registered.has(face))
    jest
      .mocked(Font.unloadAsync)
      .mockRejectedValue(new Error('unloadAsync is unavailable on native'))
    let resolveSans: () => void = () => {}
    jest.mocked(Font.loadAsync).mockImplementation((map) => {
      if (map === bundledSans) {
        return new Promise<void>((resolve) => {
          resolveSans = resolve
        })
      }
      for (const [face, source] of Object.entries(map)) {
        if (!registered.has(face)) {
          registered.set(face, source)
        }
      }
      return Promise.resolve()
    })

    const { queryByTestId, getByTestId } = render(
      <YouVersionProvider appKey="test-key" hookOverrides={defaultHookOverrides}>
        <LocaleProbe />
      </YouVersionProvider>,
    )

    expect(queryByTestId('locale-lng')).toBeNull()

    await act(async () => {
      resolveSans()
    })

    expect(getByTestId('locale-lng')).toBeTruthy()

    const maps = await waitForFontMaps(3)
    expect(maps[0]).toEqual(bundledSans)
    expect(maps).toContainEqual(bundledSansItalic)
    expect(maps.find((map) => map !== bundledSans && map !== bundledSansItalic)).toEqual({
      ...untitledSerifFallback,
      'Untitled Serif': { uri: UNTITLED_SERIF_TTF_URI },
    })
    expect(registered.get('Untitled Serif')).toEqual({ uri: UNTITLED_SERIF_TTF_URI })
    expect(jest.mocked(Font.unloadAsync)).not.toHaveBeenCalled()

    const firstCall = mockFetch.mock.calls[0]
    if (firstCall === undefined) {
      throw new Error('expected fetch to have been called')
    }
    const [url, init] = firstCall
    expect(url).toBe('https://api.youversion.com/v1/fonts/1')
    expect(String(url)).not.toContain('app_key')
    expect(new Headers(init?.headers).get('X-YVP-App-Key')).toBe('test-key')
    expect(new Headers(init?.headers).get('Accept')).toBe('application/json')
  })

  it('does not fetch Untitled Serif when the app key is whitespace', async () => {
    render(
      <YouVersionProvider appKey="   " hookOverrides={defaultHookOverrides}>
        <LocaleProbe />
      </YouVersionProvider>,
    )

    const maps = await waitForFontMaps()
    expect(mockFetch).not.toHaveBeenCalled()
    expect(maps[0]).toEqual(bundledSans)
    expect(maps).toContainEqual(bundledSansItalic)
    expect(maps.find((map) => map !== bundledSans && map !== bundledSansItalic)).toEqual(
      bundledSerif,
    )
  })

  it('fills omitted Untitled Serif faces with Source Serif 4', async () => {
    mockFetch.mockResolvedValue(
      jsonResponse({
        id: 1,
        slug: 'untitled-serif',
        family: 'Untitled Serif',
        variants: [
          {
            weight: 400,
            style: 'normal',
            sources: [{ format: 'ttf', url: UNTITLED_SERIF_TTF_URI }],
          },
          {
            weight: 700,
            style: 'normal',
            sources: [{ format: 'ttf', url: 'https://cdn.youversion.com/test-fixtures/bold.ttf' }],
          },
        ],
      }),
    )

    render(
      <YouVersionProvider appKey="test-key" hookOverrides={defaultHookOverrides}>
        <LocaleProbe />
      </YouVersionProvider>,
    )

    const maps = await waitForFontMaps(3)
    expect(maps.find((map) => map !== bundledSans && map !== bundledSansItalic)).toEqual({
      ...untitledSerifFallback,
      'Untitled Serif': { uri: UNTITLED_SERIF_TTF_URI },
      'Untitled Serif_bold': { uri: 'https://cdn.youversion.com/test-fixtures/bold.ttf' },
    })
  })

  it('loads Source Serif 4 under its own names when the payload has no TTF', async () => {
    mockFetch.mockResolvedValue(jsonResponse(WOFF2_ONLY_PAYLOAD))

    render(
      <YouVersionProvider appKey="test-key" hookOverrides={defaultHookOverrides}>
        <LocaleProbe />
      </YouVersionProvider>,
    )

    const maps = await waitForFontMaps()
    expect(mockFetch).toHaveBeenCalled()
    expect(maps[0]).toEqual(bundledSans)
    expect(maps).toContainEqual(bundledSansItalic)
    expect(maps.find((map) => map !== bundledSans && map !== bundledSansItalic)).toEqual(
      bundledSerif,
    )
  })

  it('loads Source Serif 4 under its own names when the Fonts API is not ok', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    mockFetch.mockResolvedValue(jsonResponse({ error: 'unauthorized' }, 401))

    render(
      <YouVersionProvider appKey="test-key" hookOverrides={defaultHookOverrides}>
        <LocaleProbe />
      </YouVersionProvider>,
    )

    const maps = await waitForFontMaps()
    expect(maps[0]).toEqual(bundledSans)
    expect(maps).toContainEqual(bundledSansItalic)
    expect(maps.find((map) => map !== bundledSans && map !== bundledSansItalic)).toEqual(
      bundledSerif,
    )
  })

  it('loads Source Serif 4 under its own names when the Fonts API payload does not match', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    mockFetch.mockResolvedValue(jsonResponse({ id: 1 }))

    render(
      <YouVersionProvider appKey="test-key" hookOverrides={defaultHookOverrides}>
        <LocaleProbe />
      </YouVersionProvider>,
    )

    const maps = await waitForFontMaps()
    expect(maps[0]).toEqual(bundledSans)
    expect(maps).toContainEqual(bundledSansItalic)
    expect(maps.find((map) => map !== bundledSans && map !== bundledSansItalic)).toEqual(
      bundledSerif,
    )
  })

  it('registers the API faces when a later request succeeds after a failed one', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const registered = new Map<string, unknown>()
    jest.mocked(Font.isLoaded).mockImplementation((face: string) => registered.has(face))
    jest.mocked(Font.loadAsync).mockImplementation((map) => {
      for (const [face, source] of Object.entries(map)) {
        if (!registered.has(face)) {
          registered.set(face, source)
        }
      }
      return Promise.resolve()
    })
    mockFetch.mockImplementation(async (_url, init) => {
      if (new Headers(init?.headers).get('X-YVP-App-Key') === 'offline-key') {
        return jsonResponse({ error: 'unavailable' }, 503)
      }
      return jsonResponse(UNTITLED_SERIF_PAYLOAD)
    })

    const { getByTestId, rerender } = render(
      <YouVersionProvider appKey="offline-key" hookOverrides={defaultHookOverrides}>
        <SerifFamilyProbe />
      </YouVersionProvider>,
    )

    await waitFor(() => {
      expect(getByTestId('serif-family').props.children).toBe('Source Serif 4')
    })
    expect(registered.has('Untitled Serif')).toBe(false)

    rerender(
      <YouVersionProvider appKey="test-key" hookOverrides={defaultHookOverrides}>
        <SerifFamilyProbe />
      </YouVersionProvider>,
    )

    await waitFor(() => {
      expect(getByTestId('serif-family').props.children).toBe('Untitled Serif')
    })
    expect(registered.get('Untitled Serif')).toEqual({ uri: UNTITLED_SERIF_TTF_URI })
  })

  it('keeps Source Serif 4 when one Untitled Serif face fails to load', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const registered = new Map<string, unknown>()
    jest.mocked(Font.isLoaded).mockImplementation((face: string) => registered.has(face))
    jest.mocked(Font.loadAsync).mockImplementation((map) => {
      for (const [face, source] of Object.entries(map)) {
        if (face !== 'Untitled Serif_bold' && !registered.has(face)) {
          registered.set(face, source)
        }
      }
      if (Object.keys(map).includes('Untitled Serif_bold')) {
        return Promise.reject(new Error('bold.ttf failed to download'))
      }
      return Promise.resolve()
    })
    mockFetch.mockResolvedValue(
      jsonResponse({
        id: 1,
        slug: 'untitled-serif',
        family: 'Untitled Serif',
        variants: [
          {
            weight: 400,
            style: 'normal',
            sources: [{ format: 'ttf', url: UNTITLED_SERIF_TTF_URI }],
          },
          {
            weight: 700,
            style: 'normal',
            sources: [{ format: 'ttf', url: 'https://cdn.youversion.com/test-fixtures/bold.ttf' }],
          },
        ],
      }),
    )

    const { getByTestId } = render(
      <YouVersionProvider appKey="test-key" hookOverrides={defaultHookOverrides}>
        <SerifFamilyProbe />
      </YouVersionProvider>,
    )

    await waitFor(() => {
      expect(getByTestId('serif-family').props.children).toBe('Source Serif 4')
    })
    expect(registered.get('Untitled Serif')).toEqual({ uri: UNTITLED_SERIF_TTF_URI })
    expect(registered.has('Untitled Serif_bold')).toBe(false)
    expect(registered.get('Source Serif 4_bold')).toBe(bundledSerif['Source Serif 4_bold'])
  })

  it('still shows children when Inter italic faces fail to load', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.mocked(Font.loadAsync).mockImplementation((map) => {
      if (map === bundledSansItalic) {
        return Promise.reject(new Error('italic.ttf failed to download'))
      }
      return Promise.resolve()
    })

    const { getByTestId } = render(
      <YouVersionProvider appKey="test-key" hookOverrides={defaultHookOverrides}>
        <LocaleProbe />
      </YouVersionProvider>,
    )

    await waitFor(() => {
      expect(getByTestId('locale-lng')).toBeTruthy()
    })
    const maps = await waitForFontMaps(3)
    expect(maps).toContainEqual(bundledSans)
    expect(maps).toContainEqual(bundledSansItalic)
  })

  it('shows children when upright Inter registers, even if italics are still loading', async () => {
    const registered = new Map<string, unknown>()
    jest.mocked(Font.isLoaded).mockImplementation((face: string) => registered.has(face))
    let resolveItalic: () => void = () => {}
    jest.mocked(Font.loadAsync).mockImplementation((map) => {
      if (map === bundledSansItalic) {
        return new Promise<void>((resolve) => {
          resolveItalic = () => {
            for (const [face, source] of Object.entries(map)) {
              if (!registered.has(face)) {
                registered.set(face, source)
              }
            }
            resolve()
          }
        })
      }
      for (const [face, source] of Object.entries(map)) {
        if (!registered.has(face)) {
          registered.set(face, source)
        }
      }
      return Promise.resolve()
    })

    const { getByTestId } = render(
      <YouVersionProvider appKey="test-key" hookOverrides={defaultHookOverrides}>
        <SansItalicReadyProbe />
      </YouVersionProvider>,
    )

    await waitFor(() => {
      expect(getByTestId('sans-italic-ready').props.children).toBe('false')
    })

    await act(async () => {
      resolveItalic()
    })

    await waitFor(() => {
      expect(getByTestId('sans-italic-ready').props.children).toBe('true')
    })
  })

  it('updates italic readiness when a later font retry registers Inter italics', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const registered = new Map<string, unknown>()
    jest.mocked(Font.isLoaded).mockImplementation((face: string) => registered.has(face))
    let italicShouldFail = true
    jest.mocked(Font.loadAsync).mockImplementation((map) => {
      if (map === bundledSansItalic && italicShouldFail) {
        return Promise.reject(new Error('italic.ttf failed to download'))
      }
      for (const [face, source] of Object.entries(map)) {
        if (!registered.has(face)) {
          registered.set(face, source)
        }
      }
      return Promise.resolve()
    })

    const { getByTestId, rerender } = render(
      <YouVersionProvider appKey="test-key" hookOverrides={defaultHookOverrides}>
        <SansItalicReadyProbe />
      </YouVersionProvider>,
    )

    await waitFor(() => {
      expect(getByTestId('sans-italic-ready').props.children).toBe('false')
    })

    italicShouldFail = false
    rerender(
      <YouVersionProvider appKey="retry-key" hookOverrides={defaultHookOverrides}>
        <SansItalicReadyProbe />
      </YouVersionProvider>,
    )

    await waitFor(() => {
      expect(getByTestId('sans-italic-ready').props.children).toBe('true')
    })
    expect(registered.has('Inter_italic')).toBe(true)
  })
})

describe('YouVersionProvider portal host', () => {
  beforeEach(() => {
    stubFontsFetch()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('mounts the named popover host and not an unnamed default', () => {
    const { getByTestId, queryByTestId } = render(
      <YouVersionProvider appKey="test-key" hookOverrides={defaultHookOverrides}>
        <LocaleProbe />
      </YouVersionProvider>,
    )

    expect(getByTestId(`portal-host-${SDK_POPOVER_HOST_NAME}`)).toBeTruthy()
    expect(queryByTestId('portal-host-default')).toBeNull()
  })
})
