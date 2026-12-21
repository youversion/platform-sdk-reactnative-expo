import {
  useNotes,
  type GetNotesOptions,
  type HookOverrides,
  type Note,
  type NotePage,
} from '@youversion/platform-react-native-expo-core'
import { act, renderHook, waitFor } from '@testing-library/react-native'

import { signedOutAuth } from '../../test-utils/default-hook-overrides'
import { youVersionProviderWrapper } from '../../test-utils/youversion-provider-wrapper'
import { useChapterNotes } from '../hooks/use-chapter-notes'
import type { NoteChapterScope } from '../../lib/note-passages'

const JHN3: NoteChapterScope = { versionId: 111, book: 'JHN', chapter: '3' }

function note(id: string, passageId: string, versionId = 111): Note {
  return { id, content: id, status: 'private', passage: { version_id: versionId, passage_id: passageId } }
}

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void; reject: (error: Error) => void }
function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const list = jest.fn<Promise<NotePage>, [string, GetNotesOptions | undefined]>()
const update = jest.fn(async () => note('a', 'JHN.3.16'))

const hookOverrides: HookOverrides = {
  useYVAuth: null,
  useNotes: () => ({ list, get: jest.fn(), create: jest.fn(), update, delete: jest.fn() }),
}
const wrapper = youVersionProviderWrapper('light', undefined, hookOverrides)

function signIn(userId = 'user-1', scopes: string[] = ['read_notes', 'write_notes']) {
  hookOverrides.useYVAuth = signedOutAuth({
    isAuthenticated: true,
    accessToken: `token-${userId}`,
    userInfo: { id: userId },
    grantedScopes: scopes,
    getAccessToken: async () => ({ status: 'ok', token: `token-${userId}`, userId }),
  })
}

function page(data: Note[], next: string | null = null): NotePage {
  return { data, next_page_token: next }
}

function ids(notes: readonly Note[]): string[] {
  return notes.map((n) => n.id)
}

function renderNotes(scope = JHN3, enabled = true) {
  const view = renderHook(
    (props: { scope: NoteChapterScope; enabled: boolean }) => ({
      chapterNotes: useChapterNotes({ ...props.scope, enabled: props.enabled }),
      api: useNotes(),
    }),
    { wrapper, initialProps: { scope, enabled } },
  )
  return {
    rerender: view.rerender,
    result: {
      get current() {
        return view.result.current.chapterNotes.notes
      },
    },
    loading: {
      get current() {
        return view.result.current.chapterNotes.loading
      },
    },
    // An edit through `useNotes`, which raises notes-changed.
    edit: () => view.result.current.api.update('token', 'a', { color: null }),
  }
}

beforeEach(() => {
  list.mockReset()
  hookOverrides.useYVAuth = null
})

