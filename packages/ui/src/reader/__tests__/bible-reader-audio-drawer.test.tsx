import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native'
import {
  mmkvStorage,
  type AudioBible,
  type AudioBibleChapter,
  type UseAudioBiblesResult,
} from '@youversion/platform-react-native-expo-core'
import { useEffect, type ComponentProps } from 'react'
import { Text, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import {
  readerLocationStoreInitialState,
  useReaderLocationStore,
} from '../../stores/reader-location-store'
import { FakeAudioTransport } from '../../test-utils/fake-audio-transport'
import {
  installBibleReaderTestImpls,
  resetImpls,
  setImpl,
} from '../../test-utils/install-test-impls'
import { youVersionProviderWrapper } from '../../test-utils/youversion-provider-wrapper'
import { clearBibleAudioCatalogCache } from '../../audio/bible-audio-catalog-cache'
import { BibleAudioPlayback } from '../../audio/bible-audio-playback'
import {
  resetBibleAudioSessionForTests,
  setSharedBibleAudioPlayback,
} from '../../audio/bible-audio-session'
import type { BibleReaderBodyProps } from '../bible-reader-body-props'
import { BibleReader } from '../bible-reader'
import { BibleReaderNative } from '../body'
import { useReaderAudioChrome } from '../reader-audio-chrome'
import {
  readerAudioDrawerDragCollapses,
  readerAudioDrawerDragShouldCapture,
} from '../reader-audio-drawer'

type Timing = { verse: string; start: number; end: number }

const CHAPTERS = new Map<string, { duration: number; timings: Timing[] }>([
  [
    'JHN.1',
    {
      duration: 30,
      timings: [
        { verse: '1', start: 0.64, end: 5 },
        { verse: '2', start: 5, end: 10 },
        { verse: '3', start: 10, end: 15 },
        { verse: '4+JHN.1.5', start: 15, end: 20 },
      ],
    },
  ],
  [
    'JHN.2',
    {
      duration: 20,
      timings: [
        { verse: '1', start: 0.36, end: 5 },
        { verse: '2', start: 5, end: 10 },
        { verse: '3', start: 10, end: 15 },
      ],
    },
  ],
  [
    'JHN.3',
    {
      duration: 20,
      timings: [
        { verse: '1', start: 0.2, end: 5 },
        { verse: '2', start: 5, end: 10 },
        { verse: '3', start: 10, end: 15 },
      ],
    },
  ],
])

function catalogEntry(): AudioBible {
  return {
    id: '3',
    stable_id: 'stable-3',
    title: "The Listener's Bible",
    dramatized: false,
    has_timings: true,
    copyright: '© 3',
    organization_id: null,
    bible_ids: [3034, 222],
    language_tag: 'en',
  }
}

class FakeAudioBibles {
  holds = new Map<string, Promise<void>>()
  missing = new Set<string>()

  hold(passage: string): () => void {
    let resolve = () => {}
    const promise = new Promise<void>((done) => {
      resolve = done
    })
    this.holds.set(passage, promise)
    return () => resolve()
  }

  readonly api: UseAudioBiblesResult = {
    list: async () => ({
      ok: true as const,
      value: { data: [catalogEntry()], next_page_token: null, total_size: 1 },
    }),
    get: async () => ({ ok: false as const, error: { kind: 'transient' as const, message: 'unused' } }),
    getIndex: async () => ({
      ok: false as const,
      error: { kind: 'transient' as const, message: 'unused' },
    }),
    getBooks: async () => ({
      ok: false as const,
      error: { kind: 'transient' as const, message: 'unused' },
    }),
    getBook: async () => ({
      ok: false as const,
      error: { kind: 'transient' as const, message: 'unused' },
    }),
    getChapters: async () => ({
      ok: false as const,
      error: { kind: 'transient' as const, message: 'unused' },
    }),
    getChapter: async (_id, bookId, chapterId) => {
      const passage = `${bookId}.${chapterId}`
      await this.holds.get(passage)
      if (this.missing.has(passage)) {
        return { ok: true as const, value: null }
      }
      const audio = CHAPTERS.get(passage)
      if (audio === undefined) {
        return { ok: true as const, value: null }
      }
      const value: AudioBibleChapter = {
        id: chapterId,
        passage_id: passage,
        duration_ms: audio.duration * 1000,
        playback_sources: [{ format: 'mp3', url: `https://audio.test/3/${passage}.mp3` }],
        timings: audio.timings.map((timing) => ({
          passage_id: `${passage}.${timing.verse}`,
          start_ms: Math.round(timing.start * 1000),
          end_ms: Math.round(timing.end * 1000),
        })),
      }
      return { ok: true as const, value }
    },
  }
}

function VerseBody(props: BibleReaderBodyProps) {
  const { onChapterVerses, versionId, book, chapter, readAlong, bottomScrollPadding } = props
  const chrome = useReaderAudioChrome()
  useEffect(() => {
    if (
      onChapterVerses === undefined ||
      versionId === undefined ||
      book === undefined ||
      chapter === undefined
    ) {
      return
    }
    const numbers = chapter === '1' ? [1, 2, 3, 4, 5] : [1, 2, 3]
    onChapterVerses({
      key: `${versionId}:${book}.${chapter}`,
      numbers,
      blocks: [],
      rtl: false,
    })
  }, [book, chapter, onChapterVerses, versionId])
  return (
    <View testID="reader-body">
      <Text testID="reader-audio-drawer-open">{chrome.readerAudioDrawerOpen ? 'open' : 'closed'}</Text>
      <Text testID="reader-audio-drawer-inset">{String(chrome.readerAudioDrawerInset)}</Text>
      <Text testID="reader-chapter-end-padding">{String(bottomScrollPadding)}</Text>
      <Text testID="reader-read-along">{readAlong?.verses.join(',') ?? ''}</Text>
      <Text testID="reader-read-along-covered">{String(readAlong?.coveredHeight ?? '')}</Text>
    </View>
  )
}

function urlFromFetchInput(input: RequestInfo | URL): string {
  if (input instanceof Request) {
    return input.url
  }
  if (input instanceof URL) {
    return input.href
  }
  return input
}

function jsonResponse(body: string): Response {
  return new Response(body, {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

const VERSIONS = new Map([
  ['3034', { abbreviation: 'NIV', language: 'en', john: 'John' }],
  ['222', { abbreviation: 'NVI', language: 'es', john: 'Juan' }],
])

/** `holds` delays a version's metadata and book list until the promise settles. */
function installFetches(holds = new Map<string, Promise<void>>()) {
  const fetchMock = jest.mocked(global.fetch)
  fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
    const url = urlFromFetchInput(input)
    const [, id = '', path = ''] = /\/v1\/bibles\/(\d+)([^?]*)/.exec(url) ?? []
    const version = VERSIONS.get(id)
    if (version !== undefined) {
      const passage = /^\/passages\/([^/]+)/.exec(path)?.[1]
      if (passage !== undefined) {
        return jsonResponse(
          JSON.stringify({
            id: passage,
            reference: passage,
            content:
              '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>In the beginning</div></div>',
          }),
        )
      }
      await holds.get(id)
      if (path === '') {
        return jsonResponse(
          JSON.stringify({ abbreviation: version.abbreviation, language_tag: version.language }),
        )
      }
      if (path === '/books') {
        return jsonResponse(
          JSON.stringify({
            data: [
              { id: 'JHN', title: version.john, chapters: [{ id: '1' }, { id: '2' }, { id: '3' }] },
            ],
          }),
        )
      }
    }
    if (url.includes('/v1/fonts/')) {
      return jsonResponse(
        JSON.stringify({ id: 1, slug: 'untitled-serif', family: 'Untitled Serif', variants: [] }),
      )
    }
    throw new Error(`unexpected fetch in UI tests: ${url}`)
  })
}

let audio: FakeAudioBibles
let transport: FakeAudioTransport

async function flush(): Promise<void> {
  for (let i = 0; i < 8; i++) {
    await act(async () => {})
  }
}

function renderReader(
  props: { audioMode?: 'lyrics' | 'drawer'; toolbarPlacement?: 'top' | 'bottom' } = {},
  bottomInset = 0,
) {
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, right: 0, bottom: bottomInset, left: 0 },
      }}
    >
      <BibleReader defaultBook="JHN" defaultChapter="1" defaultVersionId={3034} {...props} />
    </SafeAreaProvider>,
    {
      wrapper: youVersionProviderWrapper('light', undefined, { useAudioBibles: () => audio.api }),
    },
  )
}

