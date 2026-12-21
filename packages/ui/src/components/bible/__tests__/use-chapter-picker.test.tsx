import { act, render, renderHook } from '@testing-library/react-native'
import { useLayoutEffect } from 'react'
import { Text } from 'react-native'

import { youVersionProviderWrapper } from '../../../test-utils/youversion-provider-wrapper'
import { useChapterPicker } from '../use-chapter-picker'

const wrapper = youVersionProviderWrapper()

function json(body: string): Promise<Response> {
  return Promise.resolve(
    new Response(body, {
      status: 200,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    }),
  )
}

/**
 * Opens a book in the same commit as a new `book` prop, before passive effects.
 * The old effect applied the prop after this and replaced the open book.
 */
function OpeningHarness({ book, pick }: { book: string; pick: string | null }) {
  const picker = useChapterPicker({ book, versionId: 1 })
  useLayoutEffect(() => {
    if (pick !== null) {
      picker.setExpandedBookId(pick)
    }
  }, [pick, picker.setExpandedBookId])
  return (
    <>
      <Text testID="expanded">{picker.expandedBookId}</Text>
      <Text testID="status">{picker.loadState.status}</Text>
    </>
  )
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setImmediate(resolve))
    await new Promise((resolve) => setImmediate(resolve))
  })
}

describe('useChapterPicker expanded book', () => {
  beforeEach(() => {
    jest.spyOn(global, 'fetch').mockImplementation((input) => {
      const url = String(input)
      if (url.includes('/v1/fonts/')) {
        return json(
          JSON.stringify({ id: 1, slug: 'untitled-serif', family: 'Untitled Serif', variants: [] }),
        )
      }
      return json(
        JSON.stringify({
          data: [{ id: 'JHN', title: 'John', chapters: [{ id: '1', title: '1' }] }],
        }),
      )
    })
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('expands the new book when the book prop changes', async () => {
    const { result, rerender } = renderHook(
      ({ book }: { book: string }) => useChapterPicker({ book, versionId: 1 }),
      { wrapper, initialProps: { book: 'JHN' } },
    )

    await settle()
    expect(result.current.loadState.status).not.toBe('loading')
    expect(result.current.expandedBookId).toBe('JHN')

    act(() => {
      result.current.setExpandedBookId('GEN')
    })
    expect(result.current.expandedBookId).toBe('GEN')

    rerender({ book: 'MAT' })
    expect(result.current.expandedBookId).toBe('MAT')
  })

  it('keeps a book the user opened when the book prop does not change', async () => {
    const { result, rerender } = renderHook(
      ({ book }: { book: string }) => useChapterPicker({ book, versionId: 1 }),
      { wrapper, initialProps: { book: 'JHN' } },
    )

    await settle()
    expect(result.current.loadState.status).not.toBe('loading')

    act(() => {
      result.current.setExpandedBookId('GEN')
    })
    rerender({ book: 'JHN' })

    expect(result.current.expandedBookId).toBe('GEN')
  })

  it('does not replace a book the user opens while the book prop updates', async () => {
    const { getByTestId, rerender } = render(<OpeningHarness book="JHN" pick={null} />, {
      wrapper,
    })
    await settle()
    expect(getByTestId('status').props.children).not.toBe('loading')
    expect(getByTestId('expanded').props.children).toBe('JHN')

    rerender(<OpeningHarness book="MAT" pick="LUK" />)
    await settle()
    expect(getByTestId('status').props.children).not.toBe('loading')

    expect(getByTestId('expanded').props.children).toBe('LUK')
  })
})