describe('useChapterNotes', () => {
  it('does not load without read_notes', async () => {
    signIn('user-1', ['write_notes'])
    const { result } = renderNotes()
    await act(async () => undefined)
    expect(list).not.toHaveBeenCalled()
    expect(result.current).toEqual([])
  })

  it('loads every page for the chapter, dropping duplicates and other chapters', async () => {
    signIn()
    list
      .mockResolvedValueOnce(page([note('a', 'JHN.3.16'), note('b', 'JHN.3.1-2+JHN.3.4')], 'p2'))
      .mockResolvedValueOnce(page([note('a', 'JHN.3.16'), note('c', 'JHN.4.1')], 'p3'))
      .mockResolvedValueOnce(page([note('d', 'JHN.2.25-JHN.3.1')], 'p2'))
    const { result } = renderNotes()
    await waitFor(() => expect(ids(result.current)).toEqual(['a', 'b', 'd']))
    expect(list).toHaveBeenCalledTimes(3)
    expect(list.mock.calls[0]).toEqual([
      'token-user-1',
      { version_id: 111, passage_id: 'JHN.3', page_size: 99 },
    ])
    expect(list.mock.calls[1]?.[1]).toMatchObject({ page_token: 'p2' })
  })

  it('keeps the last good list while a refresh runs and when it fails', async () => {
    signIn()
    list.mockResolvedValueOnce(page([note('a', 'JHN.3.16')]))
    const { result, edit } = renderNotes()
    await waitFor(() => expect(ids(result.current)).toEqual(['a']))

    const pending = deferred<NotePage>()
    list.mockReturnValueOnce(pending.promise)
    await act(async () => {
      await edit()
    })
    expect(list).toHaveBeenCalledTimes(2)
    expect(ids(result.current)).toEqual(['a'])
    await act(async () => {
      pending.reject(new Error('offline'))
      await pending.promise.catch(() => undefined)
    })
    expect(ids(result.current)).toEqual(['a'])
  })

  it('reloads after a note change and shows the new list', async () => {
    signIn()
    list.mockResolvedValueOnce(page([note('a', 'JHN.3.16')]))
    const { result, edit } = renderNotes()
    await waitFor(() => expect(ids(result.current)).toEqual(['a']))
    list.mockResolvedValueOnce(page([note('a', 'JHN.3.16'), note('b', 'JHN.3.17')]))
    await act(async () => {
      await edit()
    })
    await waitFor(() => expect(ids(result.current)).toEqual(['a', 'b']))
  })

  it('drops a superseded answer from an earlier chapter', async () => {
    signIn()
    const stale = deferred<NotePage>()
    list.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(page([note('k', 'JHN.4.1')]))
    const { result, rerender } = renderNotes()
    await waitFor(() => expect(list).toHaveBeenCalledTimes(1))
    rerender({ scope: { ...JHN3, chapter: '4' }, enabled: true })
    await waitFor(() => expect(ids(result.current)).toEqual(['k']))
    await act(async () => {
      stale.resolve(page([note('a', 'JHN.3.16')]))
      await stale.promise
    })
    expect(ids(result.current)).toEqual(['k'])
  })

  it('starts empty on a new version or chapter', async () => {
    signIn()
    list.mockResolvedValueOnce(page([note('a', 'JHN.3.16')]))
    const { result, rerender } = renderNotes()
    await waitFor(() => expect(ids(result.current)).toEqual(['a']))
    list.mockReturnValueOnce(new Promise(() => undefined))
    rerender({ scope: { ...JHN3, versionId: 222 }, enabled: true })
    expect(result.current).toEqual([])
  })

  it('starts empty on returning to a chapter until its reload lands', async () => {
    signIn()
    list.mockResolvedValueOnce(page([note('a', 'JHN.3.16')]))
    const { result, rerender } = renderNotes()
    await waitFor(() => expect(ids(result.current)).toEqual(['a']))
    list.mockReturnValue(new Promise(() => undefined))
    rerender({ scope: { ...JHN3, chapter: '4' }, enabled: true })
    rerender({ scope: JHN3, enabled: true })
    expect(result.current).toEqual([])
  })

  it('clears on an account change, sign-out, or lost read access', async () => {
    signIn('user-1')
    list.mockResolvedValue(page([note('a', 'JHN.3.16')]))
    const { result, rerender } = renderNotes()
    await waitFor(() => expect(ids(result.current)).toEqual(['a']))

    list.mockReturnValueOnce(new Promise(() => undefined))
    signIn('user-2')
    rerender({ scope: JHN3, enabled: true })
    expect(result.current).toEqual([])

    signIn('user-1', ['write_notes'])
    rerender({ scope: JHN3, enabled: true })
    expect(result.current).toEqual([])

    hookOverrides.useYVAuth = null
    rerender({ scope: JHN3, enabled: true })
    expect(result.current).toEqual([])
  })

  it('clears private notes when the server refuses access', async () => {
    signIn()
    list.mockResolvedValueOnce(page([note('a', 'JHN.3.16')]))
    const { result, edit } = renderNotes()
    await waitFor(() => expect(ids(result.current)).toEqual(['a']))
    list.mockRejectedValueOnce(Object.assign(new Error('Forbidden'), { status: 403 }))
    await act(async () => {
      await edit()
    })
    await waitFor(() => expect(result.current).toEqual([]))
  })
})
