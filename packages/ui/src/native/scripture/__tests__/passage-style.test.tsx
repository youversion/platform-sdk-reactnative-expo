import type { Highlight } from '@youversion/platform-react-native-expo-core'
import { renderHook } from '@testing-library/react-native'

import { INTER_FONT, UNTITLED_SERIF_FONT } from '../../../lib/reader-fonts'
import { youVersionProviderWrapper } from '../../../test-utils/youversion-provider-wrapper'
import { usePassageStyle } from '../passage-style'
import { chapterRef, passageKey, type LoadedPassage } from '../use-passage'

const wrapper = youVersionProviderWrapper()

const VERSION_ID = 3034

function samplePassage(chapter: string): LoadedPassage {
  const ref = chapterRef('JHN', chapter)
  return {
    ...ref,
    key: passageKey(VERSION_ID, ref),
    versionId: VERSION_ID,
    parsed: { blocks: [], verses: new Map(), rtl: false },
    reference: `John ${chapter}`,
  }
}

const CHAPTER_THREE = samplePassage('3')
const JOHN_3_16 = [{ version_id: VERSION_ID, passage_id: 'JHN.3.16', color: 'fffe00' }] as const

describe('usePassageStyle host fontFamily', () => {
  it('styles host italics with fontStyle, not a suffixed family name', () => {
    const { result } = renderHook(
      () =>
        usePassageStyle({
          passage: null,
          highlights: [],
          fontSize: 16,
          lineMultiple: 1.5,
          fontFamily: 'Georgia',
        }),
      { wrapper },
    )

    expect(result.current.look.face(400, true)).toEqual({
      fontFamily: 'Georgia',
      fontWeight: 400,
      fontStyle: 'italic',
    })
  })

  it('keeps a single host face name', () => {
    const { result } = renderHook(
      () =>
        usePassageStyle({
          passage: null,
          highlights: [],
          fontSize: 16,
          lineMultiple: 1.5,
          fontFamily: 'Avenir',
        }),
      { wrapper },
    )

    expect(result.current.look.face(400, false).fontFamily).toBe('Avenir')
  })

  it.each([
    ['sans-serif', 'Inter'],
    ['system-ui', 'Inter'],
    [' Sans-Serif ', 'Inter'],
    ['serif', 'Untitled Serif'],
    ['monospace', 'Untitled Serif'],
    ['var(--yv-reader-font-family)', 'Untitled Serif'],
  ])('maps the CSS value %j to %s instead of passing it to RN', (fontFamily, face) => {
    const { result } = renderHook(
      () =>
        usePassageStyle({
          passage: null,
          highlights: [],
          fontSize: 16,
          lineMultiple: 1.5,
          fontFamily,
        }),
      { wrapper },
    )

    expect(result.current.look.face(400, false).fontFamily).toBe(face)
  })

  it.each([
    ['"Georgia", serif', 'Untitled Serif'],
    ['"Helvetica Neue", Arial, sans-serif', 'Inter'],
  ])('maps the CSS stack %j to %s by its last keyword', (fontFamily, face) => {
    const { result } = renderHook(
      () =>
        usePassageStyle({
          passage: null,
          highlights: [],
          fontSize: 16,
          lineMultiple: 1.5,
          fontFamily,
        }),
      { wrapper },
    )

    expect(result.current.look.face(400, false).fontFamily).toBe(face)
  })

  it('still maps the Inter stack to Inter', () => {
    const { result } = renderHook(
      () =>
        usePassageStyle({
          passage: null,
          highlights: [],
          fontSize: 16,
          lineMultiple: 1.5,
          fontFamily: INTER_FONT,
        }),
      { wrapper },
    )

    expect(result.current.look.face(400, false).fontFamily).toBe('Inter')
  })

  it('still maps the Untitled Serif token to Untitled Serif', () => {
    const { result } = renderHook(
      () =>
        usePassageStyle({
          passage: null,
          highlights: [],
          fontSize: 16,
          lineMultiple: 1.5,
          fontFamily: UNTITLED_SERIF_FONT,
        }),
      { wrapper },
    )

    expect(result.current.look.face(400, false).fontFamily).toBe('Untitled Serif')
  })
})

describe('usePassageStyle highlight retention', () => {
  it('reuses retained server colors while the outgoing passage is dimmed', () => {
    const { result, rerender } = renderHook(
      (props: { isCurrent: boolean; highlights: readonly Highlight[] }) =>
        usePassageStyle({
          passage: CHAPTER_THREE,
          highlights: props.highlights,
          fontSize: 16,
          lineMultiple: 1.5,
          fontFamily: undefined,
          isCurrent: props.isCurrent,
        }),
      { wrapper, initialProps: { isCurrent: true, highlights: [...JOHN_3_16] } },
    )

    expect(result.current.paint.get(16)?.background).toBe('#fffe00')

    rerender({ isCurrent: false, highlights: [] })

    expect(result.current.paint.get(16)?.background).toBe('#fffe00')
  })

  it('clears paint immediately when highlights drop off the current passage', () => {
    const { result, rerender } = renderHook(
      (props: { highlights: readonly Highlight[] }) =>
        usePassageStyle({
          passage: CHAPTER_THREE,
          highlights: props.highlights,
          fontSize: 16,
          lineMultiple: 1.5,
          fontFamily: undefined,
          isCurrent: true,
        }),
      { wrapper, initialProps: { highlights: [...JOHN_3_16] } },
    )

    expect(result.current.paint.size).toBe(1)

    rerender({ highlights: [] })

    expect(result.current.paint.size).toBe(0)
  })

  it('keeps the outgoing chapter paint across multiple incoming highlight scopes while dimmed', () => {
    const { result, rerender } = renderHook(
      (props: { isCurrent: boolean; highlights: readonly Highlight[] }) =>
        usePassageStyle({
          passage: CHAPTER_THREE,
          highlights: props.highlights,
          fontSize: 16,
          lineMultiple: 1.5,
          fontFamily: undefined,
          isCurrent: props.isCurrent,
        }),
      {
        wrapper,
        initialProps: {
          isCurrent: true,
          highlights: [...JOHN_3_16],
        },
      },
    )

    expect(result.current.paint.get(16)?.background).toBe('#fffe00')

    rerender({
      isCurrent: false,
      highlights: [{ version_id: VERSION_ID, passage_id: 'JHN.4.1', color: '5dff79' }],
    })
    rerender({
      isCurrent: false,
      highlights: [{ version_id: VERSION_ID, passage_id: 'JHN.5.1', color: '00d6ff' }],
    })

    expect(result.current.paint.get(16)?.background).toBe('#fffe00')
  })

  it('re-derives highlight paint when the background changes on a dimmed passage in dark mode', () => {
    const darkWrapper = youVersionProviderWrapper('dark')
    const { result, rerender } = renderHook(
      (props: { background?: string; highlights: readonly Highlight[]; isCurrent: boolean }) =>
        usePassageStyle({
          passage: CHAPTER_THREE,
          highlights: props.highlights,
          fontSize: 16,
          lineMultiple: 1.5,
          fontFamily: undefined,
          background: props.background,
          isCurrent: props.isCurrent,
        }),
      {
        wrapper: darkWrapper,
        initialProps: { isCurrent: true, background: '#111111', highlights: [...JOHN_3_16] },
      },
    )

    const before = result.current.paint.get(16)
    expect(before).toBeDefined()

    rerender({ isCurrent: false, highlights: [], background: '#333333' })
    const after = result.current.paint.get(16)

    expect(after).toBeDefined()
    expect(after?.background).not.toBe(before?.background)
  })
})
