import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { AppState } from 'react-native'
import type { AudioBible, UseAudioBiblesResult } from '@youversion/platform-react-native-expo-core'
import type { ReactNode } from 'react'
import { Platform, StyleSheet, View, type TextStyle } from 'react-native'
import { defaultHookOverrides } from '../../test-utils/default-hook-overrides'
import { resetImpls, setImpl } from '../../test-utils/install-test-impls'
import { installBibleContentFetch } from '../../test-utils/stub-bible-content-fetch'
import { youVersionProviderWrapper } from '../../test-utils/youversion-provider-wrapper'
import {
  BIBLE_CARD_AUDIO_BUTTON_INK,
  BIBLE_CARD_AUDIO_DEFAULT_DIAMETER,
  BIBLE_CARD_AUDIO_ICON_SIZE,
  BIBLE_CARD_AUDIO_PICKER_ALIGNED_DIAMETER,
} from '../../theme/bible-card-audio'
import { getTokens } from '../../theme/index'
import { palette } from '../../theme/palette'
import { clearBibleAudioCatalogCache } from '../../audio/bible-audio-catalog-cache'
import { BibleAudioPlayback } from '../../audio/bible-audio-playback'
import {
  getSharedBibleAudioPlayback,
  resetBibleAudioSessionForTests,
  setSharedBibleAudioPlayback,
} from '../../audio/bible-audio-session'
import { BibleCard } from '../bible-card'
import { BibleCardAudioPlaybackScope } from '../audio-scope'
import { YouVersionProvider } from '../../youversion-provider'
import * as bibleCardMetadata from '../metadata'
import { clearBibleVersionAbbreviationCache } from '../../hooks/use-bible-version-abbreviation'
import { FakeAudioTransport } from '../../test-utils/fake-audio-transport'
import en from '../../i18n/locales/en.json'

const audioPlayLabel = en['audio.play']
const audioPauseLabel = en['audio.pause']

const sampleMetadata = {
  reference: 'John 1:1',
  abbreviation: 'NIV',
  copyright: 'NIV copyright',
  languageTag: 'en',
}

function recording(id: string, versionId: number): AudioBible {
  return {
    id,
    stable_id: `stable-${id}`,
    title: id === 'anglicised' ? 'NIV Anglicised' : 'Narrator',
    dramatized: false,
    has_timings: true,
    copyright: null,
    organization_id: null,
    bible_ids: [versionId],
    language_tag: 'en',
  }
}

function playableAudioBibles(override: Partial<UseAudioBiblesResult> = {}): UseAudioBiblesResult {
  const unused = async () => ({
    ok: false as const,
    error: { kind: 'transient' as const, message: 'unused' },
  })
  return {
    list: jest.fn(async () => ({
      ok: true as const,
      value: { data: [recording('exact', 111)], next_page_token: null, total_size: 1 },
    })),
    get: unused,
    getIndex: unused,
    getBooks: unused,
    getBook: unused,
    getChapters: unused,
    getChapter: async (_id, bookId, chapterId) => ({
      ok: true,
      value: {
        id: chapterId,
        passage_id: `${bookId}.${chapterId}`,
        duration_ms: 6000,
        playback_sources: [{ format: 'mp3', url: 'https://example.test/exact.mp3' }],
        timings: [{ passage_id: `${bookId}.${chapterId}.1`, start_ms: 0, end_ms: 3250 }],
      },
    }),
    ...override,
  }
}

function wrapperWithAudio(theme: 'light' | 'dark' = 'light', audio = playableAudioBibles()) {
  return youVersionProviderWrapper(theme, undefined, {
    ...defaultHookOverrides,
    useAudioBibles: () => audio,
  })
}

async function renderCard(
  ui: Parameters<typeof render>[0],
  theme: 'light' | 'dark' = 'light',
  audio?: UseAudioBiblesResult,
) {
  const result = render(ui, { wrapper: wrapperWithAudio(theme, audio) })
  await act(async () => {})
  await act(async () => {})
  return result
}

