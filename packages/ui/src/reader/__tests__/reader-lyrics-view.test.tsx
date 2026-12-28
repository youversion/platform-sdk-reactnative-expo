import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { AccessibilityInfo, StyleSheet } from 'react-native'

import {
  mockWindowDimensions,
  resetMockWindowDimensions,
} from '../../../jest.window-dimensions-mock'
import { youVersionProviderWrapper } from '../../test-utils/youversion-provider-wrapper'
import { UNTITLED_SERIF_FONT } from '../../lib/reader-fonts'
import { getTokens } from '../../theme/index'
import { BIBLE_CARD_AUDIO_PROGRESS_COLOR } from '../../theme/bible-card-audio'
import { READER_LINE_SPACING } from '../../stores/types/reader-line-spacing'
import {
  TransportNowPlayingIcon as NowPlayingIcon,
  TransportPauseIcon as PauseIcon,
  TransportPlayIcon as PlayIcon,
} from '../../components/icons/transport-icons'
import type { ReaderRecording } from '../reader-audio-load'
import { ReaderLyricsView, type ReaderLyricsViewProps } from '../lyrics/reader-lyrics-view'

function recording(id: string): ReaderRecording {
  return {
    id,
    title: `Narrator ${id}`,
    copyright: null,
    dramatized: false,
    clip: { url: `https://audio.test/${id}.mp3`, startSeconds: 0, endSeconds: 20 },
    verses: [
      { verses: [1], startSeconds: 0, endSeconds: 10 },
      { verses: [2], startSeconds: 10, endSeconds: 20 },
    ],
  }
}

function props(overrides: Partial<ReaderLyricsViewProps> = {}): ReaderLyricsViewProps {
  const first = recording('a')
  return {
    title: 'John 1',
    versionLabel: 'NIV',
    blocks: [],
    rtl: false,
    book: 'JHN',
    chapter: '1',
    fontSize: 16,
    fontFamily: UNTITLED_SERIF_FONT,
    lineSpacing: READER_LINE_SPACING.DEFAULT,
    verse: first.verses[0] ?? null,
    position: 0,
    isPlaying: false,
    showsDrawer: true,
    changingChapter: false,
    rate: 1,
    sleepMinutes: null,
    recording: first,
    recordings: [first],
    narratorsPending: false,
    canPreviousChapter: true,
    canNextChapter: true,
    canPreviousVerse: false,
    canNextVerse: true,
    previousVerseTarget: null,
    nextVerseTarget: first.verses[1] ?? null,
    onBack: jest.fn(),
    onToggleDrawer: jest.fn(),
    onTogglePlay: jest.fn(),
    onPreviousVerse: jest.fn(),
    onNextVerse: jest.fn(),
    onPreviousChapter: jest.fn(),
    onNextChapter: jest.fn(),
    onSeek: jest.fn(),
    onRate: jest.fn(),
    onSleep: jest.fn(),
    onSelectNarrator: jest.fn(),
    ...overrides,
  }
}

function show(overrides: Partial<ReaderLyricsViewProps> = {}) {
  return render(<ReaderLyricsView {...props(overrides)} />, {
    wrapper: youVersionProviderWrapper('light'),
  })
}

describe('ReaderLyricsView — narrator picker', () => {
  it('hides Switch Narrator while only one narrator can play', () => {
    show()
    expect(screen.queryByTestId('readerAudioNarrator')).toBeNull()
  })

  it('shows Switch Narrator once a second narrator can play', () => {
    show({ recordings: [recording('a'), recording('b')] })
    expect(screen.getByTestId('readerAudioNarrator')).toBeTruthy()
  })
})

