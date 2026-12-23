import { fireEvent, render, screen } from '@testing-library/react-native'
import { Pressable, Text } from 'react-native'

import type { FootnoteData } from '../../../types/bible-ui-types'
import { usePassageFootnote, type PassageFootnoteInput } from '../use-passage-footnote'

const NOTE: FootnoteData = {
  verseNum: '1',
  notes: ['Or At first'],
  verseHtml: 'In the beginning',
}

const openOnRender: boolean[] = []

function Probe(input: PassageFootnoteInput) {
  const { isFootnoteOpen, openFootnote } = usePassageFootnote(input)
  openOnRender.push(isFootnoteOpen)
  return (
    <>
      <Text testID="footnote-open">{isFootnoteOpen ? 'open' : 'closed'}</Text>
      <Pressable testID="open-footnote" onPress={() => openFootnote(NOTE)} />
    </>
  )
}

const DAY_1: PassageFootnoteInput = {
  passageId: 'JHN.1.1',
  versionId: 3034,
  versionRefused: false,
  permittedLanguageTags: undefined,
}

describe('usePassageFootnote', () => {
  beforeEach(() => {
    openOnRender.length = 0
  })

  it('closes on the passage-change render and stays closed when the original passage returns', () => {
    const view = render(<Probe {...DAY_1} />)
    fireEvent.press(screen.getByTestId('open-footnote'))
    expect(screen.getByTestId('footnote-open')).toHaveTextContent('open')

    openOnRender.length = 0
    view.rerender(<Probe {...DAY_1} passageId="JHN.3.16" />)

    expect(openOnRender.length).toBeGreaterThan(0)
    for (const isOpen of openOnRender) {
      expect(isOpen).toBe(false)
    }

    view.rerender(<Probe {...DAY_1} />)
    expect(screen.getByTestId('footnote-open')).toHaveTextContent('closed')
  })

  it('closes when permitted languages switch from omitted to empty', () => {
    const view = render(<Probe {...DAY_1} />)
    fireEvent.press(screen.getByTestId('open-footnote'))
    expect(screen.getByTestId('footnote-open')).toHaveTextContent('open')

    view.rerender(<Probe {...DAY_1} permittedLanguageTags={[]} />)
    expect(screen.getByTestId('footnote-open')).toHaveTextContent('closed')
  })

  it('keeps an open footnote when the language list is recreated with the same values', () => {
    const view = render(<Probe {...DAY_1} permittedLanguageTags={['en']} />)
    fireEvent.press(screen.getByTestId('open-footnote'))
    expect(screen.getByTestId('footnote-open')).toHaveTextContent('open')

    view.rerender(<Probe {...DAY_1} permittedLanguageTags={['en']} />)
    expect(screen.getByTestId('footnote-open')).toHaveTextContent('open')
  })
})