describe('BibleCard audio', () => {
  const originalOs = Platform.OS
  let transport: FakeAudioTransport

  beforeEach(() => {
    resetBibleAudioSessionForTests()
    clearBibleAudioCatalogCache()
    clearBibleVersionAbbreviationCache()
    installBibleContentFetch()
    setImpl('FootnoteContent', () => <View testID="mock-footnote" />)
    setImpl('BibleVersionPickerSheet', () => <View testID="mock-version-picker-sheet-stub" />)
    setImpl('NativeSheet', () => null)
    jest.spyOn(bibleCardMetadata, 'getBibleCardMetadata').mockResolvedValue(sampleMetadata)
    transport = new FakeAudioTransport()
    setSharedBibleAudioPlayback(new BibleAudioPlayback(transport))
  })

  afterEach(() => {
    resetImpls()
    jest.restoreAllMocks()
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: originalOs,
    })
  })

  it('hides the button until a clip resolves', async () => {
    let resolveChapter: (
      value: Awaited<ReturnType<UseAudioBiblesResult['getChapter']>>,
    ) => void = () => {}
    const audio = playableAudioBibles({
      getChapter: () =>
        new Promise((resolve) => {
          resolveChapter = resolve
        }),
    })
    await renderCard(
      <BibleCard reference="JHN.1.1" versionId={111} audioPlayback />,
      'light',
      audio,
    )
    expect(screen.queryByTestId('bible-card-audio')).toBeNull()

    await act(async () => {
      resolveChapter({
        ok: true,
        value: {
          id: '1',
          passage_id: 'JHN.1',
          duration_ms: 6000,
          playback_sources: [{ format: 'mp3', url: 'https://example.test/exact.mp3' }],
          timings: [{ passage_id: 'JHN.1.1', start_ms: 0, end_ms: 3250 }],
        },
      })
    })
    expect(await screen.findByTestId('bible-card-audio')).toBeTruthy()
  })

  it('hides the button when selection returns no recordings', async () => {
    await renderCard(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={() => []}
      />,
    )
    await act(async () => {})
    expect(screen.queryByTestId('bible-card-audio')).toBeNull()
  })

  it('keeps playing when parent re-renders with a new inline selection function', async () => {
    const getChapter = jest.fn(async (_id, bookId, chapterId) => ({
      ok: true as const,
      value: {
        id: chapterId,
        passage_id: `${bookId}.${chapterId}`,
        duration_ms: 6000,
        playback_sources: [{ format: 'mp3' as const, url: 'https://example.test/exact.mp3' }],
        timings: [{ passage_id: `${bookId}.${chapterId}.1`, start_ms: 0, end_ms: 3250 }],
      },
    }))
    const audio = playableAudioBibles({ getChapter })
    const TestWrapper = youVersionProviderWrapper('light', undefined, {
      ...defaultHookOverrides,
      useAudioBibles: () => ({ ...audio }),
    })
    let renderCount = 0
    const { rerender } = render(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={(passage, recordings) => {
          renderCount += 1
          return recordings
        }}
      />,
      { wrapper: TestWrapper },
    )
    const button = await screen.findByTestId('bible-card-audio')
    fireEvent.press(button)
    await act(async () => {})
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('playing')
    const chapterCallsBeforeRerender = getChapter.mock.calls.length
    const list = jest.mocked(audio.list)
    const listCallsBeforeRerender = list.mock.calls.length

    rerender(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={(passage, recordings) => {
          renderCount += 1
          return recordings
        }}
      />,
    )
    await act(async () => {})
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('playing')
    expect(screen.getByLabelText(audioPauseLabel)).toBeTruthy()
    expect(getChapter.mock.calls.length).toBe(chapterCallsBeforeRerender)
    expect(list.mock.calls.length).toBe(listCallsBeforeRerender)
    expect(renderCount).toBeGreaterThan(0)
  })

  it('does not reload the catalog while playback progress updates', async () => {
    const audio = playableAudioBibles()
    await renderCard(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={(_passage, recordings) => recordings}
      />,
      'light',
      audio,
    )
    fireEvent.press(await screen.findByTestId('bible-card-audio'))
    await act(async () => {})
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('playing')
    const list = jest.mocked(audio.list)
    const listCalls = list.mock.calls.length
    expect(listCalls).toBeGreaterThan(0)

    act(() => {
      transport.setPosition(1)
    })
    expect(getSharedBibleAudioPlayback().getSnapshot()).toMatchObject({
      status: 'playing',
      progress: expect.any(Number),
    })
    expect(list.mock.calls.length).toBe(listCalls)
    expect(screen.getByLabelText(audioPauseLabel)).toBeTruthy()
  })

  it('stops playback when selection returns no recordings', async () => {
    const TestWrapper = wrapperWithAudio()
    const { rerender } = render(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={(_passage, recordings) => recordings}
      />,
      { wrapper: TestWrapper },
    )
    fireEvent.press(await screen.findByTestId('bible-card-audio'))
    await act(async () => {})
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('playing')

    rerender(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={() => []}
      />,
    )
    await waitFor(() => {
      expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('idle')
    })
    expect(screen.queryByTestId('bible-card-audio')).toBeNull()
  })

  it('hides Play when a later catalog page fails', async () => {
    const list = jest.fn(async (options) => {
      if (options?.page_token != null) {
        return {
          ok: false as const,
          error: { kind: 'transient' as const, status: 500, message: 'later page' },
        }
      }
      return {
        ok: true as const,
        value: {
          data: [recording('exact', 111)],
          next_page_token: 'page-2',
          total_size: 2,
        },
      }
    })
    const audio = playableAudioBibles({ list })
    await renderCard(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={(_passage, recordings) => recordings}
      />,
      'light',
      audio,
    )
    await waitFor(() => {
      expect(list).toHaveBeenCalledTimes(2)
    })
    expect(screen.queryByTestId('bible-card-audio')).toBeNull()
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('idle')
  })

  it('stops the default clip when a custom selector is added and a later catalog page fails', async () => {
    const list = jest.fn(async (options) => {
      if (options?.page_token != null) {
        return {
          ok: false as const,
          error: { kind: 'transient' as const, status: 500, message: 'later page' },
        }
      }
      return {
        ok: true as const,
        value: {
          data: [recording('exact', 111)],
          next_page_token: 'page-2',
          total_size: 2,
        },
      }
    })
    const audio = playableAudioBibles({ list })
    const TestWrapper = wrapperWithAudio('light', audio)
    const { rerender } = render(
      <BibleCard reference="JHN.1.1" versionId={111} audioPlayback />,
      { wrapper: TestWrapper },
    )
    fireEvent.press(await screen.findByTestId('bible-card-audio'))
    await act(async () => {})
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('playing')

    rerender(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={() => []}
      />,
    )
    await waitFor(() => {
      expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('idle')
    })
    expect(screen.queryByTestId('bible-card-audio')).toBeNull()
  })

  it('reloads audio when the provider API instance changes', async () => {
    const audio1 = playableAudioBibles({
      getChapter: jest.fn(async (_id, bookId, chapterId) => ({
        ok: true as const,
        value: {
          id: chapterId,
          passage_id: `${bookId}.${chapterId}`,
          duration_ms: 6000,
          playback_sources: [{ format: 'mp3' as const, url: 'https://example.test/first.mp3' }],
          timings: [{ passage_id: `${bookId}.${chapterId}.1`, start_ms: 0, end_ms: 3250 }],
        },
      })),
    })
    const audio2 = playableAudioBibles({
      getChapter: jest.fn(async (_id, bookId, chapterId) => ({
        ok: true as const,
        value: {
          id: chapterId,
          passage_id: `${bookId}.${chapterId}`,
          duration_ms: 6000,
          playback_sources: [{ format: 'mp3' as const, url: 'https://example.test/second.mp3' }],
          timings: [{ passage_id: `${bookId}.${chapterId}.1`, start_ms: 0, end_ms: 3250 }],
        },
      })),
    })
    function Harness({
      audio,
      appKey,
    }: {
      audio: UseAudioBiblesResult
      appKey: string
    }) {
      return (
        <YouVersionProvider
          appKey={appKey}
          theme="light"
          hookOverrides={{
            ...defaultHookOverrides,
            useAudioBibles: () => audio,
          }}
        >
          <BibleCard
            reference="JHN.1.1"
            versionId={111}
            audioPlayback
            audioBibleSelection={(_passage, recordings) => recordings}
          />
        </YouVersionProvider>
      )
    }
    const { rerender } = render(<Harness audio={audio1} appKey="first-key" />)
    fireEvent.press(await screen.findByTestId('bible-card-audio'))
    await act(async () => {})
    expect(transport.url).toBe('https://example.test/first.mp3')

    rerender(<Harness audio={audio2} appKey="second-key" />)
    await waitFor(() => {
      expect(screen.getByLabelText(audioPlayLabel)).toBeTruthy()
    })
    fireEvent.press(screen.getByTestId('bible-card-audio'))
    await act(async () => {})
    expect(transport.url).toBe('https://example.test/second.mp3')
  })

  it('stops playback when selection leaves only untimed recordings', async () => {
    const untimed: AudioBible = { ...recording('untimed', 111), has_timings: false }
    const audio = playableAudioBibles({
      list: jest.fn(async () => ({
        ok: true as const,
        value: {
          data: [recording('exact', 111), untimed],
          next_page_token: null,
          total_size: 2,
        },
      })),
    })
    const TestWrapper = wrapperWithAudio('light', audio)
    const { rerender } = render(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={(_passage, recordings) =>
          recordings.filter((entry) => entry.id === 'exact')
        }
      />,
      { wrapper: TestWrapper },
    )
    fireEvent.press(await screen.findByTestId('bible-card-audio'))
    await act(async () => {})
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('playing')

    rerender(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={(_passage, recordings) =>
          recordings.filter((entry) => entry.id === 'untimed')
        }
      />,
    )
    await waitFor(() => {
      expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('idle')
    })
    expect(screen.queryByTestId('bible-card-audio')).toBeNull()
  })

  it('waits for the full catalog before a custom narrator choice', async () => {
    type ListResult = Awaited<ReturnType<UseAudioBiblesResult['list']>>
    let resolveSecondPage: (value: ListResult) => void = () => {}
    const getChapter = jest.fn(async (id: string, bookId: string, chapterId: string) => ({
      ok: true as const,
      value: {
        id: chapterId,
        passage_id: `${bookId}.${chapterId}`,
        duration_ms: 6000,
        playback_sources: [{ format: 'mp3' as const, url: `https://example.test/${id}.mp3` }],
        timings: [{ passage_id: `${bookId}.${chapterId}.1`, start_ms: 0, end_ms: 3250 }],
      },
    }))
    const audio = playableAudioBibles({
      list: jest.fn(async (options): Promise<ListResult> => {
        if (options?.page_token != null) {
          return new Promise<ListResult>((resolve) => {
            resolveSecondPage = resolve
          })
        }
        return {
          ok: true as const,
          value: {
            data: [recording('fallback', 111)],
            next_page_token: 'page-2',
            total_size: 2,
          },
        }
      }),
      getChapter,
    })
    await renderCard(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={(_passage, recordings) => {
          const preferred = recordings.filter((entry) => entry.id === 'preferred')
          if (preferred.length > 0) {
            return preferred
          }
          return recordings
        }}
      />,
      'light',
      audio,
    )
    expect(screen.queryByTestId('bible-card-audio')).toBeNull()
    expect(getChapter).not.toHaveBeenCalled()
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('idle')

    await act(async () => {
      resolveSecondPage({
        ok: true,
        value: {
          data: [recording('preferred', 111)],
          next_page_token: null,
          total_size: 2,
        },
      })
    })
    fireEvent.press(await screen.findByTestId('bible-card-audio'))
    await act(async () => {})
    expect(transport.url).toBe('https://example.test/preferred.mp3')
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('playing')
  })

  it('stops an excluded fallback while the replacement chapter is still loading', async () => {
    type ChapterResult = Awaited<ReturnType<UseAudioBiblesResult['getChapter']>>
    let resolveReplacement: (value: ChapterResult) => void = () => {}
    const playableChapter = (url: string): ChapterResult => ({
      ok: true,
      value: {
        id: '1',
        passage_id: 'JHN.1',
        duration_ms: 6000,
        playback_sources: [{ format: 'mp3', url }],
        timings: [{ passage_id: 'JHN.1.1', start_ms: 0, end_ms: 3250 }],
      },
    })
    const getChapter = jest.fn(
      async (id: string, _bookId: string, _chapterId: string): Promise<ChapterResult> => {
        if (id === 'narrator-a') {
          return { ok: true, value: null }
        }
        if (id === 'narrator-c') {
          return new Promise<ChapterResult>((resolve) => {
            resolveReplacement = resolve
          })
        }
        return playableChapter('https://example.test/narrator-b.mp3')
      },
    )
    const audio = playableAudioBibles({
      list: async () => ({
        ok: true,
        value: {
          data: [
            recording('narrator-a', 111),
            recording('narrator-b', 111),
            recording('narrator-c', 111),
          ],
          next_page_token: null,
          total_size: 3,
        },
      }),
      getChapter,
    })
    const TestWrapper = wrapperWithAudio('light', audio)
    const { rerender } = render(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={(_passage, recordings) =>
          recordings.filter((entry) => entry.id === 'narrator-a' || entry.id === 'narrator-b')
        }
      />,
      { wrapper: TestWrapper },
    )
    fireEvent.press(await screen.findByTestId('bible-card-audio'))
    await act(async () => {})
    expect(transport.url).toBe('https://example.test/narrator-b.mp3')
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('playing')

    rerender(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={(_passage, recordings) =>
          recordings.filter((entry) => entry.id === 'narrator-a' || entry.id === 'narrator-c')
        }
      />,
    )
    await waitFor(() => {
      expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('idle')
      expect(screen.queryByTestId('bible-card-audio')).toBeNull()
    })
    expect(getChapter).toHaveBeenCalledWith('narrator-c', 'JHN', '1')
    expect(screen.queryByTestId('bible-card-audio')).toBeNull()

    await act(async () => {
      resolveReplacement(playableChapter('https://example.test/narrator-c.mp3'))
    })
    expect(await screen.findByTestId('bible-card-audio')).toBeTruthy()
  })

  it('chooses a fallback only after the full catalog loads', async () => {
    type ListResult = Awaited<ReturnType<UseAudioBiblesResult['list']>>
    let resolveSecondPage: (value: ListResult) => void = () => {}
    const audio = playableAudioBibles({
      list: jest.fn(async (options): Promise<ListResult> => {
        if (options?.page_token != null) {
          return new Promise<ListResult>((resolve) => {
            resolveSecondPage = resolve
          })
        }
        return {
          ok: true,
          value: {
            data: [recording('narrator-a', 111), recording('narrator-b', 111)],
            next_page_token: 'page-2',
            total_size: 3,
          },
        }
      }),
      getChapter: async (id, bookId, chapterId) => {
        if (id === 'narrator-a') {
          return { ok: true, value: null }
        }
        return {
          ok: true,
          value: {
            id: chapterId,
            passage_id: `${bookId}.${chapterId}`,
            duration_ms: 6000,
            playback_sources: [{ format: 'mp3', url: 'https://example.test/narrator-b.mp3' }],
            timings: [{ passage_id: `${bookId}.${chapterId}.1`, start_ms: 0, end_ms: 3250 }],
          },
        }
      },
    })
    await renderCard(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={(_passage, recordings) => recordings}
      />,
      'light',
      audio,
    )
    expect(screen.queryByTestId('bible-card-audio')).toBeNull()
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('idle')

    await act(async () => {
      resolveSecondPage({
        ok: true,
        value: {
          data: [recording('narrator-d', 111)],
          next_page_token: null,
          total_size: 3,
        },
      })
    })
    fireEvent.press(await screen.findByTestId('bible-card-audio'))
    await act(async () => {})
    expect(transport.url).toBe('https://example.test/narrator-b.mp3')
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('playing')
  })

  it('re-resolves when audioBibleSelection changes', async () => {
    type ChapterResult = Awaited<ReturnType<UseAudioBiblesResult['getChapter']>>
    let resolveAnglicised: (value: ChapterResult) => void = () => {}
    const getChapter: UseAudioBiblesResult['getChapter'] = async (id, bookId, chapterId) => {
      if (id === 'anglicised') {
        return new Promise<ChapterResult>((resolve) => {
          resolveAnglicised = resolve
        })
      }
      return {
        ok: true as const,
        value: {
          id: chapterId,
          passage_id: `${bookId}.${chapterId}`,
          duration_ms: 6000,
          playback_sources: [{ format: 'mp3' as const, url: 'https://example.test/exact.mp3' }],
          timings: [{ passage_id: `${bookId}.${chapterId}.1`, start_ms: 0, end_ms: 3250 }],
        },
      }
    }
    const getChapterMock = jest.fn(getChapter)
    const audio = playableAudioBibles({
      list: async () => ({
        ok: true,
        value: {
          data: [recording('exact', 111), recording('anglicised', 111)],
          next_page_token: null,
          total_size: 2,
        },
      }),
      getChapter: getChapterMock,
    })
    const TestWrapper = wrapperWithAudio('light', audio)
    const { rerender } = render(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={(_passage, recordings) =>
          recordings.filter((entry) => entry.id === 'exact')
        }
      />,
      { wrapper: TestWrapper },
    )
    expect(await screen.findByTestId('bible-card-audio')).toBeTruthy()
    fireEvent.press(screen.getByTestId('bible-card-audio'))
    await act(async () => {})
    expect(transport.url).toBe('https://example.test/exact.mp3')

    rerender(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback
        audioBibleSelection={(_passage, recordings) =>
          recordings.filter((entry) => entry.id === 'anglicised')
        }
      />,
    )
    await waitFor(() => {
      expect(getChapterMock).toHaveBeenCalledWith('anglicised', 'JHN', '1')
      expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('idle')
      expect(screen.queryByTestId('bible-card-audio')).toBeNull()
    })

    await act(async () => {
      resolveAnglicised({
        ok: true,
        value: {
          id: '1',
          passage_id: 'JHN.1',
          duration_ms: 6000,
          playback_sources: [{ format: 'mp3', url: 'https://example.test/anglicised.mp3' }],
          timings: [{ passage_id: 'JHN.1.1', start_ms: 0, end_ms: 3250 }],
        },
      })
    })
    fireEvent.press(await screen.findByTestId('bible-card-audio'))
    await act(async () => {})
    expect(transport.url).toBe('https://example.test/anglicised.mp3')
  })

  it('ignores a stale lookup after the reference changes', async () => {
    let resolveGenesis: (
      value: Awaited<ReturnType<UseAudioBiblesResult['getChapter']>>,
    ) => void = () => {}
    const audio = playableAudioBibles({
      getChapter: async (_id, bookId, chapterId) => {
        if (bookId === 'GEN') {
          return new Promise((resolve) => {
            resolveGenesis = resolve
          })
        }
        return {
          ok: true,
          value: {
            id: chapterId,
            passage_id: `${bookId}.${chapterId}`,
            duration_ms: 6000,
            playback_sources: [{ format: 'mp3', url: 'https://example.test/john.mp3' }],
            timings: [{ passage_id: `${bookId}.${chapterId}.1`, start_ms: 0, end_ms: 2000 }],
          },
        }
      },
    })
    const TestWrapper = wrapperWithAudio('light', audio)
    const { rerender } = render(<BibleCard reference="GEN.1.1" versionId={111} audioPlayback />, {
      wrapper: TestWrapper,
    })
    await act(async () => {})
    expect(screen.queryByTestId('bible-card-audio')).toBeNull()

    rerender(<BibleCard reference="JHN.1.1" versionId={111} audioPlayback />)
    expect(await screen.findByTestId('bible-card-audio')).toBeTruthy()

    await act(async () => {
      resolveGenesis({
        ok: true,
        value: {
          id: '1',
          passage_id: 'GEN.1',
          duration_ms: 6000,
          playback_sources: [{ format: 'mp3', url: 'https://example.test/genesis.mp3' }],
          timings: [{ passage_id: 'GEN.1.1', start_ms: 0, end_ms: 4000 }],
        },
      })
    })
    fireEvent.press(screen.getByTestId('bible-card-audio'))
    await act(async () => {})
    expect(transport.url).toBe('https://example.test/john.mp3')
  })

  it('fetches the catalog once for two cards that each build their own audio client', async () => {
    const list = jest.fn(async (_options?: Parameters<UseAudioBiblesResult['list']>[0]) => ({
      ok: true as const,
      value: { data: [recording('exact', 111)], next_page_token: null, total_size: 1 },
    }))
    const getChapter = jest.fn(async (_id: string, bookId: string, chapterId: string) => ({
      ok: true as const,
      value: {
        id: chapterId,
        passage_id: `${bookId}.${chapterId}`,
        duration_ms: 6000,
        playback_sources: [{ format: 'mp3' as const, url: 'https://example.test/exact.mp3' }],
        timings: [{ passage_id: `${bookId}.${chapterId}.1`, start_ms: 0, end_ms: 3250 }],
      },
    }))
    const audio = playableAudioBibles()
    const result = render(
      <>
        <BibleCard reference="JHN.1.1" versionId={111} audioPlayback />
        <BibleCard reference="JHN.1.1" versionId={111} audioPlayback />
      </>,
      {
        wrapper: youVersionProviderWrapper('light', undefined, {
          ...defaultHookOverrides,
          useAudioBibles: () => ({
            ...audio,
            list: (options) => list(options),
            getChapter: (audioBibleId, bookId, chapterId) =>
              getChapter(audioBibleId, bookId, chapterId),
          }),
        }),
      },
    )
    await act(async () => {})
    await act(async () => {})
    expect(await screen.findAllByTestId('bible-card-audio')).toHaveLength(2)
    expect(list).toHaveBeenCalledTimes(1)
    expect(getChapter).toHaveBeenCalledTimes(1)
    expect(getChapter).toHaveBeenCalledWith('exact', 'JHN', '1')
    result.unmount()
  })

  it('lets a second card take over playback', async () => {
    await renderCard(
      <>
        <BibleCard reference="JHN.1.1" versionId={111} audioPlayback />
        <BibleCard reference="JHN.1.1" versionId={111} audioPlayback />
      </>,
    )
    const buttons = await screen.findAllByTestId('bible-card-audio')
    const first = buttons[0]
    const second = buttons[1]
    if (!first || !second) {
      throw new Error('expected two audio buttons')
    }
    fireEvent.press(first)
    await act(async () => {})
    const afterFirst = screen.getAllByTestId('bible-card-audio')
    const afterFirstLeft = afterFirst[0]
    const afterFirstRight = afterFirst[1]
    if (!afterFirstLeft || !afterFirstRight) {
      throw new Error('expected two audio buttons after first press')
    }
    expect(afterFirstLeft.props.accessibilityLabel).toBe(audioPauseLabel)
    expect(afterFirstRight.props.accessibilityLabel).toBe(audioPlayLabel)
    fireEvent.press(afterFirstRight)
    await act(async () => {})
    const afterSecond = screen.getAllByTestId('bible-card-audio')
    const afterSecondLeft = afterSecond[0]
    const afterSecondRight = afterSecond[1]
    if (!afterSecondLeft || !afterSecondRight) {
      throw new Error('expected two audio buttons after second press')
    }
    expect(afterSecondLeft.props.accessibilityLabel).toBe(audioPlayLabel)
    expect(afterSecondRight.props.accessibilityLabel).toBe(audioPauseLabel)
  })

  it('uses Figma button colors and foreground icon by default in light and dark', async () => {
    const { rerender } = await renderCard(
      <BibleCard reference="JHN.1.1" versionId={111} audioPlayback />,
      'light',
    )
    const face = await screen.findByTestId('bible-card-audio-face')
    expect(StyleSheet.flatten(face.props.style)).toMatchObject({
      width: BIBLE_CARD_AUDIO_DEFAULT_DIAMETER,
      height: BIBLE_CARD_AUDIO_DEFAULT_DIAMETER,
      backgroundColor: getTokens('light').muted,
    })
    expect(iconHasSize(BIBLE_CARD_AUDIO_ICON_SIZE)).toBe(true)
    expect(iconHasFill(BIBLE_CARD_AUDIO_BUTTON_INK)).toBe(true)
    expect(glyphSlotsAreOverlaid()).toBe(true)

    const DarkWrapper = wrapperWithAudio('dark')
    rerender(
      <DarkWrapper>
        <BibleCard reference="JHN.1.1" versionId={111} audioPlayback theme="dark" />
      </DarkWrapper>,
    )
    expect(
      StyleSheet.flatten((await screen.findByTestId('bible-card-audio-face')).props.style),
    ).toMatchObject({
      backgroundColor: getTokens('dark').muted,
    })
    expect(iconHasFill(getTokens('dark').foreground)).toBe(true)
  })

  it('keeps the idle face color while playing in light mode', async () => {
    await renderCard(<BibleCard reference="JHN.1.1" versionId={111} audioPlayback />)
    fireEvent.press(await screen.findByTestId('bible-card-audio'))
    await act(async () => {})
    expect(
      StyleSheet.flatten(screen.getByTestId('bible-card-audio-face').props.style),
    ).toMatchObject({
      backgroundColor: getTokens('light').muted,
    })
  })

  it('keeps a muted face and white glyph in dark mode while playing', async () => {
    await renderCard(
      <BibleCard reference="JHN.1.1" versionId={111} audioPlayback theme="dark" />,
      'dark',
    )
    fireEvent.press(await screen.findByTestId('bible-card-audio'))
    await act(async () => {})
    expect(
      StyleSheet.flatten(screen.getByTestId('bible-card-audio-face').props.style),
    ).toMatchObject({
      backgroundColor: getTokens('dark').muted,
    })
    expect(iconHasFill(getTokens('dark').foreground)).toBe(true)
  })

  it('matches the version picker height when both are shown', async () => {
    await renderCard(
      <BibleCard reference="JHN.1.1" versionId={111} audioPlayback showVersionPicker />,
    )
    const face = await screen.findByTestId('bible-card-audio-face')
    expect(StyleSheet.flatten(face.props.style)).toMatchObject({
      width: BIBLE_CARD_AUDIO_PICKER_ALIGNED_DIAMETER,
      height: BIBLE_CARD_AUDIO_PICKER_ALIGNED_DIAMETER,
    })
    fireEvent(screen.getByTestId('bible-card-version'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 45, height: 38 } },
    })
    expect(
      StyleSheet.flatten(screen.getByTestId('bible-card-audio-face').props.style),
    ).toMatchObject({
      width: 38,
      height: 38,
    })
    expect(
      StyleSheet.flatten(screen.getByTestId('bible-card-audio-face').props.style).backgroundColor,
    ).toBe(StyleSheet.flatten(screen.getByTestId('bible-card-version').props.style).backgroundColor)
  })

  it('uses a white icon on a themed host background by default', async () => {
    await renderCard(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback={{ buttonBackgroundColor: '#008080' }}
      />,
    )
    const face = await screen.findByTestId('bible-card-audio-face')
    expect(StyleSheet.flatten(face.props.style)).toMatchObject({ backgroundColor: '#008080' })
    expect(iconHasFill(palette.white)).toBe(true)
  })

  it('lets a host foreground color win', async () => {
    await renderCard(
      <BibleCard
        reference="JHN.1.1"
        versionId={111}
        audioPlayback={{ buttonBackgroundColor: '#008080', buttonForegroundColor: '#000000' }}
      />,
    )
    await screen.findByTestId('bible-card-audio-icon')
    expect(iconHasFill('#000000')).toBe(true)
  })

  it('exposes Play and Pause labels', async () => {
    await renderCard(<BibleCard reference="JHN.1.1" versionId={111} audioPlayback />)
    const button = await screen.findByLabelText(audioPlayLabel)
    fireEvent.press(button)
    await act(async () => {})
    expect(screen.getByLabelText(audioPauseLabel)).toBeTruthy()
  })

  it('shows the progress overlay only while playing', async () => {
    await renderCard(<BibleCard reference="JHN.1.1" versionId={111} audioPlayback />)
    const button = await screen.findByTestId('bible-card-audio')
    expect(screen.queryByTestId('bible-card-audio-progress')).toBeNull()
    fireEvent.press(button)
    await act(async () => {})
    expect(screen.getByTestId('bible-card-audio-progress')).toBeTruthy()
    fireEvent.press(button)
    await act(async () => {})
    expect(screen.queryByTestId('bible-card-audio-progress')).toBeNull()
  })

  it('shows the button after retry when the language lookup failed', async () => {
    const fetchStub = installBibleContentFetch({ versionStatus: 503 })
    render(<LanguageFilterCard permittedLanguageTags={['en']} />)
    expect(await screen.findByTestId('scripture-retry')).toBeTruthy()
    expect(screen.queryByTestId('bible-card-audio')).toBeNull()

    fetchStub.versionStatus = 200
    fireEvent.press(screen.getByTestId('scripture-retry'))
    expect(await screen.findByTestId('bible-card-audio')).toBeTruthy()
  })

  it('hides the button when permittedLanguageTags refuses every language', async () => {
    render(<LanguageFilterCard permittedLanguageTags={[]} />)
    await act(async () => {})
    await act(async () => {})
    expect(screen.queryByTestId('bible-card-audio')).toBeNull()
  })

  it('hides the button when the version language is not permitted', async () => {
    render(<LanguageFilterCard permittedLanguageTags={['es']} />)
    await act(async () => {})
    await act(async () => {})
    expect(screen.queryByTestId('bible-card-audio')).toBeNull()
  })

  it('stops playback when permitted languages refuse the version', async () => {
    const { rerender } = render(<LanguageFilterCard />)
    const button = await screen.findByTestId('bible-card-audio')
    fireEvent.press(button)
    await act(async () => {})
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('playing')

    rerender(<LanguageFilterCard permittedLanguageTags={[]} />)
    await act(async () => {})
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('idle')
    expect(screen.queryByTestId('bible-card-audio')).toBeNull()
  })

  it('hides the button on web', async () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'web',
    })
    await renderCard(<BibleCard reference="JHN.1.1" versionId={111} audioPlayback />)
    await act(async () => {})
    expect(screen.queryByTestId('bible-card-audio')).toBeNull()
  })

  it('keeps playback when a non-playing scoped card unmounts', async () => {
    function Scoped({ showSecond }: { showSecond: boolean }) {
      return (
        <BibleCardAudioPlaybackScope>
          <BibleCard reference="JHN.1.1" versionId={111} audioPlayback />
          {showSecond ? <BibleCard reference="JHN.1.1" versionId={111} audioPlayback /> : null}
        </BibleCardAudioPlaybackScope>
      )
    }
    const TestWrapper = wrapperWithAudio()
    const { rerender } = render(<Scoped showSecond />, { wrapper: TestWrapper })
    const buttons = await screen.findAllByTestId('bible-card-audio')
    const first = buttons[0]
    if (!first) {
      throw new Error('expected an audio button')
    }
    fireEvent.press(first)
    await act(async () => {})
    expect(first.props.accessibilityLabel).toBe(audioPauseLabel)
    rerender(<Scoped showSecond={false} />)
    await act(async () => {})
    expect(screen.getByLabelText(audioPauseLabel)).toBeTruthy()
  })

  it('stops playback when the scope becomes inactive', async () => {
    function Scoped({ active }: { active: boolean }) {
      return (
        <BibleCardAudioPlaybackScope active={active}>
          <BibleCard reference="JHN.1.1" versionId={111} audioPlayback />
        </BibleCardAudioPlaybackScope>
      )
    }
    const TestWrapper = wrapperWithAudio()
    const { rerender } = render(<Scoped active />, { wrapper: TestWrapper })
    const button = await screen.findByTestId('bible-card-audio')
    fireEvent.press(button)
    await act(async () => {})
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('playing')

    rerender(<Scoped active={false} />)
    await act(async () => {})
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('idle')
    expect(screen.getByLabelText(audioPlayLabel)).toBeTruthy()
  })

  describe('when the app changes state', () => {
    let changeHandler: ((state: string) => void) | undefined

    beforeEach(() => {
      resetBibleAudioSessionForTests()
      jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, handler) => {
        // SAFETY: test stub matches AppState's change listener signature.
        changeHandler = handler as (state: string) => void
        return { remove: jest.fn() }
      })
      transport = new FakeAudioTransport()
      setSharedBibleAudioPlayback(new BibleAudioPlayback(transport))
    })

    afterEach(() => {
      jest.restoreAllMocks()
    })

    it('stops playback when the app enters the background', async () => {
      await renderCard(<BibleCard reference="JHN.1.1" versionId={111} audioPlayback />)
      const button = await screen.findByTestId('bible-card-audio')
      fireEvent.press(button)
      await act(async () => {})
      expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('playing')

      act(() => {
        changeHandler?.('background')
      })
      expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('idle')
      expect(screen.getByLabelText(audioPlayLabel)).toBeTruthy()
    })

    it('keeps playback while the app is inactive', async () => {
      await renderCard(<BibleCard reference="JHN.1.1" versionId={111} audioPlayback />)
      const button = await screen.findByTestId('bible-card-audio')
      fireEvent.press(button)
      await act(async () => {})
      expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('playing')

      act(() => {
        changeHandler?.('inactive')
      })
      expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('playing')
      expect(screen.getByLabelText(audioPauseLabel)).toBeTruthy()
    })
  })

  it('stops playback when the playing scoped card unmounts', async () => {
    function Scoped({ showPlaying }: { showPlaying: boolean }) {
      return (
        <BibleCardAudioPlaybackScope>
          {showPlaying ? <BibleCard reference="JHN.1.1" versionId={111} audioPlayback /> : null}
        </BibleCardAudioPlaybackScope>
      )
    }
    const TestWrapper = wrapperWithAudio()
    const { rerender } = render(<Scoped showPlaying />, { wrapper: TestWrapper })
    const button = await screen.findByTestId('bible-card-audio')
    fireEvent.press(button)
    await act(async () => {})
    expect(button.props.accessibilityLabel).toBe(audioPauseLabel)
    rerender(<Scoped showPlaying={false} />)
    await act(async () => {})
    expect(getSharedBibleAudioPlayback().getSnapshot().status).toBe('idle')
  })
})

