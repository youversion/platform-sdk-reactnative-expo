import { fireEvent, render, screen, within } from '@testing-library/react-native'
import { StyleSheet, View } from 'react-native'
import type { ReactTestInstance } from 'react-test-renderer'

import { LocaleProvider } from '../../i18n/locale-context'
import { UNTITLED_SERIF_FONT } from '../../lib/reader-fonts'
import { READER_LINE_SPACING } from '../../stores/types/reader-line-spacing'
import { getTokens } from '../../theme/index'
import type { TimedVerse } from '../../audio/bible-audio-clip'
import { ReaderLyricsPassage } from '../lyrics/reader-lyrics-passage'
import { parsePassage } from '../../scripture/parse-passage'

const verse: TimedVerse = { verses: [16], startSeconds: 0, endSeconds: 8 }

describe('reader lyrics passage', () => {
  it('draws the verse number and words of Jesus, and leaves the heading out', () => {
    const chapter = parsePassage(
      '<div><div class="s1 yv-h">The heading</div>' +
        '<div class="p"><span class="yv-v" v="16"></span><span class="yv-vlbl">16</span>' +
        '<span class="wj">Loved</span> the world</div></div>',
    )
    render(
      <LocaleProvider locale="en">
        <ReaderLyricsPassage
          blocks={chapter.blocks}
          rtl={false}
          book="JHN"
          chapter="3"
          verse={verse}
          position={1}
          playing={false}
          reduceMotion
          rate={1}
          fontSize={16}
          fontFamily={UNTITLED_SERIF_FONT}
          lineSpacing={READER_LINE_SPACING.DEFAULT}
        />
      </LocaleProvider>,
    )

    layOut()

    expect(screen.queryByText('The heading')).toBeNull()
    expect(screen.getAllByText('16').length).toBeGreaterThan(0)
    const loved = screen.getAllByText('Loved')
    const colors = loved.map((node) => StyleSheet.flatten(node.props.style)?.color)
    expect(colors).toContain(getTokens('light').wj)
  })
})

function layOut(): void {
  for (const node of screen.UNSAFE_getAllByType(View)) {
    if (!node.props.onLayout) {
      continue
    }
    fireEvent(node, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: layoutHeight(node) } },
    })
  }
}

function layoutHeight(node: ReactTestInstance): number {
  const style = StyleSheet.flatten(node.props.style)
  if (style?.maxWidth === 620) {
    return 40
  }
  return 400
}

describe('reader lyrics passage — verse changes', () => {
  const chapter = parsePassage(
    '<div><div class="p">' +
      '<span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>First ' +
      '<span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>Second ' +
      '<span class="yv-v" v="3"></span><span class="yv-vlbl">3</span>Third</div></div>',
  )
  const at = (n: number): TimedVerse => ({ verses: [n], startSeconds: n * 5, endSeconds: n * 5 + 5 })

  function passage(shown: TimedVerse, blocks = chapter.blocks) {
    return (
      <LocaleProvider locale="en">
        <ReaderLyricsPassage
          blocks={blocks}
          rtl={false}
          book="JHN"
          chapter="1"
          verse={shown}
          position={shown.startSeconds}
          playing={false}
          reduceMotion={false}
          rate={1}
          fontSize={16}
          fontFamily={UNTITLED_SERIF_FONT}
          lineSpacing={READER_LINE_SPACING.DEFAULT}
        />
      </LocaleProvider>
    )
  }

  it('shows refreshed text for the same verse without another layout or a verse change', () => {
    const refreshed = parsePassage(
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>Newer</div></div>',
    )
    const view = render(passage(at(1)))
    layOut()

    view.rerender(passage(at(1), refreshed.blocks))

    const shown = within(screen.getByTestId('readerLyricsVerse'))
    expect(shown.getByText('Newer')).toBeTruthy()
    expect(shown.queryByText('First')).toBeNull()
    expect(screen.queryByTestId('readerLyricsOutgoing')).toBeNull()
  })

  it('lands on the latest verse at rest when a new one arrives mid-change', () => {
    const view = render(passage(at(1)))
    layOut()

    view.rerender(passage(at(2)))
    layOut()
    expect(screen.getByTestId('readerLyricsOutgoing')).toBeTruthy()

    view.rerender(passage(at(3)))
    layOut()
    expect(screen.queryByTestId('readerLyricsOutgoing')).toBeNull()
    expect(screen.getAllByText('Third').length).toBeGreaterThan(0)
  })
})