describe('ReaderLyricsView — narrator row while alternates load', () => {
  it('holds the row without an action while more narrators may arrive', () => {
    show({ narratorsPending: true })
    expect(screen.queryByTestId('readerAudioNarrator')).toBeNull()
    const held = screen.getByTestId('readerAudioNarratorPlaceholder', {
      includeHiddenElements: true,
    })
    expect(held.props.accessibilityElementsHidden).toBe(true)
    expect(StyleSheet.flatten(held.props.style).opacity).toBe(0)
  })

  it('drops the held row once loading ends with one narrator', () => {
    show({ narratorsPending: false })
    expect(
      screen.queryByTestId('readerAudioNarratorPlaceholder', { includeHiddenElements: true }),
    ).toBeNull()
  })

  it('shows the picker in place of the held row once a second narrator arrives', () => {
    show({ narratorsPending: true, recordings: [recording('a'), recording('b')] })
    expect(screen.getByTestId('readerAudioNarrator')).toBeTruthy()
    expect(
      screen.queryByTestId('readerAudioNarratorPlaceholder', { includeHiddenElements: true }),
    ).toBeNull()
  })
})

describe('ReaderLyricsView — collapsed control', () => {
  it('shows the now-playing bars while playing', () => {
    show({ showsDrawer: false, isPlaying: true })
    const control = screen.getByTestId('readerAudioCollapsedPlayPause')
    expect(control.props.accessibilityLabel).toBe('Pause')
    expect(control.findAllByType(NowPlayingIcon)).toHaveLength(1)
    expect(control.findAllByType(PlayIcon)).toHaveLength(0)
    expect(control.findAllByType(NowPlayingIcon)[0]?.props.color).toBe(BIBLE_CARD_AUDIO_PROGRESS_COLOR)
  })

  it('ignores Play while the next chapter loads', () => {
    const onTogglePlay = jest.fn()
    show({ showsDrawer: false, changingChapter: true, onTogglePlay })
    const control = screen.getByTestId('readerAudioCollapsedPlayPause')
    expect(control.props.accessibilityState).toMatchObject({ disabled: true })
    fireEvent.press(control)
    expect(onTogglePlay).not.toHaveBeenCalled()
  })

  it('shows Play while paused', () => {
    show({ showsDrawer: false, isPlaying: false })
    const control = screen.getByTestId('readerAudioCollapsedPlayPause')
    expect(control.props.accessibilityLabel).toBe('Play')
    expect(control.findAllByType(PlayIcon)).toHaveLength(1)
    expect(control.findAllByType(NowPlayingIcon)).toHaveLength(0)
    expect(control.findAllByType(PlayIcon)[0]?.props.color).toBe(BIBLE_CARD_AUDIO_PROGRESS_COLOR)
  })

  it('keeps the expanded play control on the canvas color, not orange progress', () => {
    const tokens = getTokens('light')
    show({ showsDrawer: true, isPlaying: false })
    const expandedPlay = screen.getByTestId('readerAudioPlayPause').findAllByType(PlayIcon)[0]
    expect(expandedPlay?.props.color).toBe(tokens.background)
    expect(expandedPlay?.props.color).not.toBe(BIBLE_CARD_AUDIO_PROGRESS_COLOR)
  })

  it('keeps the expanded pause control on the canvas color, not orange progress', () => {
    const tokens = getTokens('light')
    show({ showsDrawer: true, isPlaying: true })
    const expandedPause = screen.getByTestId('readerAudioPlayPause').findAllByType(PauseIcon)[0]
    expect(expandedPause?.props.color).toBe(tokens.background)
    expect(expandedPause?.props.color).not.toBe(BIBLE_CARD_AUDIO_PROGRESS_COLOR)
  })
})

