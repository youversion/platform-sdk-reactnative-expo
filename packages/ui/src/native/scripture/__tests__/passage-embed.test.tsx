import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import type { FootnoteData } from '../../../types/bible-ui-types'
import type { ReactNode } from 'react'
import { StyleSheet, Text, View, type TextStyle } from 'react-native'
import type { ReactTestInstance } from 'react-test-renderer'

import en from '../../../i18n/locales/en.json'
import es from '../../../i18n/locales/es.json'
import {
  installBibleContentFetch,
  type BibleContentFetchStub,
} from '../../../test-utils/stub-bible-content-fetch'
import { youVersionProviderWrapper } from '../../../test-utils/youversion-provider-wrapper'
import { YouVersionProvider } from '../../youversion-provider'
import { PassageEmbed } from '../passage-embed'

const wrapper = youVersionProviderWrapper()

function fontSizeOf(node: ReactTestInstance): number | undefined {
  let current: ReactTestInstance | null = node
  while (current !== null) {
    const size = flattenedTextStyle(current).fontSize
    if (size !== undefined) {
      return size
    }
    current = current.parent
  }
  return undefined
}

function fontFamilyOf(node: ReactTestInstance): string | undefined {
  let current: ReactTestInstance | null = node
  while (current !== null) {
    const family = flattenedTextStyle(current).fontFamily
    if (family !== undefined) {
      return family
    }
    current = current.parent
  }
  return undefined
}

function flattenedTextStyle(node: ReactTestInstance): TextStyle {
  // SAFETY: StyleSheet.flatten returns the merged RN style object for this node.
  return (StyleSheet.flatten(node.props.style) ?? {}) as TextStyle
}

