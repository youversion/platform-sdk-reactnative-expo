import type { AuthContextValue, Highlight } from '@youversion/platform-react-native-expo-core'
import { renderHook } from '@testing-library/react-native'
import * as Font from 'expo-font'
import type { ComponentType, ReactNode } from 'react'

import { INTER_FONT, UNTITLED_SERIF_FONT } from '../../../lib/reader-fonts'
import { defaultHookOverrides, signedOutAuth } from '../../../test-utils/default-hook-overrides'
import { youVersionProviderWrapper } from '../../../test-utils/youversion-provider-wrapper'
import { getTokens } from '../../../theme'
import { YouVersionProvider } from '../../youversion-provider'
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

function authWrapper(initial: AuthContextValue) {
  let current = initial
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <YouVersionProvider
        appKey="test-key"
        theme="light"
        hookOverrides={{ ...defaultHookOverrides, useYVAuth: current }}
      >
        {children}
      </YouVersionProvider>
    )
  }
  return {
    Wrapper,
    setAuth(next: AuthContextValue) {
      current = next
    },
  }
}

const CHAPTER_THREE = samplePassage('3')
const JOHN_3_16 = [{ version_id: VERSION_ID, passage_id: 'JHN.3.16', color: 'fffe00' }] as const

describe('usePassageStyle verse labels', () => {
  it('paints verse numbers with muted foreground (Figma Text/Muted)', () => {
    const { result } = renderHook(
      () =>
        usePassageStyle({
          passage: null,
          highlights: [],
          fontSize: 16,
          lineMultiple: 1.5,
          fontFamily: undefined,
        }),
      { wrapper },
    )

    expect(result.current.look.label).toBe(getTokens('light').mutedForeground)
    expect(result.current.look.label).toBe('#636161')
  })

  it('lets a host label override follow a custom foreground', () => {
    const { result } = renderHook(
      () =>
        usePassageStyle({
          passage: null,
          highlights: [],
          fontSize: 16,
          lineMultiple: 1.5,
          fontFamily: undefined,
          ink: '#112233',
          label: '#112233',
        }),
      { wrapper },
    )

    expect(result.current.look.label).toBe('#112233')
  })
})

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

  it('maps Inter italics to the registered italic faces', () => {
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

    expect(result.current.look.face(400, true)).toEqual({ fontFamily: 'Inter_italic' })
    expect(result.current.look.face(500, true)).toEqual({ fontFamily: 'Inter_medium_italic' })
    expect(result.current.look.face(700, true)).toEqual({ fontFamily: 'Inter_bold_italic' })
  })

  it('keeps Inter italics upright until the italic faces are ready', () => {
    jest.mocked(Font.isLoaded).mockImplementation((face: string) => !face.endsWith('_italic'))

    try {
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

      expect(result.current.look.face(400, true)).toEqual({ fontFamily: 'Inter' })
      expect(result.current.look.face(500, true)).toEqual({ fontFamily: 'Inter_medium' })
      expect(result.current.look.face(700, true)).toEqual({ fontFamily: 'Inter_bold' })
    } finally {
      jest.mocked(Font.isLoaded).mockReturnValue(true)
    }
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

type RetentionProps = {
  isCurrent: boolean
  highlights: readonly Highlight[]
  background?: string
}

function renderRetention(
  hookWrapper: ComponentType<{ children: ReactNode }> = wrapper,
  initialProps: RetentionProps = { isCurrent: true, highlights: [...JOHN_3_16] },
) {
  return renderHook(
    (props: RetentionProps) =>
      usePassageStyle({
        passage: CHAPTER_THREE,
        highlights: props.highlights,
        fontSize: 16,
        lineMultiple: 1.5,
        fontFamily: undefined,
        background: props.background,
        isCurrent: props.isCurrent,
      }),
    { wrapper: hookWrapper, initialProps },
  )
}

describe('usePassageStyle highlight retention', () => {
  it('reuses retained server colors while the outgoing passage is dimmed', () => {
    const { result, rerender } = renderRetention()

    expect(result.current.paint.get(16)?.background).toBe('#fffe00')

    rerender({ isCurrent: false, highlights: [] })

    expect(result.current.paint.get(16)?.background).toBe('#fffe00')
  })

  it('clears paint immediately when highlights drop off the current passage', () => {
    const { result, rerender } = renderRetention()

    expect(result.current.paint.size).toBe(1)

    rerender({ isCurrent: true, highlights: [] })

    expect(result.current.paint.size).toBe(0)
  })

  it('keeps the outgoing chapter paint across multiple incoming highlight scopes while dimmed', () => {
    const { result, rerender } = renderRetention()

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
    const { result, rerender } = renderRetention(youVersionProviderWrapper('dark'), {
      isCurrent: true,
      background: '#111111',
      highlights: [...JOHN_3_16],
    })

    const before = result.current.paint.get(16)
    expect(before).toBeDefined()

    rerender({ isCurrent: false, highlights: [], background: '#333333' })
    const after = result.current.paint.get(16)

    expect(after).toBeDefined()
    expect(after?.background).not.toBe(before?.background)
  })

  it('clears retained paint when the user signs out while a passage is dimmed', () => {
    const auth = authWrapper(
      signedOutAuth({
        isAuthenticated: true,
        accessToken: 'token-1',
        userInfo: { id: 'user-1' },
      }),
    )

    const { result, rerender } = renderRetention(auth.Wrapper)

    expect(result.current.paint.get(16)?.background).toBe('#fffe00')

    rerender({ isCurrent: false, highlights: [] })
    expect(result.current.paint.get(16)?.background).toBe('#fffe00')

    auth.setAuth(signedOutAuth())
    rerender({ isCurrent: false, highlights: [] })

    expect(result.current.paint.size).toBe(0)
  })

  it('clears retained paint when the signed-in user switches while a passage is dimmed', () => {
    const auth = authWrapper(
      signedOutAuth({
        isAuthenticated: true,
        accessToken: 'token-1',
        userInfo: { id: 'user-1' },
      }),
    )

    const { result, rerender } = renderRetention(auth.Wrapper)

    rerender({ isCurrent: false, highlights: [] })
    expect(result.current.paint.get(16)?.background).toBe('#fffe00')

    auth.setAuth(
      signedOutAuth({
        isAuthenticated: true,
        accessToken: 'token-2',
        userInfo: { id: 'user-2' },
      }),
    )
    rerender({ isCurrent: false, highlights: [] })

    expect(result.current.paint.size).toBe(0)
  })

  it('clears retained paint on sign-out even when userInfo.id is absent', () => {
    const auth = authWrapper(
      signedOutAuth({
        isAuthenticated: true,
        accessToken: 'token-1',
        userInfo: null,
      }),
    )

    const { result, rerender } = renderRetention(auth.Wrapper)

    rerender({ isCurrent: false, highlights: [] })
    expect(result.current.paint.get(16)?.background).toBe('#fffe00')

    auth.setAuth(signedOutAuth())
    rerender({ isCurrent: false, highlights: [] })

    expect(result.current.paint.size).toBe(0)
  })

  it('does not resurrect retained paint if the same user signs back in while dimmed', () => {
    const signedIn = signedOutAuth({
      isAuthenticated: true,
      accessToken: 'token-1',
      userInfo: { id: 'user-1' },
    })
    const auth = authWrapper(signedIn)

    const { result, rerender } = renderRetention(auth.Wrapper)

    rerender({ isCurrent: false, highlights: [] })
    expect(result.current.paint.get(16)?.background).toBe('#fffe00')

    auth.setAuth(signedOutAuth())
    rerender({ isCurrent: false, highlights: [] })
    expect(result.current.paint.size).toBe(0)

    auth.setAuth(signedIn)
    rerender({ isCurrent: false, highlights: [] })
    expect(result.current.paint.size).toBe(0)
  })

  it('clears dimmed cold-start cached paint on bootstrap teardown and keeps it when tokens settle', () => {
    const coldStart = signedOutAuth({
      isAuthenticated: false,
      isLoading: true,
      userInfo: { id: 'user-1' },
    })

    const teardownAuth = authWrapper(coldStart)
    const teardown = renderRetention(teardownAuth.Wrapper)
    teardown.rerender({ isCurrent: false, highlights: [] })
    expect(teardown.result.current.paint.get(16)?.background).toBe('#fffe00')
    teardownAuth.setAuth(signedOutAuth())
    teardown.rerender({ isCurrent: false, highlights: [] })
    expect(teardown.result.current.paint.size).toBe(0)

    const settleAuth = authWrapper(coldStart)
    const settle = renderRetention(settleAuth.Wrapper)
    settle.rerender({ isCurrent: false, highlights: [] })
    settleAuth.setAuth(
      signedOutAuth({
        isAuthenticated: true,
        isLoading: false,
        accessToken: 'token-1',
        userInfo: { id: 'user-1' },
      }),
    )
    settle.rerender({ isCurrent: false, highlights: [] })
    expect(settle.result.current.paint.get(16)?.background).toBe('#fffe00')
  })
})