function LanguageFilterCard({
  permittedLanguageTags,
}: {
  permittedLanguageTags?: string[]
}): ReactNode {
  return (
    <YouVersionProvider
      appKey="test-key"
      theme="light"
      hookOverrides={{
        ...defaultHookOverrides,
        useAudioBibles: () => playableAudioBibles(),
      }}
      permittedLanguageTags={permittedLanguageTags}
    >
      <BibleCard reference="JHN.1.1" versionId={111} audioPlayback />
    </YouVersionProvider>
  )
}

function iconHasFill(color: string): boolean {
  return screen.getByTestId('bible-card-audio-icon').findAllByProps({ fill: color }).length > 0
}

function iconHasSize(size: number): boolean {
  return (
    screen.getByTestId('bible-card-audio-icon').findAllByProps({ width: size, height: size })
      .length > 0
  )
}

function glyphSlotsAreOverlaid(): boolean {
  const icon = screen.getByTestId('bible-card-audio-icon')
  const slots = icon.findAll((node) => node.parent === icon)
  if (slots.length !== 2) {
    return false
  }
  return slots.every((slot) => {
    // SAFETY: StyleSheet.flatten returns the merged RN style object for this node.
    const style = StyleSheet.flatten(slot.props.style) as TextStyle | undefined
    return style?.position === 'absolute' && style.top === 0 && style.left === 0
  })
}
