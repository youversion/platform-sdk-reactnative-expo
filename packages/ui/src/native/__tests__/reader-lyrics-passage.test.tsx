import { fireEvent, render, screen } from '@testing-library/react-native'
import { StyleSheet, View } from 'react-native'
import type { ReactTestInstance } from 'react-test-renderer'

import { LocaleProvider } from '../../i18n/locale-context'
import { UNTITLED_SERIF_FONT } from '../../lib/reader-fonts'
import { READER_LINE_SPACING } from '../../stores/types/reader-line-spacing'
import { getTokens } from '../../theme'
import type { TimedVerse } from '../bible-audio-clip'
import { ReaderLyricsPassage } from '../reader-lyrics-passage'
import { parsePassage } from '../scripture/parse-passage'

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
          fontSize={16}
          fontFamily={UNTITLED_SERIF_FONT}
          lineSpacing={READER_LINE_SPACING.DEFAULT}
        />
      </LocaleProvider>,
    )

    for (const node of screen.UNSAFE_getAllByType(View)) {
      if (!node.props.onLayout) {
        continue
      }
      fireEvent(node, 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: layoutHeight(node) } },
      })
    }

    expect(screen.queryByText('The heading')).toBeNull()
    expect(screen.getAllByText('16').length).toBeGreaterThan(0)
    const loved = screen.getAllByText('Loved')
    const colors = loved.map((node) => StyleSheet.flatten(node.props.style)?.color)
    expect(colors).toContain(getTokens('light').wj)
  })
})

function layoutHeight(node: ReactTestInstance): number {
  const style = StyleSheet.flatten(node.props.style)
  if (style?.maxWidth === 620) {
    return 40
  }
  return 400
}
