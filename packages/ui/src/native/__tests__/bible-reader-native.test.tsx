import type { FetchBibleContent } from '@youversion/platform-react-native-expo-core'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import type { BibleReaderVerseSelection } from '../../types/bible-ui-types'
import type { ComponentProps } from 'react'
import {
  ScrollView,
  StyleSheet,
  Text,
  type ColorValue,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import { Path } from 'react-native-svg'
import type { ReactTestInstance } from 'react-test-renderer'
import { nearestStyle } from '../../test-utils/nearest-style'
import { fetchUrl, stubFetch } from '../../test-utils/stub-fetch'
import { youVersionProviderWrapper } from '../../test-utils/youversion-provider-wrapper'
import { BibleReaderNative } from '../bible-reader-native'
import type { BibleReaderVerseFocus } from '../bible-reader-navigation'
import { parsePassage } from '../scripture/parse-passage'
import type { TextDirection } from '../scripture/use-version-directions'

const VERSION_ID = 3034
const UNAVAILABLE = 'This passage is unavailable in the selected Bible version.'
const REQUEST_FAILED = 'This request can’t be completed right now.'
const OFFLINE = 'We’re having difficulties with your connection.'

const JOHN_1: BibleReaderVerseSelection = {
  versionId: VERSION_ID,
  book: 'JHN',
  chapter: '1',
  verses: [1],
  passageIds: ['JHN.1.1'],
  reference: 'JHN 1:1',
  shareData: {
    text: '“In the beginning”\n\nJHN 1:1',
    reference: 'JHN 1:1',
    verseText: 'In the beginning',
    verses: [1],
    book: 'JHN',
    chapter: '1',
    versionId: VERSION_ID,
  },
}

const JOHN_LABELED: BibleReaderVerseSelection = {
  ...JOHN_1,
  reference: 'John 1:1',
  shareData: {
    text: '“In the beginning”\n\nJohn 1:1 BSB',
    reference: 'John 1:1 BSB',
    verseText: 'In the beginning',
    verses: [1],
    book: 'JHN',
    chapter: '1',
    versionId: VERSION_ID,
  },
}

const OTHER_UNLABELED: BibleReaderVerseSelection = {
  versionId: 112,
  book: 'JHN',
  chapter: '1',
  verses: [1],
  passageIds: ['JHN.1.1'],
  reference: 'JHN 1:1',
  shareData: {
    text: '“Al principio”\n\nJHN 1:1',
    reference: 'JHN 1:1',
    verseText: 'Al principio',
    verses: [1],
    book: 'JHN',
    chapter: '1',
    versionId: 112,
  },
}

const OTHER_LABELED: BibleReaderVerseSelection = {
  versionId: 112,
  book: 'JHN',
  chapter: '1',
  verses: [1],
  passageIds: ['JHN.1.1'],
  reference: 'Juan 1:1',
  shareData: {
    text: '“Al principio”\n\nJuan 1:1 RVR',
    reference: 'Juan 1:1 RVR',
    verseText: 'Al principio',
    verses: [1],
    book: 'JHN',
    chapter: '1',
    versionId: 112,
  },
}

const CLEARED: BibleReaderVerseSelection = {
  versionId: VERSION_ID,
  book: 'JHN',
  chapter: '2',
  verses: [],
  passageIds: [],
  reference: '',
  shareData: null,
}

const CLEARED_CHAPTER: BibleReaderVerseSelection = {
  versionId: VERSION_ID,
  book: 'JHN',
  chapter: '1',
  verses: [],
  passageIds: [],
  reference: '',
  shareData: null,
}

const FOCUS: BibleReaderVerseFocus = {
  seq: 1,
  versionId: VERSION_ID,
  passageId: 'JHN.1.1',
  scrollsToVerse: true,
  shouldFocus: true,
}

function chapterBody(sentence: string): string {
  const html =
    '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
    `${sentence}</div></div>`
  return JSON.stringify({ content: html, reference: 'John 1' })
}

function fetchVersions(versions: Record<number, { sentence: string }>): FetchBibleContent {
  return async ({ path }) => {
    const passageMatch = /\/passages\/[^.]+\.([^?]+)/.exec(path)
    const versionId = /\/v1\/bibles\/(\d+)\//.exec(path)
    const version = versionId === null ? undefined : versions[Number(versionId[1])]
    const chapter = passageMatch?.[1]
    if (version === undefined || chapter !== '1') {
      return { status: 404, body: '', contentType: 'application/json' }
    }
    return {
      status: 200,
      body: chapterBody(version.sentence),
      contentType: 'application/json',
    }
  }
}

/** A fetch target as a URL string. A `Request` stringifies to `[object Object]`. */
function metadataResponse(body: string): Promise<Response> {
  return Promise.resolve(
    new Response(body, {
      status: 200,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    }),
  )
}

/** Version names load through the provider's fetch, separate from the chapter prop. */
function stubVersionNames(
  names: Record<number, string>,
  languageTags: Record<number, string> = {},
): () => void {
  return stubFetch((url) => {
    const match = /\/v1\/bibles\/(\d+)(?:\?|$)/.exec(url)
    if (match === null || url.includes('/books')) {
      return undefined
    }
    const abbreviation = names[Number(match[1])]
    if (abbreviation === undefined) {
      return undefined
    }
    return new Response(
      JSON.stringify({
        abbreviation,
        language_tag: languageTags[Number(match[1])] ?? 'en',
      }),
      {
        status: 200,
        headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      },
    )
  })
}

function fetchChapters(
  chapters: Record<string, { status: number; sentence?: string }>,
): FetchBibleContent {
  return async ({ path }) => {
    const match = /\/passages\/[^.]+\.([^?]+)/.exec(path)
    const chapter = match?.[1]
    const spec = chapter === undefined ? undefined : chapters[chapter]
    if (spec === undefined || spec.status !== 200) {
      return {
        status: spec?.status ?? 404,
        body: '',
        contentType: 'application/json',
      }
    }
    return {
      status: 200,
      body: chapterBody(spec.sentence ?? ''),
      contentType: 'application/json',
    }
  }
}

type ReaderOverrides = Partial<ComponentProps<typeof BibleReaderNative>>

function mount(overrides: ReaderOverrides = {}) {
  const props: ComponentProps<typeof BibleReaderNative> = {
    fetchBibleContent: fetchChapters({
      '1': { status: 200, sentence: 'In the beginning' },
      '2': { status: 200, sentence: 'The earth was' },
    }),
    highlights: [],
    locale: 'en',
    book: 'JHN',
    chapter: '1',
    versionId: VERSION_ID,
    ...overrides,
  }
  const view = render(<BibleReaderNative {...props} />, {
    wrapper: youVersionProviderWrapper(),
  })
  return {
    update(next: ReaderOverrides) {
      Object.assign(props, next)
      view.rerender(<BibleReaderNative {...props} />)
    },
  }
}

function pressVerse(text: string): void {
  const nodes = screen.getAllByText(text)
  for (const node of nodes) {
    let current: ReactTestInstance | null = node
    while (current !== null) {
      if (current.props.onPress !== undefined) {
        fireEvent.press(current)
        return
      }
      current = current.parent
    }
  }
  throw new Error(`no pressable ancestor for ${text}`)
}

describe('BibleReaderNative', () => {
  it.each([
    ['padded', '  NIV copyright\n', 'NIV copyright'],
    ['blank', ' \t\n', 'Publisher attribution'],
    ['missing', undefined, 'Publisher attribution'],
  ])('renders version attribution with %s copyright', async (_, copyright, expected) => {
    const fetchChapter = fetchChapters({ '1': { status: 200, sentence: 'In the beginning' } })
    mount({
      fetchBibleContent: async (request) =>
        request.path === `/v1/bibles/${VERSION_ID}`
          ? {
              status: 200,
              body: JSON.stringify({ copyright, promotional_content: '  Publisher attribution\n' }),
              contentType: 'application/json',
            }
          : fetchChapter(request),
    })

    expect(await screen.findByText(expected, { normalizer: (text) => text })).toBeTruthy()
    const other = expected === 'NIV copyright' ? 'Publisher attribution' : 'NIV copyright'
    expect(screen.queryByText(other)).toBeNull()
  })

  it('reports the verse when its text is tapped', async () => {
    const onVerseSelect = jest.fn()
    mount({ onVerseSelect })

    await screen.findByText('In the beginning')
    pressVerse('In the beginning')

    expect(onVerseSelect).toHaveBeenCalledWith(JOHN_1)
  })

  it('logs a rejected onVerseSelect callback with the host error first and unchanged', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      const hostError = new Error('host callback failed')
      const { stack: originalStack, message: originalMessage } = hostError
      const onVerseSelect = jest.fn().mockRejectedValueOnce(hostError)
      mount({ onVerseSelect })

      await screen.findByText('In the beginning')
      pressVerse('In the beginning')

      await waitFor(() =>
        expect(error).toHaveBeenCalledWith(
          hostError,
          '[YouVersion SDK] BibleReader verse selection handler failed',
        ),
      )
      expect(error.mock.calls[0]?.[0]).toBe(hostError)
      expect(hostError.stack).toBe(originalStack)
      expect(hostError.message).toBe(originalMessage)
    } finally {
      error.mockRestore()
    }
  })

  it('clears the selection when the chapter changes', async () => {
    const onVerseSelect = jest.fn()
    const reader = mount({ onVerseSelect })

    await screen.findByText('In the beginning')
    pressVerse('In the beginning')
    expect(onVerseSelect).toHaveBeenCalledWith(JOHN_1)

    reader.update({ chapter: '2' })
    await screen.findByText('The earth was')

    expect(onVerseSelect).toHaveBeenLastCalledWith(CLEARED)
  })

  it('restores a cleared selection when asked', async () => {
    const onVerseSelect = jest.fn()
    const reader = mount({ onVerseSelect, clearSelectionSignal: 0 })

    await screen.findByText('In the beginning')
    pressVerse('In the beginning')
    expect(onVerseSelect).toHaveBeenCalledWith(JOHN_1)

    reader.update({ clearSelectionSignal: 1 })
    await waitFor(() =>
      expect(onVerseSelect).toHaveBeenLastCalledWith(expect.objectContaining({ verses: [] })),
    )

    reader.update({
      selectionRestore: { seq: 1, verses: [1], versionId: VERSION_ID, book: 'JHN', chapter: '1' },
    })
    await waitFor(() => expect(onVerseSelect).toHaveBeenLastCalledWith(JOHN_1))
  })

  it('does not relabel the open selection when a visited version is chosen', async () => {
    const otherId = 111
    const restoreNames = stubVersionNames({
      [VERSION_ID]: 'BSB',
      [otherId]: 'RVR',
    })
    const onVerseSelect = jest.fn()
    try {
      const reader = mount({
        onVerseSelect,
        fetchBibleContent: fetchVersions({
          [VERSION_ID]: { sentence: 'In the beginning' },
          [otherId]: { sentence: 'Al principio' },
        }),
      })

      await screen.findByText('In the beginning')
      reader.update({ versionId: otherId })
      await screen.findByText('Al principio')
      reader.update({ versionId: VERSION_ID })
      await screen.findByText('In the beginning')
      pressVerse('In the beginning')

      const before = onVerseSelect.mock.calls.length
      reader.update({ versionId: otherId })
      await screen.findByText('Al principio')

      // SAFETY: the reader only calls onVerseSelect with a BibleReaderVerseSelection.
      const duringSwitch = onVerseSelect.mock.calls
        .slice(before)
        .map((call) => call[0] as BibleReaderVerseSelection)
      const stillSelected = duringSwitch.filter((selection) => selection.verses.length > 0)
      expect(stillSelected).toEqual([])
      expect(duringSwitch.at(-1)).toEqual({
        versionId: otherId,
        book: 'JHN',
        chapter: '1',
        verses: [],
        passageIds: [],
        reference: '',
        shareData: null,
      })
    } finally {
      restoreNames()
    }
  })

  it('resends the selection once the version name arrives', async () => {
    let releaseName = () => {}
    const nameArrives = new Promise<void>((resolve) => {
      releaseName = resolve
    })
    const prior = global.fetch
    global.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = fetchUrl(input)
      if (/\/v1\/bibles\/\d+(?:\?|$)/.test(url) && !url.includes('/books')) {
        return nameArrives.then(
          () =>
            new Response(JSON.stringify({ abbreviation: 'BSB', language_tag: 'en' }), {
              status: 200,
              headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
            }),
        )
      }
      return prior(input, init)
    })
    const onVerseSelect = jest.fn()
    try {
      mount({ onVerseSelect })

      await screen.findByText('In the beginning')
      pressVerse('In the beginning')
      expect(onVerseSelect).toHaveBeenCalledWith(JOHN_1)

      releaseName()
      await waitFor(() => {
        expect(onVerseSelect).toHaveBeenLastCalledWith({
          ...JOHN_1,
          shareData: {
            ...JOHN_1.shareData,
            reference: 'JHN 1:1 BSB',
            text: '“In the beginning”\n\nJHN 1:1 BSB',
          },
        })
      })
    } finally {
      global.fetch = prior
    }
  })

  it('does not label a new selection with the previous version name', async () => {
    const otherId = 112
    let releaseOther = () => {}
    const otherArrives = new Promise<void>((resolve) => {
      releaseOther = resolve
    })
    const prior = global.fetch
    global.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = fetchUrl(input)
      const versionMatch = /\/v1\/bibles\/(\d+)(?:\?|$)/.exec(url)
      if (versionMatch !== null && !url.includes('/books')) {
        const id = Number(versionMatch[1])
        if (id === VERSION_ID) {
          return metadataResponse(JSON.stringify({ abbreviation: 'BSB', language_tag: 'en' }))
        }
        if (id === otherId) {
          return otherArrives.then(() =>
            metadataResponse(JSON.stringify({ abbreviation: 'RVR', language_tag: 'es' })),
          )
        }
      }
      const booksMatch = /\/v1\/bibles\/(\d+)\/books(?:\?|$)/.exec(url)
      if (booksMatch !== null) {
        const id = Number(booksMatch[1])
        if (id === VERSION_ID) {
          return metadataResponse(
            JSON.stringify({
              data: [{ id: 'JHN', title: 'John', chapters: [{ id: '1', title: '1' }] }],
            }),
          )
        }
        if (id === otherId) {
          return otherArrives.then(() =>
            metadataResponse(
              JSON.stringify({
                data: [{ id: 'JHN', title: 'Juan', chapters: [{ id: '1', title: '1' }] }],
              }),
            ),
          )
        }
      }
      return prior(input, init)
    })
    const onVerseSelect = jest.fn()
    try {
      const reader = mount({
        onVerseSelect,
        fetchBibleContent: fetchVersions({
          [VERSION_ID]: { sentence: 'In the beginning' },
          [otherId]: { sentence: 'Al principio' },
        }),
      })

      await screen.findByText('In the beginning')
      pressVerse('In the beginning')
      await waitFor(() => {
        expect(onVerseSelect).toHaveBeenLastCalledWith(JOHN_LABELED)
      })

      reader.update({ versionId: otherId })
      await screen.findByText('Al principio')
      pressVerse('Al principio')

      expect(onVerseSelect).toHaveBeenLastCalledWith(OTHER_UNLABELED)

      releaseOther()
      await waitFor(() => {
        expect(onVerseSelect).toHaveBeenLastCalledWith(OTHER_LABELED)
      })
    } finally {
      global.fetch = prior
    }
  })

  it('reports a verse focus once the chapter is on screen', async () => {
    const onVerseFocusApplied = jest.fn()
    const reader = mount()

    await screen.findByText('In the beginning')
    reader.update({ verseFocus: FOCUS, onVerseFocusApplied })

    await waitFor(() => {
      expect(onVerseFocusApplied).toHaveBeenCalledWith({ stream: 0, seq: 1 })
    })
  })

  it('waits to focus until the requested version is on screen', async () => {
    const otherId = 111
    const onVerseFocusApplied = jest.fn()
    const reader = mount({
      onVerseFocusApplied,
      fetchBibleContent: fetchVersions({
        [VERSION_ID]: { sentence: 'In the beginning' },
        [otherId]: { sentence: 'Al principio' },
      }),
    })

    await screen.findByText('In the beginning')
    reader.update({ verseFocus: { ...FOCUS, versionId: otherId } })

    // Landing retries for half a second. Waiting past that shows the old version never reports.
    await new Promise((resolve) => {
      setTimeout(resolve, 700)
    })
    expect(onVerseFocusApplied).not.toHaveBeenCalled()

    reader.update({ versionId: otherId })
    await screen.findByText('Al principio')
    await waitFor(() => {
      expect(onVerseFocusApplied).toHaveBeenCalledWith({ stream: 0, seq: 1 })
    })
  })

  it('does not report a verse focus after the chapter changes', async () => {
    const onVerseFocusApplied = jest.fn()
    const reader = mount()

    await screen.findByText('In the beginning')
    reader.update({ verseFocus: FOCUS, onVerseFocusApplied })
    reader.update({ chapter: '2' })
    await screen.findByText('The earth was')

    // Landing retries for half a second. Waiting past that shows a cancelled focus never reports.
    await new Promise((resolve) => {
      setTimeout(resolve, 700)
    })

    expect(onVerseFocusApplied).not.toHaveBeenCalled()
    expect(screen.queryByText('In the beginning')).toBeNull()
  })

  it('does not land a focus after a same-chapter request drops it', async () => {
    const onVerseFocusApplied = jest.fn()
    const reader = mount()

    await screen.findByText('In the beginning')
    reader.update({ verseFocus: FOCUS, onVerseFocusApplied })
    reader.update({
      verseFocus: { ...FOCUS, shouldFocus: false, scrollsToVerse: false },
    })

    await new Promise((resolve) => {
      setTimeout(resolve, 700)
    })

    expect(onVerseFocusApplied).not.toHaveBeenCalled()
  })

  it('scrolls a tall paragraph to the requested verse line', async () => {
    const html =
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
      'In the beginning <span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>He was with God</div></div>'
    const fetchBibleContent: FetchBibleContent = async () => ({
      status: 200,
      body: JSON.stringify({ content: html, reference: 'John 1' }),
      contentType: 'application/json',
    })
    const block = parsePassage(html).blocks[0]
    const verseText = (verse: number): string => {
      const inline = block?.segments
        .find((segment) => segment.verse === verse)
        ?.inlines.find((item) => item.kind === 'text')
      if (inline?.kind !== 'text') {
        throw new Error(`missing verse ${verse}`)
      }
      return inline.text
    }
    const scrollTo = jest.fn()
    const scrollSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(scrollTo)
    const reader = mount({ fetchBibleContent })

    await screen.findByText('He was with God')
    reader.update({ verseFocus: { ...FOCUS, passageId: 'JHN.1.2' } })

    const paragraph = screen.UNSAFE_getAllByType(Text).find((node) => node.props.onTextLayout)
    if (paragraph === undefined) {
      throw new Error('missing paragraph layout')
    }
    const ancestors: ReactTestInstance[] = []
    let parent = paragraph.parent
    while (parent !== null && ancestors.length < 2) {
      if (parent.props.onLayout !== undefined) {
        ancestors.push(parent)
      }
      parent = parent.parent
    }
    const blockView = ancestors[0]
    const passage = ancestors[1]
    if (blockView === undefined || passage === undefined) {
      throw new Error('missing block layout')
    }
    const lineY = 480
    const lineHeight = 32
    const viewport = 200
    const passageTop = 16
    fireEvent(paragraph, 'textLayout', {
      nativeEvent: {
        lines: [
          { text: verseText(1), y: 0, height: lineHeight },
          { text: verseText(2), y: lineY, height: lineHeight },
        ],
      },
    })
    fireEvent(blockView, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 800 } },
    })
    fireEvent(passage, 'layout', {
      nativeEvent: { layout: { x: 0, y: passageTop, width: 300, height: 800 } },
    })
    fireEvent(screen.UNSAFE_getByType(ScrollView), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 300, height: viewport } },
    })

    try {
      await waitFor(() => {
        expect(scrollTo).toHaveBeenLastCalledWith({
          y: passageTop + lineY + lineHeight / 2 - viewport / 2,
          animated: true,
        })
      })
    } finally {
      scrollSpy.mockRestore()
    }
  })

  it('clears the dim when a later focus targets a verse the text omits', async () => {
    const twoVerses: FetchBibleContent = async () => ({
      status: 200,
      body: JSON.stringify({
        content:
          '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
          'In the beginning</div><div class="p"><span class="yv-v" v="2"></span>' +
          '<span class="yv-vlbl">2</span>He was with God</div></div>',
        reference: 'John 1',
      }),
      contentType: 'application/json',
    })
    const onVerseFocusApplied = jest.fn()
    const reader = mount({ fetchBibleContent: twoVerses, onVerseFocusApplied })
    // Ink sits on the paragraph's Text, above the run that holds the words.
    const colorOf = (text: string): ColorValue | undefined => {
      let node: ReactTestInstance | null = screen.getByText(text)
      while (node !== null) {
        const style: TextStyle | undefined = StyleSheet.flatten(node.props.style)
        const color = style?.color
        if (color !== undefined) {
          return color
        }
        node = node.parent
      }
      return undefined
    }

    await screen.findByText('He was with God')
    const bright = colorOf('He was with God')
    expect(bright).toBeDefined()
    reader.update({ verseFocus: FOCUS })
    await waitFor(() => {
      expect(colorOf('He was with God')).not.toEqual(bright)
    })

    reader.update({ verseFocus: { ...FOCUS, seq: 2, passageId: 'JHN.1.9' } })
    await waitFor(() => {
      expect(onVerseFocusApplied).toHaveBeenCalledWith({ stream: 0, seq: 2 })
    })
    expect(colorOf('He was with God')).toEqual(bright)
  })

  it('shows the unavailable message without Retry for a missing chapter, and Retry when the request fails', async () => {
    mount({
      fetchBibleContent: fetchChapters({ '1': { status: 404 } }),
    })

    expect(await screen.findByText(UNAVAILABLE)).toBeTruthy()
    expect(screen.queryByText('Retry')).toBeNull()

    mount({
      fetchBibleContent: fetchChapters({ '1': { status: 503 } }),
    })

    expect(await screen.findByText(REQUEST_FAILED)).toBeTruthy()
    expect(screen.getByText('Retry')).toBeTruthy()
  })

  it('reports failed chapter text to Lyrics apart from text that is still loading', async () => {
    const onChapterVerses = jest.fn()
    mount({ onChapterVerses, fetchBibleContent: fetchChapters({ '1': { status: 503 } }) })

    expect(await screen.findByText(REQUEST_FAILED)).toBeTruthy()
    expect(onChapterVerses).toHaveBeenLastCalledWith({
      key: expect.stringContaining('JHN.1'),
      failed: true,
    })
  })

  it('reports a chapter missing from the book list to Lyrics as failed', async () => {
    const restore = stubFetch((url) =>
      url.includes('/books')
        ? metadataResponse(
            JSON.stringify({ data: [{ id: 'JHN', title: 'John', chapters: [{ id: '1' }] }] }),
          )
        : undefined,
    )
    const onChapterVerses = jest.fn()
    try {
      // Text that never arrives leaves the book list as the only source of the failure.
      mount({
        chapter: '4',
        onChapterVerses,
        fetchBibleContent: () => new Promise(() => undefined),
      })

      await screen.findByText(UNAVAILABLE)
      expect(onChapterVerses).toHaveBeenLastCalledWith({
        key: expect.stringContaining('JHN.4'),
        failed: true,
      })
    } finally {
      restore()
    }
  })

  it('hides an excluded version and does not load its chapter', async () => {
    const fetchBibleContent = jest.fn(
      fetchChapters({ '1': { status: 200, sentence: 'In the beginning' } }),
    )
    mount({ fetchBibleContent, excludedVersionIds: [VERSION_ID] })

    await screen.findByText(UNAVAILABLE)
    expect(screen.queryByText('In the beginning')).toBeNull()
    expect(screen.queryByText('Retry')).toBeNull()
    expect(passageRequested(fetchBibleContent)).toBe(false)
  })

  it('hides scripture when the permit list is empty', async () => {
    const fetchBibleContent = jest.fn(
      fetchChapters({ '1': { status: 200, sentence: 'In the beginning' } }),
    )
    mount({ fetchBibleContent, permittedVersionIds: [] })

    await screen.findByText(UNAVAILABLE)
    expect(screen.queryByText('In the beginning')).toBeNull()
    expect(screen.queryByText('Retry')).toBeNull()
    expect(passageRequested(fetchBibleContent)).toBe(false)
  })

  it('hides scripture when the version language is outside the provider list', async () => {
    const restore = stubVersionNames({ [VERSION_ID]: 'RVR' }, { [VERSION_ID]: 'es' })
    const fetchBibleContent = jest.fn(
      fetchChapters({ '1': { status: 200, sentence: 'In the beginning' } }),
    )
    try {
      mount({ fetchBibleContent, permittedLanguageTags: ['en'] })

      await screen.findByText(UNAVAILABLE)
      expect(screen.queryByText('In the beginning')).toBeNull()
      expect(screen.queryByText('Retry')).toBeNull()
      expect(passageRequested(fetchBibleContent)).toBe(false)
    } finally {
      restore()
    }
  })

  it('hides scripture when a language list is set and the version has no language tag', async () => {
    const prior = global.fetch
    global.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = fetchUrl(input)
      if (/\/v1\/bibles\/\d+(?:\?|$)/.test(url) && !url.includes('/books')) {
        return metadataResponse(JSON.stringify({ abbreviation: 'BSB' }))
      }
      return prior(input, init)
    })
    const fetchBibleContent = jest.fn(
      fetchChapters({ '1': { status: 200, sentence: 'In the beginning' } }),
    )
    try {
      mount({ fetchBibleContent, permittedLanguageTags: ['en'] })

      await screen.findByText(UNAVAILABLE)
      expect(screen.queryByText('In the beginning')).toBeNull()
      expect(screen.queryByText('Retry')).toBeNull()
      expect(passageRequested(fetchBibleContent)).toBe(false)
    } finally {
      global.fetch = prior
    }
  })

  it('offers retry when a language lookup fails, then shows an allowed chapter', async () => {
    let failLookup = true
    const prior = global.fetch
    global.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = fetchUrl(input)
      if (/\/v1\/bibles\/\d+(?:\?|$)/.test(url) && !url.includes('/books')) {
        if (failLookup) {
          return Promise.reject(new Error('offline'))
        }
        return metadataResponse(JSON.stringify({ abbreviation: 'BSB', language_tag: 'en' }))
      }
      return prior(input, init)
    })
    const fetchBibleContent = jest.fn(
      fetchChapters({ '1': { status: 200, sentence: 'In the beginning' } }),
    )
    try {
      mount({ fetchBibleContent, permittedLanguageTags: ['en'] })

      await screen.findByText(OFFLINE)
      expect(screen.queryByText(UNAVAILABLE)).toBeNull()
      expect(screen.queryByText('In the beginning')).toBeNull()
      expect(passageRequested(fetchBibleContent)).toBe(false)

      failLookup = false
      fireEvent.press(screen.getByText('Retry'))

      await screen.findByText('In the beginning')
      expect(screen.queryByText(OFFLINE)).toBeNull()
    } finally {
      global.fetch = prior
    }
  })

  describe('footnote reference', () => {
    const noteHtml =
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
      'In the beginning<span class="yv-n f"><span class="ft">A note</span></span></div></div>'
    const withNote: FetchBibleContent = async () => ({
      status: 200,
      // The API's reference, bidi mark included, must not reach a loaded book's heading.
      body: JSON.stringify({ content: noteHtml, reference: '1 ‎API' }),
      contentType: 'application/json',
    })

    function stubBooks(books: () => Promise<Response>): () => void {
      return stubFetch((url) => (url.includes('/books') ? books() : undefined))
    }

    it('builds the reference from the book title and chapter label', async () => {
      const restore = stubBooks(() =>
        metadataResponse(
          JSON.stringify({
            data: [{ id: 'JHN', title: 'يوحنا', chapters: [{ id: '1', title: '١' }] }],
          }),
        ),
      )
      const onFootnotePress = jest.fn()
      try {
        mount({ fetchBibleContent: withNote, onFootnotePress })
        await screen.findByText('In the beginning')
        await waitFor(() => {
          fireEvent.press(screen.getByTestId(/^scripture-footnote-/))
          expect(onFootnotePress).toHaveBeenLastCalledWith(
            expect.objectContaining({ verseNum: '1', reference: 'يوحنا ١' }),
          )
        })
      } finally {
        restore()
      }
    })

    it('falls back to the API reference, bidi mark dropped, while the book title loads', async () => {
      const restore = stubBooks(() => new Promise<Response>(() => undefined))
      const onFootnotePress = jest.fn()
      try {
        mount({ fetchBibleContent: withNote, onFootnotePress })
        await screen.findByText('In the beginning')
        fireEvent.press(screen.getByTestId(/^scripture-footnote-/))
        expect(onFootnotePress).toHaveBeenLastCalledWith(
          expect.objectContaining({ verseNum: '1', reference: '1 API' }),
        )
      } finally {
        restore()
      }
    })
  })

  describe('text direction', () => {
    function directionOf(text: string): TextStyle['writingDirection'] {
      return nearestStyle(text, 'writingDirection')?.writingDirection
    }

    const HEBREW = 'בראשית ברא אלהים'

    it('takes the index direction over the letter vote', async () => {
      mount({
        fetchBibleContent: fetchVersions({ [VERSION_ID]: { sentence: HEBREW } }),
        versionDirections: new Map([[VERSION_ID, 'ltr']]),
      })
      await screen.findByText(HEBREW)
      expect(directionOf(HEBREW)).toBe('ltr')
    })

    it('lets the letters vote when the version has no entry', async () => {
      mount({
        fetchBibleContent: fetchVersions({ [VERSION_ID]: { sentence: HEBREW } }),
        versionDirections: new Map(),
      })
      await screen.findByText(HEBREW)
      expect(directionOf(HEBREW)).toBe('rtl')
    })

    it("does not give the dimmed chapter the next version's direction", async () => {
      const versions = fetchVersions({ [VERSION_ID]: { sentence: HEBREW } })
      const pending = new Promise<never>(() => undefined)
      const reader = mount({
        fetchBibleContent: ({ path }) =>
          path.includes(`/${VERSION_ID}/`) ? versions({ path }) : pending,
        versionDirections: new Map([[VERSION_ID, 'ltr']]),
      })
      await screen.findByText(HEBREW)

      reader.update({
        versionId: 112,
        versionDirections: new Map<number, TextDirection>([
          [VERSION_ID, 'ltr'],
          [112, 'rtl'],
        ]),
      })

      await waitFor(() => expect(directionOf(HEBREW)).toBe('ltr'))
    })
  })

  describe('dimmed chapter highlights', () => {
    function layoutParagraph(sentence: string): void {
      const paragraph = screen.UNSAFE_getAllByType(Text).find((node) => node.props.onTextLayout)
      if (paragraph === undefined) {
        throw new Error('missing paragraph layout')
      }
      fireEvent(paragraph, 'textLayout', {
        nativeEvent: {
          lines: [
            {
              text: sentence,
              x: 0,
              y: 0,
              width: 240,
              height: 32,
              ascender: 24,
              descender: -6,
              capHeight: 18,
              xHeight: 12,
            },
          ],
        },
      })
    }

    function hasHighlightFill(color: string): boolean {
      return screen.UNSAFE_queryAllByType(Path).some((node) => node.props.fill === color)
    }

    it('keeps highlight fills on the dimmed outgoing chapter while the next chapter loads', async () => {
      const chapter1 = fetchChapters({ '1': { status: 200, sentence: 'In the beginning' } })
      let resolveChapter2!: (response: {
        status: number
        body: string
        contentType: string
      }) => void
      const chapter2Pending = new Promise<{ status: number; body: string; contentType: string }>(
        (resolve) => {
          resolveChapter2 = resolve
        },
      )

      const reader = mount({
        fetchBibleContent: (request) =>
          request.path.includes('/passages/JHN.2') ? chapter2Pending : chapter1(request),
        highlights: [{ version_id: VERSION_ID, passage_id: 'JHN.1.1', color: 'fffe00' }],
      })

      await screen.findByText('In the beginning')
      layoutParagraph('In the beginning')
      await waitFor(() => expect(hasHighlightFill('#fffe00')).toBe(true))

      reader.update({
        chapter: '2',
        highlights: [{ version_id: VERSION_ID, passage_id: 'JHN.2.1', color: '5dff79' }],
      })

      expect(screen.getByText('In the beginning')).toBeTruthy()
      expect(hasHighlightFill('#fffe00')).toBe(true)
      expect(hasHighlightFill('#5dff79')).toBe(false)

      resolveChapter2({
        status: 200,
        body: chapterBody('The earth was'),
        contentType: 'application/json',
      })

      await screen.findByText('The earth was')
      layoutParagraph('The earth was')
      await waitFor(() => expect(hasHighlightFill('#5dff79')).toBe(true))
      expect(hasHighlightFill('#fffe00')).toBe(false)
    })

    it('clears highlight fills when highlights are removed on the current chapter', async () => {
      const reader = mount({
        highlights: [{ version_id: VERSION_ID, passage_id: 'JHN.1.1', color: 'fffe00' }],
      })

      await screen.findByText('In the beginning')
      layoutParagraph('In the beginning')
      await waitFor(() => expect(hasHighlightFill('#fffe00')).toBe(true))

      reader.update({ highlights: [] })

      await waitFor(() => expect(hasHighlightFill('#fffe00')).toBe(false))
    })
  })

  it('shows scripture when the version language is on the provider list', async () => {
    const restore = stubVersionNames({ [VERSION_ID]: 'BSB' }, { [VERSION_ID]: 'en' })
    try {
      mount({ permittedLanguageTags: ['en'] })
      await screen.findByText('In the beginning')
    } finally {
      restore()
    }
  })

  it('hides a loaded chapter and clears its selection when the version becomes excluded', async () => {
    const onVerseSelect = jest.fn()
    const onChapterVerses = jest.fn()
    const reader = mount({ onVerseSelect, onChapterVerses })

    await screen.findByText('In the beginning')
    expect(onChapterVerses).toHaveBeenLastCalledWith(
      expect.objectContaining({ numbers: expect.any(Array) }),
    )
    pressVerse('In the beginning')
    expect(onVerseSelect).toHaveBeenCalledWith(JOHN_1)

    reader.update({ excludedVersionIds: [VERSION_ID] })

    await screen.findByText(UNAVAILABLE)
    expect(screen.queryByText('In the beginning')).toBeNull()
    expect(screen.queryByText('Retry')).toBeNull()
    expect(onVerseSelect).toHaveBeenLastCalledWith(CLEARED_CHAPTER)
    // Lyrics reads these verses; a refused version must withdraw them.
    expect(onChapterVerses).toHaveBeenLastCalledWith({
      key: `${VERSION_ID}:JHN.1`,
      failed: true,
    })
  })

  it('reports a version excluded while its chapter is loading as failed, then pending once allowed', async () => {
    const onChapterVerses = jest.fn()
    const fetchBibleContent: FetchBibleContent = () => new Promise(() => {})
    const reader = mount({ onChapterVerses, fetchBibleContent })
    expect(onChapterVerses).toHaveBeenLastCalledWith(null)

    reader.update({ excludedVersionIds: [VERSION_ID] })
    await screen.findByText(UNAVAILABLE)
    expect(onChapterVerses).toHaveBeenLastCalledWith({
      key: `${VERSION_ID}:JHN.1`,
      failed: true,
    })

    reader.update({ excludedVersionIds: [] })
    await waitFor(() => expect(onChapterVerses).toHaveBeenLastCalledWith(null))
  })

  describe('Read Along', () => {
    const TWO_VERSES =
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
      'In the beginning <span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>He was with God</div></div>'
    const HEBREW_TWO =
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
      'בראשית <span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>ברא אלהים</div></div>'

    function fetchHtml(html: string): FetchBibleContent {
      return async () => ({
        status: 200,
        body: JSON.stringify({ content: html, reference: 'John 1' }),
        contentType: 'application/json',
      })
    }

    function verseText(html: string, verse: number): string {
      const block = parsePassage(html).blocks[0]
      const inline = block?.segments
        .find((segment) => segment.verse === verse)
        ?.inlines.find((item) => item.kind === 'text')
      if (inline?.kind !== 'text') {
        throw new Error(`missing verse ${verse}`)
      }
      return inline.text
    }

    function layoutReadAlong(
      html: string,
      options: {
        opening?: { y: number; height: number }
        lineY?: number
        viewport?: number
      } = {},
    ): void {
      const paragraph = screen.UNSAFE_getAllByType(Text).find((node) => node.props.onTextLayout)
      if (paragraph === undefined) {
        throw new Error('missing paragraph layout')
      }
      const ancestors: ReactTestInstance[] = []
      let parent = paragraph.parent
      while (parent !== null && ancestors.length < 2) {
        const { onLayout } = parent.props
        // The host and composite View share one handler; count it once.
        if (onLayout !== undefined && ancestors.at(-1)?.props.onLayout !== onLayout) {
          ancestors.push(parent)
        }
        parent = parent.parent
      }
      const blockView = ancestors[0]
      const passage = ancestors[1]
      if (blockView === undefined || passage === undefined) {
        throw new Error('missing block layout')
      }
      const lineY = options.lineY ?? 0
      const lineHeight = 32
      fireEvent(paragraph, 'textLayout', {
        nativeEvent: {
          lines: [
            { text: verseText(html, 1), ...(options.opening ?? { y: 0, height: lineHeight }) },
            { text: verseText(html, 2), y: lineY, height: lineHeight },
          ],
        },
      })
      fireEvent(passage, 'layout', {
        nativeEvent: { layout: { x: 0, y: 16, width: 300, height: 800 } },
      })
      fireEvent(screen.UNSAFE_getByType(ScrollView), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 300, height: options.viewport ?? 400 } },
      })
      fireEvent(blockView, 'layout', {
        nativeEvent: {
          layout: { x: 0, y: 0, width: 300, height: Math.max(80, lineY + lineHeight) },
        },
      })
    }

    /** The View that reports the first paragraph's position. */
    function readAlongBlock(): ReactTestInstance {
      let node = screen.UNSAFE_getAllByType(Text).find((text) => text.props.onTextLayout)?.parent
      while (node != null && node.props.onLayout === undefined) {
        node = node.parent
      }
      if (node == null) {
        throw new Error('missing block layout')
      }
      return node
    }

    function readAlongBar() {
      return screen.getByTestId('read-along-bar', { includeHiddenElements: true })
    }

    function barStyle(): { start?: number; top?: number; height?: number } {
      return StyleSheet.flatten(readAlongBar().props.style)
    }

    /** The direction the bar's `start` resolves against. */
    function barDirection(): ViewStyle['direction'] {
      let node = readAlongBar().parent
      while (node !== null) {
        const direction = StyleSheet.flatten(node.props.style)?.direction
        if (direction !== undefined) {
          return direction
        }
        node = node.parent
      }
      return undefined
    }

    it('hides the bar until Read Along is on', async () => {
      mount({ fetchBibleContent: fetchHtml(TWO_VERSES) })
      await screen.findByText('He was with God')
      expect(screen.queryByTestId('read-along-bar')).toBeNull()
    })

    it('draws the bar on the leading edge of the spoken verse', async () => {
      mount({
        fetchBibleContent: fetchHtml(TWO_VERSES),
        readAlong: { verses: [2], seekCount: 0, drawerOpen: false, coveredHeight: 0 },
      })
      await screen.findByText('He was with God')
      layoutReadAlong(TWO_VERSES, { lineY: 32 })

      await waitFor(() => expect(readAlongBar()).toBeTruthy())
      expect(barStyle().start).toBe(-13)
      expect(barDirection()).toBe('ltr')
      expect(barStyle().top).toBe(32)
      expect(barStyle().height).toBe(32)
    })

    it('draws the bar on the leading edge in RTL', async () => {
      mount({
        fetchBibleContent: fetchHtml(HEBREW_TWO),
        versionDirections: new Map([[VERSION_ID, 'rtl']]),
        readAlong: { verses: [1], seekCount: 0, drawerOpen: false, coveredHeight: 0 },
      })
      await screen.findByText('ברא אלהים')
      layoutReadAlong(HEBREW_TWO)

      await waitFor(() => expect(readAlongBar()).toBeTruthy())
      expect(barStyle().start).toBe(-13)
      expect(barDirection()).toBe('rtl')
    })

    it('keeps following after a drag that leaves the bar in the top padding', async () => {
      const scrollTo = jest.fn()
      const scrollSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(scrollTo)
      const view = mount({
        fetchBibleContent: fetchHtml(TWO_VERSES),
        readAlong: { verses: [1], seekCount: 0, drawerOpen: true, coveredHeight: 160 },
      })
      await screen.findByText('He was with God')
      layoutReadAlong(TWO_VERSES, { lineY: 300, viewport: 400 })
      await waitFor(() => expect(readAlongBar()).toBeTruthy())
      // Verse 1 sits at y=16. Scroll so the bar is 8 points below the viewport top.
      const scroll = screen.UNSAFE_getByType(ScrollView)
      fireEvent(scroll, 'scrollBeginDrag')
      fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 0, y: 8 } } })
      fireEvent(scroll, 'scrollEndDrag', { nativeEvent: { velocity: { x: 0, y: 0 } } })
      fireEvent(scroll, 'momentumScrollEnd')
      scrollTo.mockClear()

      view.update({
        readAlong: { verses: [2], seekCount: 0, drawerOpen: true, coveredHeight: 160 },
      })
      layoutReadAlong(TWO_VERSES, { lineY: 300, viewport: 400 })

      try {
        await waitFor(() => {
          expect(scrollTo).toHaveBeenCalled()
        })
      } finally {
        scrollSpy.mockRestore()
      }
    })

    it('follows the next verse after auto-scrolling one that barely fits', async () => {
      const scrollTo = jest.fn()
      const scrollSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(scrollTo)
      try {
        const view = mount({
          fetchBibleContent: fetchHtml(TWO_VERSES),
          readAlong: { verses: [1], seekCount: 0, drawerOpen: true, coveredHeight: 160 },
        })
        await screen.findByText('He was with God')
        // 240 points show above the drawer. Verse 1 leaves 8 to spare.
        layoutReadAlong(TWO_VERSES, {
          opening: { y: 300, height: 232 },
          lineY: 532,
          viewport: 400,
        })
        await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(1))
        const [{ y }] = scrollTo.mock.calls[0]
        const scroll = screen.UNSAFE_getByType(ScrollView)
        fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 0, y } } })
        fireEvent(scroll, 'momentumScrollEnd')
        scrollTo.mockClear()

        view.update({
          readAlong: { verses: [2], seekCount: 0, drawerOpen: true, coveredHeight: 160 },
        })
        await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ y: 532, animated: true }))
      } finally {
        scrollSpy.mockRestore()
      }
    })

    describe('when Play starts after the paragraph is laid out', () => {
      // The paragraph fits the 260-point viewport but runs past its bottom. Verse 1 is visible.
      // A paragraph taller than the viewport would count as visible and never scroll.
      async function playAfterLayout(): Promise<void> {
        const view = mount({ fetchBibleContent: fetchHtml(TWO_VERSES) })
        await screen.findByText('He was with God')
        const measured: ReactTestInstance[] = []
        let parent = screen.getByText('He was with God').parent
        while (parent !== null && measured.length < 2) {
          const { onLayout } = parent.props
          if (onLayout !== undefined && measured.at(-1)?.props.onLayout !== onLayout) {
            measured.push(parent)
          }
          parent = parent.parent
        }
        const [blockView, passage] = measured
        if (blockView === undefined || passage === undefined) {
          throw new Error('missing block layout')
        }
        fireEvent(passage, 'layout', {
          nativeEvent: { layout: { x: 0, y: 16, width: 300, height: 800 } },
        })
        fireEvent(screen.UNSAFE_getByType(ScrollView), 'layout', {
          nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 260 } },
        })
        fireEvent(blockView, 'layout', {
          nativeEvent: { layout: { x: 0, y: 100, width: 300, height: 250 } },
        })
        view.update({
          readAlong: { verses: [1], seekCount: 0, drawerOpen: false, coveredHeight: 0 },
        })
        await waitFor(() => expect(readAlongBar()).toBeTruthy())
      }

      function reportLines(lines: { text: string; y: number; height: number }[]): void {
        const paragraph = screen.UNSAFE_getAllByType(Text).find((node) => node.props.onTextLayout)
        if (paragraph === undefined) {
          throw new Error('missing paragraph layout')
        }
        fireEvent(paragraph, 'textLayout', { nativeEvent: { lines } })
      }

      it('does not scroll a visible verse before or after its lines are measured', async () => {
        const scrollTo = jest.fn()
        const scrollSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(scrollTo)
        try {
          await playAfterLayout()
          expect(scrollTo).not.toHaveBeenCalled()

          reportLines([
            { text: verseText(TWO_VERSES, 1), y: 0, height: 48 },
            { text: verseText(TWO_VERSES, 2), y: 200, height: 48 },
          ])
          expect(scrollTo).not.toHaveBeenCalled()
        } finally {
          scrollSpy.mockRestore()
        }
      })

      it('scrolls to the paragraph when its lines cannot be matched', async () => {
        const scrollTo = jest.fn()
        const scrollSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(scrollTo)
        try {
          await playAfterLayout()
          expect(scrollTo).not.toHaveBeenCalled()

          reportLines([{ text: 'zzz', y: 0, height: 32 }])
          // The paragraph leaves 10 points to spare, so the top gap is 10.
          expect(scrollTo).toHaveBeenCalledWith({ y: 106, animated: true })
        } finally {
          scrollSpy.mockRestore()
        }
      })
    })

    it('scrolls a drawer-covered verse to the top of the Reader', async () => {
      const scrollTo = jest.fn()
      const scrollSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(scrollTo)
      mount({
        fetchBibleContent: fetchHtml(TWO_VERSES),
        readAlong: { verses: [2], seekCount: 0, drawerOpen: true, coveredHeight: 160 },
      })
      await screen.findByText('He was with God')
      layoutReadAlong(TWO_VERSES, { lineY: 300, viewport: 400 })

      try {
        await waitFor(() => {
          expect(scrollTo).toHaveBeenCalledWith({ y: 300, animated: true })
        })
      } finally {
        scrollSpy.mockRestore()
      }
    })

    it('still reveals the spoken verse after a scroll before Play', async () => {
      const scrollTo = jest.fn()
      const scrollSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(scrollTo)
      const view = mount({ fetchBibleContent: fetchHtml(TWO_VERSES) })
      await screen.findByText('He was with God')
      const scroll = screen.UNSAFE_getByType(ScrollView)
      fireEvent(scroll, 'scrollBeginDrag')
      fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 0, y: 400 } } })
      fireEvent(scroll, 'scrollEndDrag', { nativeEvent: { velocity: { x: 0, y: 0 } } })
      fireEvent(scroll, 'momentumScrollEnd')
      scrollTo.mockClear()

      view.update({
        readAlong: { verses: [2], seekCount: 0, drawerOpen: true, coveredHeight: 160 },
      })
      await screen.findByText('He was with God')
      layoutReadAlong(TWO_VERSES, { lineY: 300, viewport: 400 })

      try {
        await waitFor(() => {
          expect(scrollTo).toHaveBeenCalled()
        })
      } finally {
        scrollSpy.mockRestore()
      }
    })

    it('measures the opening verse from the top after a chapter change', async () => {
      const scrollTo = jest.fn()
      const scrollSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(scrollTo)
      const view = mount({ fetchBibleContent: fetchHtml(TWO_VERSES) })
      try {
        await screen.findByText('He was with God')
        fireEvent.scroll(screen.UNSAFE_getByType(ScrollView), {
          nativeEvent: { contentOffset: { x: 0, y: 600 } },
        })
        view.update({ chapter: '2' })
        await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false }))
        scrollTo.mockClear()

        view.update({
          readAlong: { verses: [1], seekCount: 0, drawerOpen: false, coveredHeight: 0 },
        })
        layoutReadAlong(TWO_VERSES, { lineY: 32 })
        await waitFor(() => expect(readAlongBar()).toBeTruthy())
        expect(scrollTo).not.toHaveBeenCalled()
      } finally {
        scrollSpy.mockRestore()
      }
    })

    it('waits for the Reader height before scrolling to the first cue', async () => {
      const scrollTo = jest.fn()
      const scrollSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(scrollTo)
      try {
        mount({
          fetchBibleContent: fetchHtml(TWO_VERSES),
          readAlong: { verses: [1], seekCount: 0, drawerOpen: false, coveredHeight: 0 },
        })
        await screen.findByText('He was with God')
        layoutReadAlong(TWO_VERSES, { lineY: 32, viewport: 0 })
        await waitFor(() => expect(readAlongBar()).toBeTruthy())
        layoutReadAlong(TWO_VERSES, { lineY: 32, viewport: 400 })
        expect(scrollTo).not.toHaveBeenCalled()
      } finally {
        scrollSpy.mockRestore()
      }
    })

    it('stops following after a status bar tap scrolls the verse off screen', async () => {
      const scrollTo = jest.fn()
      const scrollSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(scrollTo)
      try {
        const view = mount({
          fetchBibleContent: fetchHtml(TWO_VERSES),
          readAlong: { verses: [1], seekCount: 0, drawerOpen: false, coveredHeight: 0 },
        })
        await screen.findByText('He was with God')
        layoutReadAlong(TWO_VERSES, { lineY: 600, viewport: 400 })
        await waitFor(() => expect(readAlongBar()).toBeTruthy())
        view.update({
          readAlong: { verses: [2], seekCount: 0, drawerOpen: false, coveredHeight: 0 },
        })
        await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ y: 600, animated: true }))
        scrollTo.mockClear()

        const scroll = screen.UNSAFE_getByType(ScrollView)
        fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 0, y: 0 } } })
        fireEvent(scroll, 'scrollToTop')
        // The drawer covering more is a new cue, which would scroll while still following.
        view.update({
          readAlong: { verses: [2], seekCount: 0, drawerOpen: true, coveredHeight: 160 },
        })
        expect(scrollTo).not.toHaveBeenCalled()
      } finally {
        scrollSpy.mockRestore()
      }
    })

    it('drops the old line positions when the font changes', async () => {
      const readAlong = { verses: [2], seekCount: 0, drawerOpen: false, coveredHeight: 0 }
      const view = mount({ fetchBibleContent: fetchHtml(TWO_VERSES), readAlong })
      await screen.findByText('He was with God')
      layoutReadAlong(TWO_VERSES, { lineY: 32 })
      await waitFor(() => expect(readAlongBar()).toBeTruthy())
      expect(barStyle().top).toBe(32)

      view.update({ fontFamily: 'Georgia' })
      fireEvent(readAlongBlock(), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 120 } },
      })
      // No new line boxes yet, so the bar spans the paragraph.
      await waitFor(() => expect(barStyle()).toMatchObject({ top: 0, height: 120 }))
    })

    it('scrolls the spoken verse up when the Reader gets shorter', async () => {
      const scrollTo = jest.fn()
      const scrollSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(scrollTo)
      mount({
        fetchBibleContent: fetchHtml(TWO_VERSES),
        readAlong: { verses: [2], seekCount: 0, drawerOpen: false, coveredHeight: 0 },
      })
      await screen.findByText('He was with God')
      layoutReadAlong(TWO_VERSES, { lineY: 200, viewport: 400 })
      await waitFor(() => expect(readAlongBar()).toBeTruthy())
      // Put the chapter back at the top so the verse is on screen only while the Reader is tall.
      fireEvent.scroll(screen.UNSAFE_getByType(ScrollView), {
        nativeEvent: { contentOffset: { x: 0, y: 0 } },
      })
      scrollTo.mockClear()

      fireEvent(screen.UNSAFE_getByType(ScrollView), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 180 } },
      })

      try {
        await waitFor(() => {
          expect(scrollTo).toHaveBeenCalled()
        })
      } finally {
        scrollSpy.mockRestore()
      }
    })
  })
})

function passageRequested(fetchBibleContent: jest.MockedFunction<FetchBibleContent>): boolean {
  return fetchBibleContent.mock.calls.some(([request]) => request.path.includes('/passages/'))
}