describe('ReaderLyricsView — chapter loading', () => {
  it('keeps the chapter skips live and disables what belongs to the old recording', () => {
    const onNextChapter = jest.fn()
    const onPreviousChapter = jest.fn()
    const onTogglePlay = jest.fn()
    const onNextVerse = jest.fn()
    show({ changingChapter: true, onNextChapter, onPreviousChapter, onTogglePlay, onNextVerse })

    expect(screen.getByTestId('readerAudioChapterLoading')).toBeTruthy()
    expect(screen.queryByTestId('readerAudioPosition')).toBeNull()
    fireEvent.press(screen.getByTestId('readerAudioNextChapter'))
    fireEvent.press(screen.getByTestId('readerAudioPreviousChapter'))
    expect(onNextChapter).toHaveBeenCalledTimes(1)
    expect(onPreviousChapter).toHaveBeenCalledTimes(1)

    fireEvent.press(screen.getByTestId('readerAudioPlayPause'))
    fireEvent.press(screen.getByTestId('readerAudioNextVerse'))
    expect(onTogglePlay).not.toHaveBeenCalled()
    expect(onNextVerse).not.toHaveBeenCalled()
  })

  it('announces loading once per chapter change', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {})
    announce.mockClear()
    const view = show({ changingChapter: true })
    view.rerender(<ReaderLyricsView {...props({ changingChapter: true, position: 3 })} />)
    expect(announce).toHaveBeenCalledTimes(1)
    expect(announce).toHaveBeenCalledWith('Loading')

    view.rerender(<ReaderLyricsView {...props({ changingChapter: false })} />)
    view.rerender(<ReaderLyricsView {...props({ changingChapter: true })} />)
    expect(announce).toHaveBeenCalledTimes(2)
    announce.mockRestore()
  })
})

describe('ReaderLyricsView — scrubber accessibility', () => {
  it('reports the position and seeks on increment and decrement', () => {
    const onSeek = jest.fn()
    show({ position: 5, onSeek })
    const scrubber = screen.getByTestId('readerAudioPosition')
    expect(scrubber.props.accessibilityValue).toEqual({ min: 0, max: 20, now: 5 })

    fireEvent(scrubber, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } })
    expect(onSeek).toHaveBeenLastCalledWith(20)
    fireEvent(scrubber, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } })
    expect(onSeek).toHaveBeenLastCalledWith(0)
  })
})

describe('ReaderLyricsView — scrubber drag', () => {
  // The hit area is 216 wide: a 200pt track plus half a 16pt thumb at each end.
  const touch = (locationX: number) => ({ nativeEvent: { locationX } })

  function layOut() {
    const scrubber = screen.getByTestId('readerAudioPosition')
    fireEvent(scrubber, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 216, height: 36 } } })
    return scrubber
  }

  it('seeks to a tapped point', () => {
    const onSeek = jest.fn()
    show({ position: 5, onSeek })
    const scrubber = layOut()

    fireEvent(scrubber, 'responderGrant', touch(158))
    fireEvent(scrubber, 'responderRelease', touch(158))

    expect(onSeek).toHaveBeenCalledTimes(1)
    expect(onSeek).toHaveBeenCalledWith(15)
  })

  it('moves the thumb and clocks while dragging, then seeks once on release', () => {
    const onSeek = jest.fn()
    show({ position: 5, onSeek })
    const scrubber = layOut()
    expect(StyleSheet.flatten(screen.getByTestId('readerAudioScrubThumb').props.style)).toMatchObject({
      start: '25%',
    })

    fireEvent(scrubber, 'responderGrant', touch(108))
    fireEvent(scrubber, 'responderMove', touch(158))
    expect(onSeek).not.toHaveBeenCalled()
    expect(StyleSheet.flatten(screen.getByTestId('readerAudioScrubThumb').props.style)).toMatchObject({
      start: '75%',
    })
    expect(screen.getByText('0:15')).toBeTruthy()
    expect(scrubber.props.accessibilityValue).toEqual({ min: 0, max: 20, now: 15 })

    fireEvent(scrubber, 'responderMove', touch(500))
    fireEvent(scrubber, 'responderRelease', touch(500))
    expect(onSeek).toHaveBeenCalledTimes(1)
    expect(onSeek).toHaveBeenCalledWith(20)
  })
  it('drops a drag when the narrator changes before release', () => {
    const onSeek = jest.fn()
    const view = show({ position: 5, onSeek })
    fireEvent(layOut(), 'responderGrant', touch(158))

    const replacement = recording('b')
    view.rerender(
      <ReaderLyricsView {...props({ position: 5, onSeek, recording: replacement, recordings: [replacement] })} />,
    )
    const scrubber = screen.getByTestId('readerAudioPosition')
    expect(scrubber.props.accessibilityValue).toEqual({ min: 0, max: 20, now: 5 })
    fireEvent(scrubber, 'responderRelease', touch(158))

    expect(onSeek).not.toHaveBeenCalled()
  })

  it('clears a scrub when chapter loading removes the scrubber', () => {
    const onSeek = jest.fn()
    const onScrubbingChange = jest.fn()
    const view = show({ position: 5, onSeek, onScrubbingChange })
    fireEvent(layOut(), 'responderGrant', touch(158))
    expect(onScrubbingChange).toHaveBeenLastCalledWith(true)

    view.rerender(
      <ReaderLyricsView {...props({ position: 5, onSeek, onScrubbingChange, changingChapter: true })} />,
    )

    expect(screen.queryByTestId('readerAudioPosition')).toBeNull()
    expect(onScrubbingChange).toHaveBeenLastCalledWith(false)
    expect(onSeek).not.toHaveBeenCalled()
  })
})

