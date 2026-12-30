import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react-native'
import type { FootnoteData, VerseOfTheDayShareData } from '../../types/bible-ui-types'
import type { ReactNode } from 'react'
import type { ReactTestInstance } from 'react-test-renderer'
import * as ReactNative from 'react-native'
import { Platform, Share, StyleSheet, Text, View, type TextStyle } from 'react-native'

import en from '../../i18n/locales/en.json'
import es from '../../i18n/locales/es.json'
import { defaultHookOverrides } from '../../test-utils/default-hook-overrides'
import { resetImpls, setImpl, stubImpl } from '../../test-utils/install-test-impls'
import { stubDeviceLocale } from '../../test-utils/stub-device-locale'
import {
  installBibleContentFetch,
  type BibleContentFetchStub,
} from '../../test-utils/stub-bible-content-fetch'
import { youVersionProviderWrapper as wrapper } from '../../test-utils/youversion-provider-wrapper'
import { getTokens } from '../../theme/index'
import { sansFace } from '../../theme/fonts'
import { VerseOfTheDay } from '../verse-of-the-day'
import * as votdApi from '../verse-of-the-day-api'
import * as votdShare from '../verse-of-the-day-share'
import { YouVersionProvider } from '../../youversion-provider'

const black = require('../../../assets/bible-app-wordmark-black-text.png')
const white = require('../../../assets/bible-app-wordmark-white-text.png')

const sampleShareData: VerseOfTheDayShareData = {
  text: 'For God so loved the world...\n\nJohn 3:16 NIV',
  reference: 'John 3:16 NIV',
  verseText: 'For God so loved the world...',
}

let fetchStub: BibleContentFetchStub

const COPYRIGHT = 'Scripture © Test Publisher.\nUsed by permission.'
const PROMOTION = 'Learn more about this translation.'
const HEBREW_HTML =
  '<div><div class="p">' +
  '<span class="yv-v" v="16"></span><span class="yv-vlbl">16</span>כי כן אהב האלהים את העולם' +
  '</div></div>'

function refusingWrapper({ children }: { children: ReactNode }) {
  return (
    <YouVersionProvider
      appKey="test-key"
      theme="light"
      hookOverrides={defaultHookOverrides}
      excludedVersionIds={[3034]}
    >
      {children}
    </YouVersionProvider>
  )
}

function fontSizeOf(node: ReactTestInstance): number | undefined {
  let current: ReactTestInstance | null = node
  while (current !== null) {
    const size = flattenedTextStyle(current).fontSize
    if (size !== undefined) {
      return size
    }
    current = current.parent
  }
  return undefined
}

function fontFamilyOf(node: ReactTestInstance): string | undefined {
  let current: ReactTestInstance | null = node
  while (current !== null) {
    const family = flattenedTextStyle(current).fontFamily
    if (family !== undefined) {
      return family
    }
    current = current.parent
  }
  return undefined
}

function flattenedTextStyle(node: ReactTestInstance): TextStyle {
  // SAFETY: StyleSheet.flatten returns the merged RN style object for this node.
  return (StyleSheet.flatten(node.props.style) ?? {}) as TextStyle
}

function trackFootnoteSheet(isFootnoteSheetOpen: boolean[]): void {
  setImpl('NativeSheet', ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) => {
    isFootnoteSheetOpen.push(isOpen)
    return isOpen ? <View testID="footnote-sheet">{children}</View> : null
  })
}

async function renderAndSettle(...args: Parameters<typeof render>) {
  const result = render(...args)
  await act(async () => {})
  await act(async () => {})
  return result
}

