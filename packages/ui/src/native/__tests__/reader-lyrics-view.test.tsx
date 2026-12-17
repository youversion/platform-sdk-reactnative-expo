import { fireEvent, render, screen } from '@testing-library/react-native'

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

  it('shows Play while paused', () => {
    show({ showsDrawer: false, isPlaying: false })
    const control = screen.getByTestId('readerAudioCollapsedPlayPause')
    expect(control.props.accessibilityLabel).toBe('Play')
    expect(control.findAllByType(PlayIcon)).toHaveLength(1)
    expect(control.findAllByType(PauseIcon)).toHaveLength(0)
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