beforeEach(() => {
  audio = new FakeAudioBibles()
  transport = new FakeAudioTransport()
  resetBibleAudioSessionForTests()
  clearBibleAudioCatalogCache()
  mmkvStorage.clearAll()
  useReaderLocationStore.setState(readerLocationStoreInitialState)
  setSharedBibleAudioPlayback(new BibleAudioPlayback(transport))
  installFetches()
  installBibleReaderTestImpls()
  setImpl('BibleReaderNative', VerseBody)
})

afterEach(() => {
  resetImpls()
  jest.restoreAllMocks()
})

describe('BibleReader audioMode', () => {
  it('opens Lyrics when audioMode is omitted', async () => {
    renderReader()
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioOpenLyrics')).toBeTruthy()
    })
    await act(async () => {
      fireEvent.press(screen.getByTestId('readerAudioOpenLyrics'))
    })
    await flush()
    expect(screen.getByTestId('reader-lyrics')).toBeTruthy()
    expect(screen.queryByTestId('readerAudioDrawer')).toBeNull()
  })

  it('opens Lyrics when audioMode is lyrics', async () => {
    renderReader({ audioMode: 'lyrics' })
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioOpenLyrics')).toBeTruthy()
    })
    await act(async () => {
      fireEvent.press(screen.getByTestId('readerAudioOpenLyrics'))
    })
    await flush()
    expect(screen.getByTestId('reader-lyrics')).toBeTruthy()
    expect(screen.queryByTestId('readerAudioDrawer')).toBeNull()
    expect(
      screen.getByTestId('reader-read-along', { includeHiddenElements: true }).props.children,
    ).toBe('')
  })

  it('starts audio and opens the drawer on the first Play tap', async () => {
    renderReader({ audioMode: 'drawer' })
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioOpenLyrics')).toBeTruthy()
    })
    expect(screen.queryByTestId('readerAudioDrawer')).toBeNull()
    await act(async () => {
      fireEvent.press(screen.getByTestId('readerAudioOpenLyrics'))
    })
    await flush()
    expect(screen.getByTestId('readerAudioDrawer')).toBeTruthy()
    expect(screen.queryByTestId('reader-lyrics')).toBeNull()
    expect(screen.getByTestId('reader-body')).toBeTruthy()
    expect(transport.playCalls).toBeGreaterThan(0)
    expect(screen.getByTestId('reader-audio-drawer-open').props.children).toBe('open')
    expect(screen.getByTestId('reader-read-along').props.children).toBe('1')
  })

  it('does not clip the Play capsule shadow at rest', async () => {
    renderReader({ audioMode: 'drawer' })
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioPlaySlot')).not.toHaveStyle({ overflow: 'hidden' })
    })
  })

  it('collapses the drawer without stopping playback, then reopens at the same place', async () => {
    renderReader({ audioMode: 'drawer' })
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioOpenLyrics')).toBeTruthy()
    })
    await act(async () => {
      fireEvent.press(screen.getByTestId('readerAudioOpenLyrics'))
    })
    await flush()
    const plays = transport.playCalls
    await act(async () => {
      fireEvent.press(screen.getByTestId('readerAudioCollapse'))
    })
    await flush()
    await waitFor(() => {
      expect(screen.queryByTestId('readerAudioDrawer')).toBeNull()
    })
    expect(transport.pauseCalls).toBe(0)
    expect(screen.getByTestId('reader-audio-drawer-open').props.children).toBe('closed')
    expect(screen.getByTestId('reader-audio-drawer-inset').props.children).toBe('0')
    expect(screen.getByTestId('reader-read-along').props.children).toBe('1')

    await act(async () => {
      fireEvent.press(screen.getByTestId('readerAudioOpenLyrics'))
    })
    await flush()
    expect(screen.getByTestId('readerAudioDrawer')).toBeTruthy()
    expect(transport.playCalls).toBe(plays)
  })

  it('collapses the open drawer from the toolbar button and keeps playing', async () => {
    renderReader({ audioMode: 'drawer' })
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioOpenLyrics')).toBeTruthy()
    })
    const button = () => screen.getByTestId('readerAudioOpenLyrics')
    expect(button().props.accessibilityLabel).toBe('Play')
    await act(async () => {
      fireEvent.press(button())
    })
    await flush()
    const plays = transport.playCalls
    expect(button().props.accessibilityLabel).toBe('Collapse audio controls')

    await act(async () => {
      fireEvent.press(button())
    })
    await flush()
    await waitFor(() => {
      expect(screen.queryByTestId('readerAudioDrawer')).toBeNull()
    })
    expect(transport.pauseCalls).toBe(0)
    expect(transport.playCalls).toBe(plays)
    expect(button().props.accessibilityLabel).toBe('Expand audio controls')

    await act(async () => {
      fireEvent.press(button())
    })
    await flush()
    expect(screen.getByTestId('readerAudioDrawer')).toBeTruthy()
    expect(transport.playCalls).toBe(plays)
  })

  it.each([
    // The host's tab bar floats over the chapter, so its inset counts as covered.
    ['top', '83'],
    // The bottom toolbar already lifts the chapter above the inset.
    ['bottom', '0'],
  ] as const)(
    'tells Read Along what covers the chapter once the drawer collapses, toolbar %s',
    async (toolbarPlacement, covered) => {
      renderReader({ audioMode: 'drawer', toolbarPlacement }, 83)
      await waitFor(() => {
        expect(screen.getByTestId('readerAudioOpenLyrics')).toBeTruthy()
      })
      await act(async () => {
        fireEvent.press(screen.getByTestId('readerAudioOpenLyrics'))
      })
      await flush()
      await act(async () => {
        fireEvent.press(screen.getByTestId('readerAudioCollapse'))
      })
      await flush()
      expect(screen.getByTestId('reader-read-along-covered').props.children).toBe(covered)
    },
  )

  it.each([
    // The top toolbar leaves the chapter running to the bottom of the reader.
    ['top', '240', '256'],
    // The bottom toolbar already occupies the space under the chapter.
    ['bottom', '100', '116'],
  ] as const)(
    'clears only what the open drawer covers, for Read Along and the chapter end, toolbar %s',
    async (toolbarPlacement, covered, endPadding) => {
      renderReader({ audioMode: 'drawer', toolbarPlacement }, 83)
      await waitFor(() => {
        expect(screen.getByTestId('readerAudioOpenLyrics')).toBeTruthy()
      })
      await act(async () => {
        fireEvent.press(screen.getByTestId('readerAudioOpenLyrics'))
      })
      await flush()
      await act(async () => {
        fireEvent(screen.getByTestId('readerAudioDrawer'), 'layout', {
          nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 240 } },
        })
        if (toolbarPlacement === 'bottom') {
          fireEvent(
            screen.getByTestId('reader-toolbar-bottom-host', { includeHiddenElements: true }),
            'layout',
            {
              nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 140 } },
            },
          )
        }
      })
      expect(screen.getByTestId('reader-read-along-covered').props.children).toBe(covered)
      expect(screen.getByTestId('reader-chapter-end-padding').props.children).toBe(endPadding)
    },
  )

  it('keeps Play hidden until the first lookup confirms audio', async () => {
    const release = audio.hold('JHN.1')
    renderReader({ audioMode: 'drawer' })
    await flush()
    expect(screen.queryByTestId('readerAudioOpenLyrics')).toBeNull()
    release()
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioOpenLyrics')).toBeTruthy()
    })
  })

  it('keeps Play disabled in place while the next chapter is still checking', async () => {
    renderReader({ audioMode: 'drawer' })
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioOpenLyrics')).toBeTruthy()
    })
    await waitFor(() => {
      expect(screen.getByTestId('reader-toolbar-next-chapter').props.accessibilityState).toMatchObject(
        { disabled: false },
      )
    })
    const release = audio.hold('JHN.2')
    await act(async () => {
      fireEvent.press(screen.getByTestId('reader-toolbar-next-chapter'))
    })
    await flush()
    const play = screen.getByTestId('readerAudioOpenLyrics')
    expect(play.props.accessibilityState).toMatchObject({ disabled: true })
    await act(async () => {
      fireEvent.press(play)
    })
    await flush()
    expect(screen.queryByTestId('readerAudioDrawer')).toBeNull()
    expect(transport.playCalls).toBe(0)
    release()
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioOpenLyrics').props.accessibilityState).toMatchObject({
        disabled: false,
      })
    })
  })

  it('turns Read Along off until the next chapter has its own recording', async () => {
    renderReader({ audioMode: 'drawer' })
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioOpenLyrics')).toBeTruthy()
    })
    await act(async () => {
      fireEvent.press(screen.getByTestId('readerAudioOpenLyrics'))
    })
    await flush()
    expect(screen.getByTestId('reader-read-along').props.children).toBe('1')

    const release = audio.hold('JHN.2')
    await act(async () => {
      fireEvent.press(screen.getByTestId('reader-toolbar-next-chapter'))
    })
    await flush()
    expect(screen.getByTestId('readerAudioDrawer')).toBeTruthy()
    expect(screen.getByTestId('reader-read-along').props.children).toBe('')

    release()
    await waitFor(() => {
      expect(screen.getByTestId('reader-read-along').props.children).toBe('1')
    })
  })

  it('keeps playing when the toolbar skips two chapters before audio arrives', async () => {
    renderReader({ audioMode: 'drawer' })
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioOpenLyrics')).toBeTruthy()
    })
    await act(async () => {
      fireEvent.press(screen.getByTestId('readerAudioOpenLyrics'))
    })
    await flush()
    expect(transport.playCalls).toBeGreaterThan(0)

    const releaseTwo = audio.hold('JHN.2')
    const releaseThree = audio.hold('JHN.3')
    await act(async () => {
      fireEvent.press(screen.getByTestId('reader-toolbar-next-chapter'))
    })
    await flush()
    await act(async () => {
      fireEvent.press(screen.getByTestId('reader-toolbar-next-chapter'))
    })
    await flush()
    releaseTwo()
    releaseThree()
    await waitFor(() => {
      expect(transport.url).toBe('https://audio.test/3/JHN.3.mp3')
    })
    expect(transport.playCalls).toBeGreaterThan(1)
  })

  it('hides Play when the chapter has no audio', async () => {
    audio.missing.add('JHN.1')
    renderReader({ audioMode: 'drawer' })
    await flush()
    await waitFor(() => {
      expect(screen.queryByTestId('readerAudioOpenLyrics')).toBeNull()
    })
  })

  it('puts Search on the top bar and Play on the bottom bar', async () => {
    renderReader({ audioMode: 'drawer', toolbarPlacement: 'bottom' })
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioOpenLyrics')).toBeTruthy()
    })
    expect(screen.getByTestId('reader-toolbar-search')).toBeTruthy()
    expect(screen.getByTestId('reader-toolbar-bottom')).toBeTruthy()
    expect(screen.queryByTestId('reader-toolbar')).toBeTruthy()
  })

  it('hides the bottom bar while the drawer is open, then brings it back', async () => {
    renderReader({ audioMode: 'drawer', toolbarPlacement: 'bottom' })
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioOpenLyrics')).toBeTruthy()
    })
    const host = () =>
      screen.getByTestId('reader-toolbar-bottom-host', { includeHiddenElements: true })
    expect(host()).toHaveStyle({ opacity: 1 })
    await act(async () => {
      fireEvent.press(screen.getByTestId('readerAudioOpenLyrics'))
    })
    await flush()
    expect(host()).toHaveStyle({ opacity: 0 })
    expect(host().props).toMatchObject({
      pointerEvents: 'none',
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants',
    })
    await act(async () => {
      fireEvent.press(screen.getByTestId('readerAudioCollapse'))
    })
    await flush()
    expect(host()).toHaveStyle({ opacity: 1 })
    expect(host().props).toMatchObject({
      pointerEvents: 'auto',
      accessibilityElementsHidden: false,
    })
  })
})