describe('ReaderLyricsView — sleep timer', () => {
  afterEach(() => {
    resetMockWindowDimensions()
  })

  it('shows an outline clock and reads Off while no timer is set', () => {
    show({ sleepMinutes: null })
    const trigger = screen.getByTestId('readerAudioSleepTimer')
    expect(trigger.props.accessibilityLabel).toBe('Sleep Timer')
    expect(trigger.props.accessibilityValue).toEqual({ text: 'Off' })
    expect(screen.queryByTestId('readerAudioSleepTimerArmed', { includeHiddenElements: true })).toBeNull()
  })

  it('fills the clock and reads the length, without printing it, once a timer is set', () => {
    show({ sleepMinutes: 15 })
    const trigger = screen.getByTestId('readerAudioSleepTimer')
    expect(trigger.props.accessibilityValue).toEqual({ text: '15 minutes' })
    expect(screen.getByTestId('readerAudioSleepTimerArmed', { includeHiddenElements: true })).toBeTruthy()
    expect(screen.queryByText('15 minutes')).toBeNull()
  })

  it('caps the open menu to the screen and scrolls it, so every row is reachable in landscape', () => {
    mockWindowDimensions.width = 852
    mockWindowDimensions.height = 300
    show()
    fireEvent.press(screen.getByTestId('readerAudioSleepTimer'))
    const options = screen.getByTestId('readerAudioSleepOptions')
    // 300pt tall, minus the popover's margins, padding and border; seven rows need 308.
    expect(StyleSheet.flatten(options.props.style).maxHeight).toBe(270)
  })

  it('leaves room for all seven rows on a portrait phone', () => {
    mockWindowDimensions.height = 844
    show()
    fireEvent.press(screen.getByTestId('readerAudioSleepTimer'))
    const options = screen.getByTestId('readerAudioSleepOptions')
    expect(StyleSheet.flatten(options.props.style).maxHeight).toBeGreaterThan(7 * 44)
    expect(screen.getByText('Off')).toBeTruthy()
    expect(screen.getByText('2 hours')).toBeTruthy()
  })
})

describe('ReaderLyricsView — passage', () => {
  it('waits while the chapter text loads', () => {
    show({ blocks: null })
    expect(screen.getByTestId('readerLyricsTextLoading')).toBeTruthy()
  })

  it('shows an empty listen surface, not a spinner, for a chapter with no text', () => {
    show({ blocks: [], verse: null, recording: { ...recording('a'), verses: [] } })
    expect(screen.queryByTestId('readerLyricsTextLoading')).toBeNull()
    expect(screen.getByTestId('readerAudioPlayPause')).toBeTruthy()
  })
})