describe('PassageEmbed', () => {
  let fetchStub: BibleContentFetchStub

  beforeEach(() => {
    fetchStub = installBibleContentFetch()
  })

  afterEach(() => {
    fetchStub.restore()
  })

  it('draws the requested verse and its verse number from the chapter', async () => {
    const { getByText, queryByText } = render(
      <PassageEmbed
        reference="JHN.3.16"
        versionId={3034}
        highlights={[]}
        fontSize={16}
        font="serif"
        headings
      />,
      { wrapper },
    )

    await waitFor(() => {
      expect(getByText('For God so loved')).toBeTruthy()
    })
    expect(getByText('16')).toBeTruthy()
    expect(queryByText('In the beginning')).toBeNull()
    expect(fetchStub.urls.some((url) => url.includes('/v1/bibles/3034/passages/JHN.3?'))).toBe(true)
    expect(fetchStub.urls.some((url) => url.includes('/passages/JHN.3.16'))).toBe(false)
    expect(fontSizeOf(getByText('For God so loved'))).toBe(16)
  })

  describe('a verse range', () => {
    const RANGE_HTML =
      '<div><div class="p"><span class="yv-v" v="15"></span><span class="yv-vlbl">15</span>Before</div>' +
      '<div class="s1 yv-h">God’s love</div>' +
      '<div class="p"><span class="yv-v" v="16"></span><span class="yv-vlbl">16</span>First in range ' +
      '<span class="yv-v" v="17"></span><span class="yv-vlbl">17</span>Last in range ' +
      '<span class="yv-v" v="18"></span><span class="yv-vlbl">18</span>After</div></div>'

    it.each([true, false])('draws only its verses, with headings %s', async (headings) => {
      fetchStub.html = RANGE_HTML
      const { getByText, queryByText } = render(
        <PassageEmbed
          reference="JHN.3.16-17"
          versionId={3034}
          highlights={[]}
          fontSize={16}
          font="serif"
          headings={headings}
        />,
        { wrapper },
      )

      await waitFor(() => {
        expect(getByText('First in range ', { exact: false })).toBeTruthy()
      })
      expect(getByText('Last in range ', { exact: false })).toBeTruthy()
      expect(queryByText('Before', { exact: false })).toBeNull()
      expect(queryByText('After', { exact: false })).toBeNull()
      expect(queryByText('God’s love') !== null).toBe(headings)
    })

    it('reuses the chapter when the reference moves inside it', async () => {
      fetchStub.html = RANGE_HTML
      const view = render(
        <PassageEmbed
          reference="JHN.3.16"
          versionId={3034}
          highlights={[]}
          fontSize={16}
          font="serif"
          headings
        />,
        { wrapper },
      )
      await waitFor(() => {
        expect(view.getByText('First in range ', { exact: false })).toBeTruthy()
      })

      view.rerender(
        <PassageEmbed
          reference="JHN.3.17"
          versionId={3034}
          highlights={[]}
          fontSize={16}
          font="serif"
          headings
        />,
      )

      await waitFor(() => {
        expect(view.getByText('Last in range ', { exact: false })).toBeTruthy()
      })
      expect(view.queryByText('First in range ', { exact: false })).toBeNull()
      expect(fetchStub.urls.filter((url) => url.includes('/passages/'))).toHaveLength(1)
    })
  })

  it('uses the sans face at the host size', async () => {
    const { getByText } = render(
      <PassageEmbed
        reference="JHN.3.16"
        versionId={3034}
        highlights={[]}
        fontSize={20}
        font="sans"
        headings
      />,
      { wrapper },
    )

    await waitFor(() => {
      expect(getByText('For God so loved')).toBeTruthy()
    })
    expect(fontSizeOf(getByText('For God so loved'))).toBe(20)
    expect(fontFamilyOf(getByText('For God so loved'))).toBe('Inter')
  })

  it('shows unavailable with no retry when the chapter is missing', async () => {
    fetchStub.passageStatus = 404
    const { getByText, queryByTestId } = render(
      <PassageEmbed
        reference="JHN.3.16"
        versionId={3034}
        highlights={[]}
        fontSize={16}
        font="serif"
        headings
      />,
      { wrapper },
    )

    await waitFor(() => {
      expect(getByText(en.passageUnavailable)).toBeTruthy()
    })
    expect(queryByTestId('scripture-retry')).toBeNull()
  })

  it('retries a failed chapter and then draws the verse', async () => {
    fetchStub.passageStatus = 503
    const { getByText, getByTestId, queryByText } = render(
      <PassageEmbed
        reference="JHN.3.16"
        versionId={3034}
        highlights={[]}
        fontSize={16}
        font="serif"
        headings
      />,
      { wrapper },
    )

    await waitFor(() => {
      expect(getByText(en['generic.requestErrorBody'])).toBeTruthy()
    })

    fetchStub.passageStatus = 200
    await act(async () => {
      fireEvent.press(getByTestId('scripture-retry'))
    })

    await waitFor(() => {
      expect(getByText('For God so loved')).toBeTruthy()
    })
    expect(queryByText(en['generic.requestErrorBody'])).toBeNull()
  })

  it('retries an offline chapter', async () => {
    fetchStub.failPassage = true
    const { getByText, getByTestId } = render(
      <PassageEmbed
        reference="JHN.3.16"
        versionId={3034}
        highlights={[]}
        fontSize={16}
        font="serif"
        headings
      />,
      { wrapper },
    )

    await waitFor(() => {
      expect(getByText(en.offlineConnectionLostMessage)).toBeTruthy()
    })
    expect(getByTestId('scripture-retry')).toBeTruthy()
  })

  it('does not request a version the provider excludes', async () => {
    function Refused({ children }: { children: ReactNode }) {
      return (
        <YouVersionProvider appKey="test-key" theme="light" excludedVersionIds={[3034]}>
          {children}
        </YouVersionProvider>
      )
    }

    const { getByText } = render(
      <PassageEmbed
        reference="JHN.3.16"
        versionId={3034}
        highlights={[]}
        fontSize={16}
        font="serif"
        headings
      />,
      { wrapper: Refused },
    )

    await waitFor(() => {
      expect(getByText(en.passageUnavailable)).toBeTruthy()
    })
    expect(fetchStub.urls.some((url) => url.includes('/passages/'))).toBe(false)
  })

  it('uses the provider locale for a failed chapter', async () => {
    fetchStub.passageStatus = 503
    const { getByText } = render(
      <PassageEmbed
        reference="JHN.3.16"
        versionId={3034}
        highlights={[]}
        fontSize={16}
        font="serif"
        headings
      />,
      { wrapper: youVersionProviderWrapper('light', 'es') },
    )

    await waitFor(() => {
      expect(getByText(es['generic.requestErrorBody'])).toBeTruthy()
    })
  })

  it('opens a footnote from the verse', async () => {
    const onFootnotePress = jest.fn<void, [FootnoteData]>()
    const { getByTestId } = render(
      <PassageEmbed
        reference="JHN.1.1"
        versionId={3034}
        highlights={[]}
        fontSize={16}
        font="serif"
        headings
        onFootnotePress={onFootnotePress}
      />,
      { wrapper },
    )

    await waitFor(() => {
      expect(getByTestId(/^scripture-footnote-/)).toBeTruthy()
    })
    fireEvent.press(getByTestId(/^scripture-footnote-/))
    expect(onFootnotePress).toHaveBeenCalledWith(
      expect.objectContaining({ verseNum: '1', notes: expect.any(Array) }),
    )
    expect(onFootnotePress.mock.calls[0]?.[0].notes.length).toBeGreaterThan(0)
  })

  it('leaves verse text and numbers inert, so only footnote markers press', async () => {
    const { getByTestId, UNSAFE_root } = render(
      <PassageEmbed
        reference="JHN.1.1"
        versionId={3034}
        highlights={[]}
        fontSize={16}
        font="serif"
        headings
        onFootnotePress={jest.fn()}
      />,
      { wrapper },
    )

    await waitFor(() => {
      expect(getByTestId(/^scripture-footnote-/)).toBeTruthy()
    })
    const live = UNSAFE_root.findAll((node) => node.props.onPress !== undefined, { deep: false })
    expect(live.length).toBeGreaterThan(0)
    for (const node of live) {
      expect(node.props.testID).toMatch(/^scripture-footnote-/)
    }
  })

  it('honors an explicit direction over the chapter vote', async () => {
    const { getByText, UNSAFE_getAllByType } = render(
      <PassageEmbed
        reference="JHN.3.16"
        versionId={3034}
        highlights={[]}
        fontSize={16}
        font="serif"
        headings
        direction="rtl"
      />,
      { wrapper },
    )

    await waitFor(() => {
      expect(getByText('For God so loved')).toBeTruthy()
    })
    const directions = UNSAFE_getAllByType(View)
      .map((node) => flattenedTextStyle(node).direction)
      .filter((value) => value === 'rtl' || value === 'ltr')
    expect(directions).toContain('rtl')
  })

  it('draws footer only once the passage is on screen, outside the passage wrapper, with resolved rtl', async () => {
    const { getByTestId, queryByTestId } = render(
      <PassageEmbed
        reference="JHN.3.16"
        versionId={3034}
        highlights={[]}
        fontSize={16}
        font="serif"
        headings
        direction="rtl"
        footer={({ rtl }) => <Text testID="embed-footer">{rtl ? 'rtl' : 'ltr'}</Text>}
      />,
      { wrapper },
    )

    expect(queryByTestId('embed-footer')).toBeNull()

    await waitFor(() => {
      expect(getByTestId('embed-footer')).toHaveTextContent('rtl')
    })
    const passageWrapper = getByTestId('scripture-passage')
    const footerNode = getByTestId('embed-footer')
    expect(footerNode.parent).not.toBe(passageWrapper)
    expect(StyleSheet.flatten(passageWrapper.props.style).marginHorizontal).toBeLessThan(0)
  })

  it('omits footer on error and invokes onRetry alongside retry', async () => {
    fetchStub.passageStatus = 503
    const onRetry = jest.fn()
    const { getByTestId, queryByTestId } = render(
      <PassageEmbed
        reference="JHN.3.16"
        versionId={3034}
        highlights={[]}
        fontSize={16}
        font="serif"
        headings
        onRetry={onRetry}
        footer={() => <Text testID="embed-footer">copyright</Text>}
      />,
      { wrapper },
    )

    await waitFor(() => {
      expect(getByTestId('scripture-retry')).toBeTruthy()
    })
    expect(queryByTestId('embed-footer')).toBeNull()

    fetchStub.passageStatus = 200
    fireEvent.press(getByTestId('scripture-retry'))
    expect(onRetry).toHaveBeenCalledTimes(1)
    await waitFor(() => {
      expect(getByTestId('embed-footer')).toHaveTextContent('copyright')
    })
  })
})
