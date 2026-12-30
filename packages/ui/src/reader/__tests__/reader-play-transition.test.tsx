import { act, render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'

import {
  mockWindowDimensions,
  resetMockWindowDimensions,
} from '../../../jest.window-dimensions-mock'
import { youVersionProviderWrapper } from '../../test-utils/youversion-provider-wrapper'
import { BibleReaderToolbar } from '../bible-reader-toolbar'
import type { ReaderPlayPresentation } from '../reader-audio-availability'
import { ReaderLyricsController } from '../lyrics/reader-lyrics-controller'
import { toolbarSlotLayout } from '../use-reader-play-transition'

const live = { controller: new ReaderLyricsController(), ownerId: 'test' }
const noop = () => {}

function toolbar(audioPresentation: ReaderPlayPresentation, chrome: 'full' | 'bottom' = 'full') {
  return (
    <BibleReaderToolbar
      bookLabel="John"
      isBookTitleLoading={false}
      chapter="1"
      versionLabel="NIV"
      isVersionLoading={false}
      showAuth={false}
      signedIn={false}
      canGoPrevious
      canGoNext
      onPreviousChapterPress={noop}
      onNextChapterPress={noop}
      onChapterPress={noop}
      onVersionPress={noop}
      onSearchPress={noop}
      onSettingsPress={noop}
      onOpenAudio={noop}
      audioDrawer
      audioLive={live}
      audioPresentation={audioPresentation}
      toolbarPlacement={chrome === 'bottom' ? 'bottom' : 'top'}
      chrome={chrome}
    />
  )
}

/** Row space a slot takes: its width plus the 8pt gap, less what its margin takes back. */
function room(testID: string): number {
  const slot = screen.queryByTestId(testID)
  if (slot === null) {
    return 0
  }
  const { width, marginStart = 0, marginEnd = 0 } = StyleSheet.flatten(slot.props.style)
  return width + 8 + marginStart + marginEnd
}
const playRoom = () => room('readerAudioPlaySlot')
const searchRoom = () => room('readerToolbarSearchSlot')

async function mount(presentation: ReaderPlayPresentation, chrome?: 'bottom') {
  const view = render(toolbar(presentation, chrome), {
    wrapper: youVersionProviderWrapper('light'),
  })
  await act(async () => {})
  return (next: ReaderPlayPresentation) => view.rerender(toolbar(next, chrome))
}

beforeEach(() => {
  mockWindowDimensions.width = 375
})

afterEach(() => {
  resetMockWindowDimensions()
})

// Jest's Reanimated mock finishes every animation at once, so the frames between are checked through the layout.
describe('Play and Search in the drawer toolbar', () => {
  it.each([0, 0.25, 0.5, 0.9, 1])('take one slot between them at %d', (open) => {
    const play = toolbarSlotLayout(open, 44, 8)
    const search = toolbarSlotLayout(1 - open, 44, 8)
    expect(play.width + play.margin + search.width + search.margin + 2 * 8).toBeCloseTo(52)
  })

  it('shrinks the button with its slot, so its shadow is never clipped', () => {
    const layout = toolbarSlotLayout(0.5, 44, 8)
    expect(layout.transform).toEqual([{ scale: 0.5 }])
    expect(layout).not.toHaveProperty('overflow')
  })

  it.each([
    { change: 'Play enters', from: 'hidden', to: 'enabled' },
    { change: 'Play leaves', from: 'enabled', to: 'hidden' },
  ] as const)('leaves one of them when $change', async ({ from, to }) => {
    const show = await mount(from)
    expect([playRoom(), searchRoom()]).toEqual(from === 'hidden' ? [0, 52] : [52, 0])
    show(to)
    expect([playRoom(), searchRoom()]).toEqual(to === 'hidden' ? [0, 52] : [52, 0])
  })

  it('keeps the version capsule still while Play enters the bottom bar', async () => {
    const versionWidth = () =>
      StyleSheet.flatten(screen.getByTestId('reader-toolbar-version').props.style).width
    const show = await mount('hidden', 'bottom')
    const before = versionWidth()
    show('enabled')
    expect(playRoom()).toBe(52)
    expect(versionWidth()).toBe(before)
  })
})
