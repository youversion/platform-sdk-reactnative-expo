import { fireEvent, render, screen } from '@testing-library/react-native'
import { AccessibilityInfo, StyleSheet } from 'react-native'

import { youVersionProviderWrapper } from '../../test-utils/youversion-provider-wrapper'
import { UNTITLED_SERIF_FONT } from '../../lib/reader-fonts'
import { READER_LINE_SPACING } from '../../stores/types/reader-line-spacing'
import {
  TransportPauseIcon as PauseIcon,
  TransportPlayIcon as PlayIcon,
} from '../icons/transport-icons'
import type { ReaderRecording } from '../reader-audio-load'
import { ReaderLyricsView, type ReaderLyricsViewProps } from '../reader-lyrics-view'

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

describe('ReaderLyricsView — collapsed control', () => {
  it('shows Pause while playing', () => {
    show({ showsDrawer: false, isPlaying: true })
    const control = screen.getByTestId('readerAudioCollapsedPlayPause')
    expect(control.props.accessibilityLabel).toBe('Pause')
    expect(control.findAllByType(PauseIcon)).toHaveLength(1)
    expect(control.findAllByType(PlayIcon)).toHaveLength(0)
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
    expect(control.findAllByType(PauseIcon)).toHaveLength(0)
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
})

describe('ReaderLyricsView — sleep timer', () => {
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