describe('BibleReader audio drawer with a host-controlled location', () => {
  function reader(props: Partial<ComponentProps<typeof BibleReader>>) {
    return (
      <BibleReader audioMode="drawer" book="JHN" chapter="1" versionId={3034} {...props} />
    )
  }

  async function mountPlaying(props: Partial<ComponentProps<typeof BibleReader>> = {}) {
    const view = render(reader(props), {
      wrapper: youVersionProviderWrapper('light', undefined, { useAudioBibles: () => audio.api }),
    })
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioOpenLyrics')).toBeTruthy()
    })
    await act(async () => {
      fireEvent.press(screen.getByTestId('readerAudioOpenLyrics'))
    })
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioDrawer')).toBeTruthy()
    })
    await flush()
    return async (next: Partial<ComponentProps<typeof BibleReader>>) => {
      view.rerender(reader({ ...props, ...next }))
      await flush()
    }
  }

  it('closes audio on a chapter the version does not have, and does not resume later', async () => {
    setImpl('BibleReaderNative', BibleReaderNative)
    const update = await mountPlaying()
    const plays = transport.playCalls
    expect(plays).toBeGreaterThan(0)

    await update({ chapter: '4' })
    await waitFor(() => {
      expect(screen.queryByTestId('readerAudioDrawer')).toBeNull()
    })
    expect(screen.queryByTestId('readerAudioChapterLoading')).toBeNull()

    await update({ chapter: '2' })
    await waitFor(() => {
      expect(screen.getByTestId('readerAudioOpenLyrics').props.accessibilityState).toMatchObject({
        disabled: false,
      })
    })
    expect(screen.queryByTestId('readerAudioDrawer')).toBeNull()
    expect(transport.playCalls).toBe(plays)
  })

  it("hides the previous version's labels and continues once the new book list loads", async () => {
    let release = () => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    installFetches(new Map([['222', held]]))
    const onChapterChange = jest.fn(async () => {})
    const update = await mountPlaying({ chapter: '2', onChapterChange })
    const drawer = () => within(screen.getByTestId('readerAudioDrawer'))
    await waitFor(() => {
      expect(drawer().getByText('John 2')).toBeTruthy()
      expect(drawer().getByText('NIV')).toBeTruthy()
    })

    await update({ versionId: 222 })
    expect(drawer().queryByText('John 2')).toBeNull()
    expect(drawer().queryByText('NIV')).toBeNull()

    await act(async () => {
      transport.end()
    })
    await flush()
    expect(onChapterChange).not.toHaveBeenCalled()

    await act(async () => {
      release()
    })
    await waitFor(() => {
      expect(drawer().getByText('Juan 2')).toBeTruthy()
      expect(drawer().getByText('NVI')).toBeTruthy()
    })
    expect(onChapterChange).toHaveBeenCalledTimes(1)
    expect(onChapterChange).toHaveBeenCalledWith('3')
  })

  it('names the new version and continues when the toolbar is hidden', async () => {
    const onChapterChange = jest.fn(async () => {})
    const update = await mountPlaying({ chapter: '2', onChapterChange })
    await update({ showToolbar: false })
    await update({ showToolbar: false, versionId: 222 })
    const drawer = within(screen.getByTestId('readerAudioDrawer'))
    await waitFor(() => {
      expect(drawer.getByText('Juan 2')).toBeTruthy()
      expect(drawer.getByText('NVI')).toBeTruthy()
    })

    await act(async () => {
      transport.end()
    })
    await flush()
    expect(onChapterChange).toHaveBeenCalledTimes(1)
    expect(onChapterChange).toHaveBeenCalledWith('3')
  })

  it('stops collapsed audio when the toolbar is hidden', async () => {
    const update = await mountPlaying()
    const unloads = transport.unloadCalls
    await act(async () => {
      fireEvent.press(screen.getByTestId('readerAudioCollapse'))
    })
    await waitFor(() => {
      expect(screen.queryByTestId('readerAudioDrawer')).toBeNull()
    })
    expect(transport.unloadCalls).toBe(unloads)

    await update({ showToolbar: false })
    expect(transport.unloadCalls).toBeGreaterThan(unloads)
  })

  it('keeps an open drawer playing when the toolbar is hidden, until it is collapsed', async () => {
    const update = await mountPlaying()
    const unloads = transport.unloadCalls
    await update({ showToolbar: false })
    expect(screen.getByTestId('readerAudioDrawer')).toBeTruthy()
    expect(transport.unloadCalls).toBe(unloads)

    await act(async () => {
      fireEvent.press(screen.getByTestId('readerAudioCollapse'))
    })
    await flush()
    expect(transport.unloadCalls).toBeGreaterThan(unloads)
  })
})

describe('reader audio drawer drag', () => {
  it('collapses only after a downward drag', () => {
    expect(readerAudioDrawerDragCollapses(40, 4)).toBe(true)
    expect(readerAudioDrawerDragCollapses(20, 0)).toBe(false)
    expect(readerAudioDrawerDragCollapses(40, 50)).toBe(false)
  })

  it('leaves a scrubber drag with the scrubber', () => {
    expect(readerAudioDrawerDragShouldCapture(20, 2, false)).toBe(true)
    expect(readerAudioDrawerDragShouldCapture(20, 2, true)).toBe(false)
    expect(readerAudioDrawerDragShouldCapture(8, 30, false)).toBe(false)
  })
})
