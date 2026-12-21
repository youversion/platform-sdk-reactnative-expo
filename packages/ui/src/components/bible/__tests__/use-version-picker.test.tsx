import { act, renderHook } from '@testing-library/react-native'

import type { VersionPickerVersion } from '../../../native/bible-version-picker-api'
import { clearVersionPickerMemoryCache } from '../../../native/version-picker-catalog-cache'
import { useRecentBibleVersionsStore } from '../../../stores/recent-bible-versions-store'
import { youVersionProviderWrapper } from '../../../test-utils/youversion-provider-wrapper'
import { useVersionPicker } from '../use-version-picker'

const wrapper = youVersionProviderWrapper('light', 'en')

type PickerProps = {
  versionId: number
  selectedLanguageId?: string
  onSelect?: (versionId: number) => void | Promise<void>
}

const KING_JAMES: VersionPickerVersion = {
  id: 111,
  title: 'King James Version',
  localizedTitle: 'King James Version',
  abbreviation: 'KJV',
  localizedAbbreviation: 'KJV',
  languageTag: 'en',
}

function json(body: string): Promise<Response> {
  return Promise.resolve(
    new Response(body, {
      status: 200,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    }),
  )
}

function installCatalogFetch() {
  jest.spyOn(global, 'fetch').mockImplementation((input) => {
    const url = String(input)
    const parsed = new URL(url)
    if (parsed.pathname === '/v1/languages') {
      return json(
        JSON.stringify({
          data: [
            { id: 'en', display_names: { en: 'English' } },
            { id: 'es', display_names: { en: 'Spanish' } },
            { id: 'fr', display_names: { en: 'French' } },
          ],
        }),
      )
    }
    if (parsed.pathname === '/v1/bibles') {
      const ranges = parsed.searchParams.getAll('language_ranges[]')
      if (ranges.includes('es')) {
        return json(
          JSON.stringify({
            data: [
              {
                id: 128,
                language_tag: 'es',
                localized_title: 'Reina Valera',
                localized_abbreviation: 'RVR',
              },
            ],
          }),
        )
      }
      if (ranges.includes('fr')) {
        return json(
          JSON.stringify({
            data: [
              {
                id: 133,
                language_tag: 'fr',
                localized_title: 'Louis Segond',
                localized_abbreviation: 'LSG',
              },
            ],
          }),
        )
      }
      return json(
        JSON.stringify({
          data: [
            {
              id: 3034,
              language_tag: 'en',
              localized_title: 'Berean Standard Bible',
              localized_abbreviation: 'BSB',
            },
            {
              id: 111,
              language_tag: 'en',
              localized_title: 'King James Version',
              localized_abbreviation: 'KJV',
            },
          ],
        }),
      )
    }
    if (/\/v1\/bibles\/\d+$/.test(parsed.pathname)) {
      return json(JSON.stringify({ language_tag: 'en', abbreviation: 'BSB' }))
    }
    if (url.includes('/v1/fonts/')) {
      return json(
        JSON.stringify({ id: 1, slug: 'untitled-serif', family: 'Untitled Serif', variants: [] }),
      )
    }
    return Promise.reject(new Error(`unexpected fetch: ${url}`))
  })
}

function renderPicker(initialProps: PickerProps) {
  return renderHook((props: PickerProps) => useVersionPicker(props), {
    wrapper,
    initialProps,
  })
}

/** Catalog and version requests resolve on later turns. Flush them inside act. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setImmediate(resolve))
    await new Promise((resolve) => setImmediate(resolve))
    await new Promise((resolve) => setImmediate(resolve))
  })
}

describe('useVersionPicker selection', () => {
  beforeEach(() => {
    clearVersionPickerMemoryCache()
    useRecentBibleVersionsStore.setState({ versionIds: [] })
    installCatalogFetch()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('follows a new version prop before the user picks', async () => {
    const { result, rerender } = renderPicker({ versionId: 3034, selectedLanguageId: 'en' })

    await settle()
    expect(result.current.loadState.status).toBe('ready')
    expect(result.current.selectedVersionId).toBe(3034)

    rerender({ versionId: 111, selectedLanguageId: 'en' })
    await settle()

    expect(result.current.selectedVersionId).toBe(111)
  })

  it('keeps a version the user picked when the version prop changes', async () => {
    const onSelect = jest.fn(async () => undefined)
    const { result, rerender } = renderPicker({
      versionId: 3034,
      selectedLanguageId: 'en',
      onSelect,
    })

    await settle()
    expect(result.current.loadState.status).toBe('ready')

    await act(async () => {
      expect(await result.current.selectVersion(KING_JAMES)).toBe(true)
    })
    expect(result.current.selectedVersionId).toBe(111)

    rerender({ versionId: 206, selectedLanguageId: 'en', onSelect })
    await settle()

    expect(result.current.selectedVersionId).toBe(111)
    expect(onSelect).toHaveBeenCalledWith(111)
  })

  it('follows a new language prop before the user picks', async () => {
    const { result, rerender } = renderPicker({ versionId: 3034, selectedLanguageId: 'en' })

    await settle()
    expect(result.current.selectedLanguageId).toBe('en')
    expect(result.current.filteredVersions.map((version) => version.id)).toContain(111)

    rerender({ versionId: 3034, selectedLanguageId: 'es' })
    await settle()

    expect(result.current.selectedLanguageId).toBe('es')
    expect(result.current.filteredVersions.map((version) => version.id)).toEqual([128])
  })

  it('keeps a language the user picked when the language prop changes', async () => {
    const { result, rerender } = renderPicker({ versionId: 3034, selectedLanguageId: 'en' })

    await settle()
    expect(result.current.loadState.status).toBe('ready')

    act(() => {
      result.current.selectLanguage('es')
    })
    await settle()
    expect(result.current.selectedLanguageId).toBe('es')
    expect(result.current.filteredVersions.map((version) => version.id)).toEqual([128])

    rerender({ versionId: 3034, selectedLanguageId: 'fr' })
    await settle()
    expect(result.current.loadState.status).toBe('ready')

    expect(result.current.selectedLanguageId).toBe('es')
    expect(result.current.filteredVersions.map((version) => version.id)).toEqual([128])
  })
})