describe('ReaderLyricsView — verse label', () => {
  it.each([
    [[3], 'Verse 3'],
    [[1, 2, 3], 'Verses 1–3'],
    [[4, 6], 'Verses 4, 6'],
    [[1, 2, 5, 7, 8], 'Verses 1–2, 5, 7–8'],
  ])('labels cue verses %j as %s', (verses, label) => {
    show({ verse: { verses, startSeconds: 0, endSeconds: 10 } })
    expect(screen.getByText(label)).toBeTruthy()
  })
})

describe('ReaderLyricsView — touch targets', () => {
  // Jest runs as iOS: every small control should reach 44pt without drawing larger.
  function reach(testID: string) {
    const node = screen.getByTestId(testID)
    const style = StyleSheet.flatten(node.props.style)
    const slop = node.props.hitSlop
    return {
      width: style.width + slop.left + slop.right,
      height: (style.height ?? style.minHeight) + slop.top + slop.bottom,
    }
  }

  it('grows the compact Play to 44pt tall', () => {
    show({ showsDrawer: false })
    expect(reach('readerAudioCollapsedPlayPause')).toEqual({ width: 44, height: 44 })
  })

  it('grows the speed and clock triggers to 44pt wide', () => {
    show()
    expect(reach('readerAudioSpeed')).toEqual({ width: 44, height: 44 })
    expect(reach('readerAudioSleepTimer')).toEqual({ width: 44, height: 44 })
  })

  it('draws the copyright row tight but keeps a 44pt touch target', () => {
    show()
    const row = screen.getByTestId('readerAudioAttribution')
    const style = StyleSheet.flatten(row.props.style)
    expect(style.minHeight).toBe(32)
    expect(style.marginTop).toBeUndefined()
    expect(style.minHeight + row.props.hitSlop.top + row.props.hitSlop.bottom).toBe(44)
  })

  it('grows the scrubber strip to 44pt tall', () => {
    show()
    const scrubber = screen.getByTestId('readerAudioPosition')
    const slop = scrubber.props.hitSlop
    expect(StyleSheet.flatten(scrubber.props.style).height + slop.top + slop.bottom).toBe(44)
  })
})

describe('ReaderLyricsView — skip feedback', () => {
  // Pressability needs a full touch event to enter its pressed state.
  const press = () => ({
    persist: () => {},
    nativeEvent: {
      changedTouches: [],
      identifier: 0,
      locationX: 0,
      locationY: 0,
      pageX: 0,
      pageY: 0,
      target: 0,
      timestamp: Date.now(),
      touches: [],
    },
    currentTarget: { measure: () => {} },
  })
  const fill = (testID: string) =>
    StyleSheet.flatten(screen.getByTestId(testID).props.style).backgroundColor

  it.each([
    'readerAudioPreviousChapter',
    'readerAudioPreviousVerse',
    'readerAudioNextVerse',
    'readerAudioNextChapter',
  ])('fills %s while pressed, like the drawer chevrons', async (testID) => {
    show({ canPreviousVerse: true })
    expect(fill(testID)).toBeUndefined()
    fireEvent(screen.getByTestId(testID), 'responderGrant', press())
    expect(fill(testID)).toBe(getTokens('light').accent)
    fireEvent(screen.getByTestId(testID), 'responderRelease', press())
    await waitFor(() => expect(fill(testID)).toBeUndefined())
  })
})

describe('ReaderLyricsView — control labels', () => {
  it('names the speed menu and keeps the rate as its value', () => {
    show({ rate: 1.5 })
    const speed = screen.getByTestId('readerAudioSpeed')
    expect(speed.props.accessibilityLabel).toBe('Playback speed')
    expect(speed.props.accessibilityValue).toEqual({ text: '1.5×' })
  })

  it('names verse steps that have no verse to land on', () => {
    show({ previousVerseTarget: null, nextVerseTarget: null, canNextVerse: false })
    expect(screen.getByTestId('readerAudioPreviousVerse').props.accessibilityLabel).toBe('Previous verse')
    expect(screen.getByTestId('readerAudioNextVerse').props.accessibilityLabel).toBe('Next verse')
  })
})