describe('VerseOfTheDay', () => {
  const originalOs = Platform.OS
  const originalShare = globalThis.navigator.share
  const originalClipboard = globalThis.navigator.clipboard
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    fetchStub = installBibleContentFetch()
    stubImpl('FootnoteContent', 'mock-footnote')
    stubDeviceLocale('xx-XX', 'xx')
    jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' })
    jest.spyOn(votdApi, 'getVerseOfTheDayPassageId').mockResolvedValue('JHN.3.16')
    jest.spyOn(votdShare, 'getVerseOfTheDayShareSource').mockResolvedValue(sampleShareData)
  })

  afterEach(() => {
    cleanup()
    fetchStub.restore()
    resetImpls()
    jest.restoreAllMocks()
    globalThis.fetch = originalFetch
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: originalOs,
    })
    Object.defineProperty(globalThis.navigator, 'share', {
      configurable: true,
      value: originalShare,
    })
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      configurable: true,
      value: originalClipboard,
    })
  })

  it('renders native chrome around the verse', async () => {
    const { getByTestId, getByLabelText, getByText, queryByText } = await renderAndSettle(
      <VerseOfTheDay versionId={3034} />,
      { wrapper: wrapper('light') },
    )

    expect(getByTestId('verse-of-the-day')).toBeTruthy()
    expect(getByText('Verse of the Day')).toBeTruthy()
    expect(getByText('John 3:16 NIV')).toBeTruthy()
    expect(getByLabelText('Share')).toBeTruthy()
    expect(getByTestId('verse-of-the-day-sun')).toBeTruthy()
    const { source, accessibilityLabel } = getByTestId('verse-of-the-day-attribution').props
    expect(source).toEqual(black)
    expect(accessibilityLabel).toBe('Bible App')
    expect(queryByText('Bible App')).toBeNull()
    await waitFor(() => {
      expect(getByText('For God so loved')).toBeTruthy()
    })
    expect(getByText('16')).toBeTruthy()
  })

  it('paints the white-text wordmark when theme="dark" overrides a light app', async () => {
    const { getByTestId } = await renderAndSettle(<VerseOfTheDay versionId={3034} theme="dark" />, {
      wrapper: wrapper('light'),
    })

    expect(getByTestId('verse-of-the-day-attribution').props.source).toEqual(white)
  })

  it('keeps the Bible App name when the catalog translates it', async () => {
    const { getByTestId, queryByText } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper('light', 'es'),
    })

    expect(getByTestId('verse-of-the-day-attribution').props.accessibilityLabel).toBe('Bible App')
    expect(queryByText('Biblia App')).toBeNull()
    expect(queryByText('Bible App')).toBeNull()
  })

  it('paints the card surface from the light tokens', async () => {
    const { getByTestId } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper('light'),
    })

    expect(StyleSheet.flatten(getByTestId('verse-of-the-day').props.style)).toMatchObject({
      backgroundColor: getTokens('light').card,
    })
  })

  it('paints the card surface from the dark tokens', async () => {
    const { getByTestId } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper('dark'),
    })

    expect(StyleSheet.flatten(getByTestId('verse-of-the-day').props.style)).toMatchObject({
      backgroundColor: getTokens('dark').card,
    })
  })

  it('requests the looked-up chapter with the provider app key', async () => {
    const { getByText } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper(),
    })

    await waitFor(() => {
      expect(getByText('For God so loved')).toBeTruthy()
    })
    expect(fetchStub.appKeys).toContain('test-key')
    expect(fetchStub.urls.some((url) => url.includes('/v1/bibles/3034/passages/JHN.3?'))).toBe(true)
    expect(fetchStub.urls.some((url) => url.includes('dayOfYear'))).toBe(false)
  })

  it('paints a dark card when theme="dark" overrides a light app', async () => {
    const { getByTestId } = await renderAndSettle(<VerseOfTheDay versionId={3034} theme="dark" />, {
      wrapper: wrapper('light'),
    })

    expect(StyleSheet.flatten(getByTestId('verse-of-the-day').props.style)).toMatchObject({
      backgroundColor: getTokens('dark').card,
    })
  })

  it('resolves theme="system" to the provider theme', async () => {
    const { getByTestId } = await renderAndSettle(
      <VerseOfTheDay versionId={3034} theme="system" />,
      { wrapper: wrapper('light') },
    )

    expect(StyleSheet.flatten(getByTestId('verse-of-the-day').props.style)).toMatchObject({
      backgroundColor: getTokens('light').card,
    })
  })

  it('uses the provider theme when VerseOfTheDay does not set one', async () => {
    const { getByTestId } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper('dark'),
    })

    expect(StyleSheet.flatten(getByTestId('verse-of-the-day').props.style)).toMatchObject({
      backgroundColor: getTokens('dark').card,
    })
  })

  it('uses the color scheme when the provider theme is system', async () => {
    const spy = jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('dark')

    const { getByTestId } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper('system'),
    })

    try {
      expect(StyleSheet.flatten(getByTestId('verse-of-the-day').props.style)).toMatchObject({
        backgroundColor: getTokens('dark').card,
      })
    } finally {
      spy.mockRestore()
    }
  })

  it('honors the web background prop when theme is omitted', async () => {
    const { getByTestId } = await renderAndSettle(
      <VerseOfTheDay versionId={3034} background="dark" />,
      { wrapper: wrapper('light') },
    )

    expect(StyleSheet.flatten(getByTestId('verse-of-the-day').props.style)).toMatchObject({
      backgroundColor: getTokens('dark').card,
    })
  })

  it('draws the default verse at 16px in Inter', async () => {
    const { getByText } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper(),
    })

    await waitFor(() => {
      expect(getByText('For God so loved')).toBeTruthy()
    })
    const verse = getByText('For God so loved')
    expect(fontSizeOf(verse)).toBe(16)
    expect(fontFamilyOf(verse)).toBe('Inter')
  })

  it('draws a large verse at 20px in a serif face', async () => {
    const { getByText } = await renderAndSettle(<VerseOfTheDay versionId={3034} size="lg" />, {
      wrapper: wrapper(),
    })

    await waitFor(() => {
      expect(getByText('For God so loved')).toBeTruthy()
    })
    const verse = getByText('For God so loved')
    expect(fontSizeOf(verse)).toBe(20)
    expect(fontFamilyOf(verse)).not.toBe('Inter')
  })

  it('throws when YouVersionProvider is missing', () => {
    expect(() => render(<VerseOfTheDay versionId={3034} />)).toThrow(
      'YouVersionProvider is required',
    )
  })

  it('calls Share.share with verse text when the native share button is pressed', async () => {
    const { getByTestId } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper(),
    })

    await act(async () => {
      fireEvent.press(getByTestId('verse-of-the-day-share'))
    })

    expect(Share.share).toHaveBeenCalledTimes(1)
    expect(Share.share).toHaveBeenCalledWith({ message: sampleShareData.text })
  })

  it('does not throw when Share.share rejects', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    jest.spyOn(Share, 'share').mockRejectedValue(new Error('Share unavailable'))

    const { getByTestId } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper(),
    })

    await act(async () => {
      fireEvent.press(getByTestId('verse-of-the-day-share'))
    })

    expect(Share.share).toHaveBeenCalledTimes(1)
  })

  it('retries the share-source fetch on press after the background fetch failed', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    const shareSourceSpy = jest
      .spyOn(votdShare, 'getVerseOfTheDayShareSource')
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValue(sampleShareData)

    const { getByTestId, queryByText } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper(),
    })
    expect(queryByText(sampleShareData.reference)).toBeNull()
    expect(getByTestId('verse-of-the-day-share')).not.toBeDisabled()

    await act(async () => {
      fireEvent.press(getByTestId('verse-of-the-day-share'))
    })
    expect(Share.share).not.toHaveBeenCalled()

    await act(async () => {
      fireEvent.press(getByTestId('verse-of-the-day-share'))
    })
    expect(shareSourceSpy).toHaveBeenCalledTimes(3)
    expect(Share.share).toHaveBeenCalledWith({ message: sampleShareData.text })
    expect(queryByText(sampleShareData.reference)).toBeTruthy()
  })

  it('does not share after filters tighten during an in-flight press', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    let resolvePress: (value: VerseOfTheDayShareData | null) => void
    jest
      .spyOn(votdShare, 'getVerseOfTheDayShareSource')
      .mockResolvedValueOnce(null)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePress = resolve
          }),
      )
      .mockResolvedValue(null)

    type LanguageFilterHolder = { current: string[] | undefined }
    const holder: LanguageFilterHolder = { current: undefined }
    function FilterWrapper({ children }: { children: ReactNode }) {
      return (
        <YouVersionProvider
          appKey="test-key"
          theme="light"
          hookOverrides={defaultHookOverrides}
          permittedLanguageTags={holder.current}
        >
          {children}
        </YouVersionProvider>
      )
    }

    const { getByTestId, rerender } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: FilterWrapper,
    })

    await waitFor(() => {
      expect(votdShare.getVerseOfTheDayShareSource).toHaveBeenCalledTimes(1)
    })

    fireEvent.press(getByTestId('verse-of-the-day-share'))

    await waitFor(() => {
      expect(votdShare.getVerseOfTheDayShareSource).toHaveBeenCalledTimes(2)
    })

    holder.current = ['en']
    rerender(<VerseOfTheDay versionId={3034} />)

    await act(async () => {
      resolvePress(sampleShareData)
    })

    expect(Share.share).not.toHaveBeenCalled()
  })

  it('invokes consumer onShare and does not call Share.share', async () => {
    const consumerOnShare = jest.fn().mockResolvedValue(undefined)
    const { getByTestId } = await renderAndSettle(
      <VerseOfTheDay versionId={3034} onShare={consumerOnShare} />,
      {
        wrapper: wrapper(),
      },
    )

    await act(async () => {
      fireEvent.press(getByTestId('verse-of-the-day-share'))
    })

    expect(consumerOnShare).toHaveBeenCalledTimes(1)
    expect(consumerOnShare).toHaveBeenCalledWith(sampleShareData)
    expect(Share.share).not.toHaveBeenCalled()
  })

  it('shares through the browser on web and does not call Share.share', async () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'web',
    })
    const share = jest.fn().mockResolvedValue(undefined)
    Object.defineProperty(globalThis.navigator, 'share', {
      configurable: true,
      value: share,
    })

    const { getByTestId } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper(),
    })

    await act(async () => {
      fireEvent.press(getByTestId('verse-of-the-day-share'))
    })
    expect(share).toHaveBeenCalledWith({ text: sampleShareData.text })
    expect(Share.share).not.toHaveBeenCalled()
  })

  it('copies share text when the browser has no Web Share API', async () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'web',
    })
    Object.defineProperty(globalThis.navigator, 'share', {
      configurable: true,
      value: undefined,
    })
    const writeText = jest.fn().mockResolvedValue(undefined)
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    const { getByTestId } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper(),
    })

    await act(async () => {
      fireEvent.press(getByTestId('verse-of-the-day-share'))
    })
    expect(writeText).toHaveBeenCalledWith(sampleShareData.text)
    expect(Share.share).not.toHaveBeenCalled()
  })

  it('does not invoke consumer onShare on web and still uses the browser path', async () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'web',
    })
    const share = jest.fn().mockResolvedValue(undefined)
    Object.defineProperty(globalThis.navigator, 'share', {
      configurable: true,
      value: share,
    })

    const consumerOnShare = jest.fn().mockResolvedValue(undefined)
    const { getByTestId } = await renderAndSettle(
      <VerseOfTheDay versionId={3034} onShare={consumerOnShare} />,
      { wrapper: wrapper() },
    )

    await act(async () => {
      fireEvent.press(getByTestId('verse-of-the-day-share'))
    })

    expect(consumerOnShare).not.toHaveBeenCalled()
    expect(share).toHaveBeenCalledWith({ text: sampleShareData.text })
    expect(Share.share).not.toHaveBeenCalled()
  })

  it('hides optional chrome when the public flags are false', async () => {
    const { queryByTestId, queryByLabelText } = await renderAndSettle(
      <VerseOfTheDay
        versionId={3034}
        showSunIcon={false}
        showShareButton={false}
        showBibleAppAttribution={false}
      />,
      { wrapper: wrapper() },
    )

    expect(queryByTestId('verse-of-the-day-sun')).toBeNull()
    expect(queryByLabelText('Share')).toBeNull()
    expect(queryByTestId('verse-of-the-day-attribution')).toBeNull()
  })

  it('shows a loading state until the passage_id is known', () => {
    jest.spyOn(votdApi, 'getVerseOfTheDayPassageId').mockReturnValue(new Promise(() => undefined))

    const { getByTestId, queryByText } = render(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper(),
    })

    expect(getByTestId('verse-of-the-day-loading')).toBeTruthy()
    expect(queryByText('For God so loved')).toBeNull()
    expect(getByTestId('verse-of-the-day-share')).toBeDisabled()
  })

  it('shows a retry control when the passage lookup fails', async () => {
    jest.spyOn(votdApi, 'getVerseOfTheDayPassageId').mockResolvedValue(null)

    const { getByTestId, getByLabelText, queryByTestId, queryByText } = await renderAndSettle(
      <VerseOfTheDay versionId={3034} />,
      {
        wrapper: wrapper(),
      },
    )

    expect(getByTestId('verse-of-the-day-retry')).toBeTruthy()
    expect(getByLabelText('We’re having difficulties with your connection.')).toBeTruthy()
    expect(queryByTestId('verse-of-the-day-loading')).toBeNull()
    expect(queryByText('For God so loved')).toBeNull()
    expect(getByTestId('verse-of-the-day-share')).toBeDisabled()
  })

  it('recovers from a failed passage lookup when retry is pressed', async () => {
    jest
      .spyOn(votdApi, 'getVerseOfTheDayPassageId')
      .mockResolvedValueOnce(null)
      .mockResolvedValue('JHN.3.16')

    const { getByTestId, getByText, queryByTestId, queryByText } = await renderAndSettle(
      <VerseOfTheDay versionId={3034} />,
      { wrapper: wrapper() },
    )

    expect(queryByText('For God so loved')).toBeNull()

    await act(async () => {
      fireEvent.press(getByTestId('verse-of-the-day-retry'))
    })
    await waitFor(() => {
      expect(getByText('For God so loved')).toBeTruthy()
    })
    expect(queryByTestId('verse-of-the-day-retry')).toBeNull()
    expect(getByTestId('verse-of-the-day-share')).not.toBeDisabled()
  })

  it('shows retry after shared-client image validation fails and recovers on a valid response', async () => {
    jest.spyOn(votdApi, 'getVerseOfTheDayPassageId').mockRestore()
    const response = (imageId: number | null) =>
      new Response(JSON.stringify({ day: 15, passage_id: 'JHN.3.16', image_id: imageId }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    let passageRequests = 0
    const contentFetch = globalThis.fetch
    const fetch: jest.MockedFunction<typeof globalThis.fetch> = jest.fn((input, init) => {
      if (String(input) === 'https://api.youversion.com/v1/verse-of-the-days/15') {
        passageRequests += 1
        return Promise.resolve(response(passageRequests === 1 ? 42 : null))
      }
      return contentFetch(input, init)
    })
    globalThis.fetch = fetch

    const { getByTestId, getByText, queryByTestId, queryByText } = render(
      <VerseOfTheDay versionId={3034} dayOfYear={15} />,
      { wrapper: wrapper() },
    )

    await waitFor(() => expect(getByTestId('verse-of-the-day-retry')).toBeTruthy())
    expect(queryByText('For God so loved')).toBeNull()
    expect(getByTestId('verse-of-the-day-share')).toBeDisabled()
    expect(passageRequests).toBe(1)

    await act(async () => {
      fireEvent.press(getByTestId('verse-of-the-day-retry'))
    })

    await waitFor(() => {
      expect(getByText('For God so loved')).toBeTruthy()
    })
    expect(queryByTestId('verse-of-the-day-retry')).toBeNull()
    expect(getByTestId('verse-of-the-day-share')).not.toBeDisabled()
    expect(passageRequests).toBe(2)
  })

  it('pins a sampled local calendar day on the lookup and the scripture reference', async () => {
    jest.useFakeTimers({ now: new Date(2026, 5, 20) })

    try {
      await renderAndSettle(<VerseOfTheDay versionId={3034} />, { wrapper: wrapper() })

      const dayOfYear = votdApi.getDayOfYear(new Date())
      expect(votdApi.getVerseOfTheDayPassageId).toHaveBeenCalledWith(
        expect.objectContaining({ appKey: 'test-key' }),
        dayOfYear,
      )
      await waitFor(() => {
        expect(fetchStub.urls.some((url) => url.includes('/passages/JHN.3?'))).toBe(true)
      })
    } finally {
      jest.useRealTimers()
    }
  })

  it('uses a consumer dayOfYear for the lookup', async () => {
    jest.useFakeTimers({ now: new Date(2026, 5, 20) })

    try {
      await renderAndSettle(<VerseOfTheDay versionId={3034} dayOfYear={1} />, {
        wrapper: wrapper(),
      })

      expect(votdApi.getVerseOfTheDayPassageId).toHaveBeenCalledWith(
        expect.objectContaining({ appKey: 'test-key' }),
        1,
      )
    } finally {
      jest.useRealTimers()
    }
  })

  it('does not request a verse the provider filters refuse', async () => {
    const { getByText, queryByText } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: ({ children }: { children: ReactNode }) => (
        <YouVersionProvider
          appKey="test-key"
          theme="light"
          hookOverrides={defaultHookOverrides}
          permittedVersionIds={[111]}
          excludedVersionIds={[3034]}
          permittedLanguageTags={['en']}
        >
          {children}
        </YouVersionProvider>
      ),
    })

    expect(getByText(en.passageUnavailable)).toBeTruthy()
    expect(queryByText('For God so loved')).toBeNull()
    expect(fetchStub.urls.some((url) => url.includes('/passages/'))).toBe(false)
  })

  it('closes an open footnote when the version changes', async () => {
    const isFootnoteSheetOpen: boolean[] = []
    trackFootnoteSheet(isFootnoteSheetOpen)
    jest.spyOn(votdApi, 'getVerseOfTheDayPassageId').mockResolvedValue('JHN.1.1')
    const screen = await renderAndSettle(<VerseOfTheDay versionId={3034} dayOfYear={1} />, {
      wrapper: wrapper(),
    })

    await waitFor(() => {
      expect(screen.getByTestId(/^scripture-footnote-/)).toBeTruthy()
    })
    fireEvent.press(screen.getByTestId(/^scripture-footnote-/))
    expect(screen.getByTestId('footnote-sheet')).toBeTruthy()
    isFootnoteSheetOpen.length = 0

    screen.rerender(<VerseOfTheDay versionId={111} dayOfYear={1} />)

    expect(screen.queryByTestId('footnote-sheet')).toBeNull()
    expect(isFootnoteSheetOpen).not.toContain(true)
  })

  it('closes an open footnote when the verse changes and does not reopen it', async () => {
    const isFootnoteSheetOpen: boolean[] = []
    trackFootnoteSheet(isFootnoteSheetOpen)
    jest
      .spyOn(votdApi, 'getVerseOfTheDayPassageId')
      .mockImplementation(async (_credentials, day) => {
        if (day === 2) {
          return 'JHN.3.16'
        }
        return 'JHN.1.1'
      })
    const screen = await renderAndSettle(<VerseOfTheDay versionId={3034} dayOfYear={1} />, {
      wrapper: wrapper(),
    })

    await waitFor(() => {
      expect(screen.getByTestId(/^scripture-footnote-/)).toBeTruthy()
    })
    fireEvent.press(screen.getByTestId(/^scripture-footnote-/))
    expect(screen.getByTestId('footnote-sheet')).toBeTruthy()
    isFootnoteSheetOpen.length = 0

    screen.rerender(<VerseOfTheDay versionId={3034} dayOfYear={2} />)

    expect(screen.queryByTestId('footnote-sheet')).toBeNull()
    expect(isFootnoteSheetOpen).not.toContain(true)

    await waitFor(() => {
      expect(screen.getByText('For God so loved')).toBeTruthy()
    })
    expect(screen.queryByTestId('footnote-sheet')).toBeNull()

    isFootnoteSheetOpen.length = 0
    screen.rerender(<VerseOfTheDay versionId={3034} dayOfYear={1} />)

    await waitFor(() => {
      expect(screen.getByTestId(/^scripture-footnote-/)).toBeTruthy()
    })
    expect(screen.queryByTestId('footnote-sheet')).toBeNull()
    expect(isFootnoteSheetOpen).not.toContain(true)
  })

  it('closes an open footnote when provider filters refuse the version', async () => {
    const isFootnoteSheetOpen: boolean[] = []
    jest.spyOn(votdApi, 'getVerseOfTheDayPassageId').mockResolvedValue('JHN.1.1')
    trackFootnoteSheet(isFootnoteSheetOpen)

    function FilterApp({ excludedVersionIds }: { excludedVersionIds?: number[] }) {
      return (
        <YouVersionProvider
          appKey="test-key"
          theme="light"
          hookOverrides={defaultHookOverrides}
          excludedVersionIds={excludedVersionIds}
        >
          <VerseOfTheDay versionId={3034} />
        </YouVersionProvider>
      )
    }

    const screen = await renderAndSettle(<FilterApp />)

    await waitFor(() => {
      expect(screen.getByTestId(/^scripture-footnote-/)).toBeTruthy()
    })
    fireEvent.press(screen.getByTestId(/^scripture-footnote-/))
    expect(screen.getByTestId('footnote-sheet')).toBeTruthy()
    isFootnoteSheetOpen.length = 0

    screen.rerender(<FilterApp excludedVersionIds={[3034]} />)

    expect(screen.queryByTestId('footnote-sheet')).toBeNull()
    expect(isFootnoteSheetOpen).not.toContain(true)
    expect(screen.getByText(en.passageUnavailable)).toBeTruthy()
  })

  it('closes an open footnote when permitted languages switch from omitted to empty', async () => {
    const isFootnoteSheetOpen: boolean[] = []
    jest.spyOn(votdApi, 'getVerseOfTheDayPassageId').mockResolvedValue('JHN.1.1')
    trackFootnoteSheet(isFootnoteSheetOpen)

    function FilterApp({ permittedLanguageTags }: { permittedLanguageTags?: string[] }) {
      return (
        <YouVersionProvider
          appKey="test-key"
          theme="light"
          hookOverrides={defaultHookOverrides}
          permittedLanguageTags={permittedLanguageTags}
        >
          <VerseOfTheDay versionId={3034} />
        </YouVersionProvider>
      )
    }

    const screen = await renderAndSettle(<FilterApp />)

    await waitFor(() => {
      expect(screen.getByTestId(/^scripture-footnote-/)).toBeTruthy()
    })
    fireEvent.press(screen.getByTestId(/^scripture-footnote-/))
    expect(screen.getByTestId('footnote-sheet')).toBeTruthy()
    isFootnoteSheetOpen.length = 0

    screen.rerender(<FilterApp permittedLanguageTags={[]} />)

    expect(screen.queryByTestId('footnote-sheet')).toBeNull()
    expect(isFootnoteSheetOpen).not.toContain(true)
    await waitFor(() => {
      expect(screen.getByText(en.passageUnavailable)).toBeTruthy()
    })
  })

  it('opens the footnote through the swappable FootnoteContent impl', async () => {
    jest.spyOn(votdApi, 'getVerseOfTheDayPassageId').mockResolvedValue('JHN.1.1')
    setImpl('NativeSheet', ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) =>
      isOpen ? <View testID="footnote-sheet">{children}</View> : null,
    )
    setImpl('FootnoteContent', ({ data }: { data: FootnoteData }) => (
      <Text testID="mock-footnote-verse">{data.verseNum}</Text>
    ))

    const screen = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper(),
    })
    await waitFor(() => {
      expect(screen.getByTestId(/^scripture-footnote-/)).toBeTruthy()
    })
    fireEvent.press(screen.getByTestId(/^scripture-footnote-/))

    expect(screen.getByTestId('mock-footnote-verse').children).toContain('1')
  })

  it('passes provider version filter lists into the share source fetch', async () => {
    await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: ({ children }: { children: ReactNode }) => (
        <YouVersionProvider
          appKey="test-key"
          theme="light"
          hookOverrides={defaultHookOverrides}
          permittedVersionIds={[111]}
          excludedVersionIds={[3034]}
          permittedLanguageTags={['en']}
        >
          {children}
        </YouVersionProvider>
      ),
    })

    expect(votdShare.getVerseOfTheDayShareSource).toHaveBeenCalledWith(
      expect.any(Function),
      3034,
      'JHN.3.16',
      {
        permittedVersionIds: [111],
        excludedVersionIds: [3034],
        permittedLanguageTags: ['en'],
      },
    )
  })

  it('shows a failed verse in the provider locale', async () => {
    fetchStub.passageStatus = 503
    const { getByText } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper('light', 'es'),
    })

    await waitFor(() => {
      expect(getByText(es['generic.requestErrorBody'])).toBeTruthy()
    })
  })

  it('shows a failed verse in the device locale when the provider omits one', async () => {
    fetchStub.passageStatus = 503
    stubDeviceLocale('es-MX', 'es')

    const { getByText } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
      wrapper: wrapper(),
    })

    await waitFor(() => {
      expect(getByText(es['generic.requestErrorBody'])).toBeTruthy()
    })
  })

  describe('copyright', () => {
    it.each(['default', 'lg'] as const)(
      'shows the version copyright on a %s card without the Bible App wordmark',
      async (size) => {
        fetchStub.copyright = COPYRIGHT
        fetchStub.promotionalContent = PROMOTION
        const { findByTestId, queryByTestId, queryByText } = await renderAndSettle(
          <VerseOfTheDay versionId={3034} size={size} showBibleAppAttribution={false} />,
          { wrapper: wrapper() },
        )

        const copyright = await findByTestId('verse-of-the-day-copyright')
        expect(copyright).toHaveTextContent(COPYRIGHT)
        expect(queryByText(PROMOTION)).toBeNull()
        expect(queryByTestId('verse-of-the-day-attribution')).toBeNull()
      },
    )

    it.each([null, '', '   '])(
      'falls back to promotional content when copyright is %p',
      async (copyright) => {
        fetchStub.copyright = copyright
        fetchStub.promotionalContent = PROMOTION
        const { findByTestId } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
          wrapper: wrapper(),
        })

        expect(await findByTestId('verse-of-the-day-copyright')).toHaveTextContent(PROMOTION)
      },
    )

    it('stays hidden when copyright and promotional content are whitespace', async () => {
      fetchStub.copyright = '   '
      fetchStub.promotionalContent = '\n\t '
      const { findByText, queryByTestId } = await renderAndSettle(
        <VerseOfTheDay versionId={3034} />,
        { wrapper: wrapper() },
      )

      expect(await findByText('For God so loved')).toBeTruthy()
      expect(queryByTestId('verse-of-the-day-copyright')).toBeNull()
    })

    it('draws 10px Inter Medium in the muted color of the resolved theme', async () => {
      fetchStub.copyright = COPYRIGHT
      const { findByTestId } = await renderAndSettle(
        <VerseOfTheDay versionId={3034} theme="dark" />,
        { wrapper: wrapper('light') },
      )

      const dark = getTokens('dark')
      expect(flattenedTextStyle(await findByTestId('verse-of-the-day-copyright'))).toMatchObject({
        color: dark.mutedForeground,
        fontSize: 10,
        lineHeight: 12,
        fontFamily: sansFace(dark.fontFamily.sans, 500).fontFamily,
      })
    })

    it.each(['ltr', 'rtl'] as const)(
      'aligns with scriptureDirection="%s" using start-relative textAlign',
      async (direction) => {
        fetchStub.copyright = COPYRIGHT
        const { findByTestId } = await renderAndSettle(
          <VerseOfTheDay versionId={3034} scriptureDirection={direction} />,
          { wrapper: wrapper() },
        )

        expect(flattenedTextStyle(await findByTestId('verse-of-the-day-copyright'))).toMatchObject({
          direction,
          textAlign: 'left',
          writingDirection: direction,
        })
      },
    )

    it('follows an RTL passage when scriptureDirection is omitted', async () => {
      fetchStub.copyright = COPYRIGHT
      fetchStub.html = HEBREW_HTML
      const { findByTestId } = await renderAndSettle(<VerseOfTheDay versionId={3034} />, {
        wrapper: wrapper(),
      })

      expect(flattenedTextStyle(await findByTestId('verse-of-the-day-copyright'))).toMatchObject({
        direction: 'rtl',
        textAlign: 'left',
        writingDirection: 'rtl',
      })
    })

    it('overrides an RTL passage on both the verse and copyright when scriptureDirection="ltr"', async () => {
      fetchStub.copyright = COPYRIGHT
      fetchStub.html = HEBREW_HTML
      const { findByTestId, UNSAFE_getAllByType } = await renderAndSettle(
        <VerseOfTheDay versionId={3034} scriptureDirection="ltr" />,
        { wrapper: wrapper() },
      )

      expect(flattenedTextStyle(await findByTestId('verse-of-the-day-copyright'))).toMatchObject({
        direction: 'ltr',
        textAlign: 'left',
        writingDirection: 'ltr',
      })
      const viewDirections = UNSAFE_getAllByType(View)
        .map((node) => StyleSheet.flatten(node.props.style)?.direction)
        .filter((value) => value === 'ltr' || value === 'rtl')
      expect(viewDirections).toContain('ltr')
      expect(viewDirections).not.toContain('rtl')
    })

    it('forwards scriptureDirection to FootnoteContent', async () => {
      jest.spyOn(votdApi, 'getVerseOfTheDayPassageId').mockResolvedValue('JHN.1.1')
      setImpl('NativeSheet', ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) =>
        isOpen ? <View testID="footnote-sheet">{children}</View> : null,
      )
      setImpl(
        'FootnoteContent',
        ({ scriptureDirection }: { scriptureDirection?: 'ltr' | 'rtl' }) => (
          <Text testID="mock-footnote-dir">{scriptureDirection ?? 'none'}</Text>
        ),
      )

      const screen = await renderAndSettle(
        <VerseOfTheDay versionId={3034} scriptureDirection="rtl" />,
        { wrapper: wrapper() },
      )
      await waitFor(() => {
        expect(screen.getByTestId(/^scripture-footnote-/)).toBeTruthy()
      })
      fireEvent.press(screen.getByTestId(/^scripture-footnote-/))

      expect(screen.getByTestId('mock-footnote-dir')).toHaveTextContent('rtl')
    })

    it('prefixes every newline-delimited copyright line with a direction mark on Android', async () => {
      Object.defineProperty(Platform, 'OS', {
        configurable: true,
        enumerable: true,
        value: 'android',
      })
      fetchStub.copyright = COPYRIGHT
      const { findByTestId } = await renderAndSettle(
        <VerseOfTheDay versionId={3034} scriptureDirection="rtl" />,
        { wrapper: wrapper() },
      )

      const node = await findByTestId('verse-of-the-day-copyright')
      expect(node.props.children).toBe(
        '\u200fScripture © Test Publisher.\n\u200fUsed by permission.',
      )
    })

    it('stays hidden when permittedLanguageTags asynchronously refuses the version', async () => {
      fetchStub.copyright = COPYRIGHT
      const { findByText, queryByTestId } = await renderAndSettle(
        <VerseOfTheDay versionId={3034} />,
        {
          wrapper: ({ children }: { children: ReactNode }) => (
            <YouVersionProvider
              appKey="test-key"
              theme="light"
              hookOverrides={defaultHookOverrides}
              permittedLanguageTags={['es']}
            >
              {children}
            </YouVersionProvider>
          ),
        },
      )

      expect(await findByText(en.passageUnavailable)).toBeTruthy()
      expect(queryByTestId('verse-of-the-day-copyright')).toBeNull()
    })

    it('recovers copyright when retrying after both passage and version fail', async () => {
      fetchStub.copyright = COPYRIGHT
      fetchStub.passageStatus = 503
      fetchStub.versionStatus = 503

      const { findByTestId, queryByTestId } = await renderAndSettle(
        <VerseOfTheDay versionId={3034} />,
        { wrapper: wrapper() },
      )

      const retryButton = await findByTestId('verse-of-the-day-retry')
      expect(queryByTestId('verse-of-the-day-copyright')).toBeNull()

      fetchStub.passageStatus = 200
      fetchStub.versionStatus = 200
      fireEvent.press(retryButton)

      expect(await findByTestId('verse-of-the-day-copyright')).toHaveTextContent(COPYRIGHT)
    })

    it('keeps the verse hidden until the version lookup settles, then shows the copyright with it', async () => {
      fetchStub.copyright = COPYRIGHT
      let releaseVersion!: () => void
      fetchStub.versionHold = new Promise((resolve) => {
        releaseVersion = resolve
      })

      const { getByTestId, queryByTestId, queryByText, findByTestId, findByText } =
        await renderAndSettle(<VerseOfTheDay versionId={3034} />, { wrapper: wrapper() })

      expect(getByTestId('verse-of-the-day-loading')).toBeTruthy()
      expect(queryByTestId('verse-of-the-day-copyright')).toBeNull()
      expect(queryByText('For God so loved')).toBeNull()

      await act(async () => {
        releaseVersion()
        await fetchStub.versionHold
      })

      expect(await findByTestId('verse-of-the-day-copyright')).toHaveTextContent(COPYRIGHT)
      expect(await findByText('For God so loved')).toBeTruthy()
    })

    it('retries the version lookup when the passage is ready and the version request fails', async () => {
      fetchStub.copyright = COPYRIGHT
      fetchStub.versionStatus = 503

      const { findByTestId, findByText, queryByText, queryByTestId } = await renderAndSettle(
        <VerseOfTheDay versionId={3034} />,
        { wrapper: wrapper() },
      )

      const retryButton = await findByTestId('verse-of-the-day-retry')
      expect(retryButton).toHaveTextContent(en['generic.requestErrorBody'])
      expect(queryByText('For God so loved')).toBeNull()
      expect(queryByTestId('verse-of-the-day-copyright')).toBeNull()

      fetchStub.versionStatus = 200
      fireEvent.press(retryButton)

      expect(await findByTestId('verse-of-the-day-copyright')).toHaveTextContent(COPYRIGHT)
      expect(await findByText('For God so loved')).toBeTruthy()
    })

    it('stays hidden while the passage lookup is loading', async () => {
      fetchStub.copyright = COPYRIGHT
      jest.spyOn(votdApi, 'getVerseOfTheDayPassageId').mockReturnValue(new Promise(() => undefined))

      const { getByTestId, queryByTestId } = await renderAndSettle(
        <VerseOfTheDay versionId={3034} />,
        { wrapper: wrapper() },
      )

      expect(getByTestId('verse-of-the-day-loading')).toBeTruthy()
      expect(queryByTestId('verse-of-the-day-copyright')).toBeNull()
    })

    it('stays hidden when the passage lookup fails', async () => {
      fetchStub.copyright = COPYRIGHT
      jest.spyOn(votdApi, 'getVerseOfTheDayPassageId').mockResolvedValue(null)

      const { getByTestId, queryByTestId } = await renderAndSettle(
        <VerseOfTheDay versionId={3034} />,
        { wrapper: wrapper() },
      )

      expect(getByTestId('verse-of-the-day-retry')).toBeTruthy()
      expect(queryByTestId('verse-of-the-day-copyright')).toBeNull()
    })

    it('stays hidden when the passage request fails', async () => {
      fetchStub.copyright = COPYRIGHT
      fetchStub.passageStatus = 503

      const { findByText, queryByTestId } = await renderAndSettle(
        <VerseOfTheDay versionId={3034} />,
        { wrapper: wrapper() },
      )

      expect(await findByText(en['generic.requestErrorBody'])).toBeTruthy()
      expect(queryByTestId('verse-of-the-day-copyright')).toBeNull()
    })

    it('stays hidden when provider filters refuse the version', async () => {
      fetchStub.copyright = COPYRIGHT

      const { getByText, queryByTestId } = await renderAndSettle(
        <VerseOfTheDay versionId={3034} />,
        { wrapper: refusingWrapper },
      )

      expect(getByText(en.passageUnavailable)).toBeTruthy()
      expect(queryByTestId('verse-of-the-day-copyright')).toBeNull()
    })

    it('stays hidden when the version has no copyright or promotional content', async () => {
      const { findByText, queryByTestId } = await renderAndSettle(
        <VerseOfTheDay versionId={3034} />,
        { wrapper: wrapper() },
      )

      expect(await findByText('For God so loved')).toBeTruthy()
      expect(queryByTestId('verse-of-the-day-copyright')).toBeNull()
    })
  })
})
