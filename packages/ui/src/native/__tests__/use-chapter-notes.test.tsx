import {
  useNotes,
  type AccessTokenResult,
  type GetNotesOptions,
  type HookOverrides,
  type Note,
  type NotePage,
} from '@youversion/platform-react-native-expo-core'
import { act, renderHook, waitFor } from '@testing-library/react-native'

import {
  useChapterNotes,
  type UseChapterNotesOptions,
  type UseChapterNotesResult,
} from '../../index'
import { signedOutAuth } from '../../test-utils/default-hook-overrides'
import { youVersionProviderWrapper } from '../../test-utils/youversion-provider-wrapper'

const JHN3: UseChapterNotesOptions = { versionId: 111, book: 'JHN', chapter: '3' }

function note(id: string, passageId: string, versionId = 111): Note {
  return {
    id,
    content: id,
    status: 'private',
    passage: { version_id: versionId, passage_id: passageId },
  }
}

type Deferred<T> = {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (error: Error) => void
}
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
  const getAccessToken = jest.fn<Promise<AccessTokenResult>, []>().mockResolvedValue({
    status: 'ok',
    token: `token-${userId}`,
    userId,
  })
  hookOverrides.useYVAuth = signedOutAuth({
    isAuthenticated: true,
    accessToken: `token-${userId}`,
    userInfo: { id: userId },
    grantedScopes: scopes,
    getAccessToken,
  })
  return getAccessToken
}

function page(data: Note[], next: string | null = null): NotePage {
  return { data, next_page_token: next }
}

function ids({ notes }: UseChapterNotesResult): string[] {
  return notes.map((n) => n.id)
}

function renderNotes() {
  const view = renderHook(
    (props: UseChapterNotesOptions) => ({
      ...useChapterNotes(props),
      api: useNotes(),
    }),
    { wrapper, initialProps: JHN3 },
  )
  return {
    ...view,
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
    expect(result.current).toMatchObject({ notes: [], loading: false, error: null })
  })

  it('ignores a retained refresh after unmount', async () => {
    const getAccessToken = signIn()
    list.mockResolvedValue(page([]))
    const { result, unmount } = renderNotes()
    await waitFor(() => expect(result.current.loading).toBe(false))
    const { refresh } = result.current
    unmount()
    await refresh()
    expect(list).toHaveBeenCalledTimes(1)
    expect(getAccessToken).toHaveBeenCalledTimes(1)
  })

  it('retains notes when the access token temporarily fails to refresh', async () => {
    const getAccessToken = signIn()
    list.mockResolvedValueOnce(page([note('a', 'JHN.3.16')]))
    const { result } = renderNotes()
    await waitFor(() => expect(ids(result.current)).toEqual(['a']))
    getAccessToken.mockResolvedValueOnce({ status: 'unavailable', reason: 'refresh-failed' })
    await act(async () => result.current.refresh())
    expect(list).toHaveBeenCalledTimes(1)
    expect(ids(result.current)).toEqual(['a'])
    expect(result.current).toMatchObject({ loading: false, error: expect.any(Error) })
  })

  it.each([
    { status: 'unavailable', reason: 'signed-out' },
    { status: 'ok', token: 'another-token', userId: 'user-2' },
  ] as const)('clears notes without fetching when token lookup returns %j', async (token) => {
    const getAccessToken = signIn()
    list.mockResolvedValueOnce(page([note('a', 'JHN.3.16')]))
    const { result } = renderNotes()
    await waitFor(() => expect(ids(result.current)).toEqual(['a']))
    getAccessToken.mockResolvedValueOnce(token)
    await act(async () => result.current.refresh())
    expect(list).toHaveBeenCalledTimes(1)
    expect(result.current).toMatchObject({ notes: [], loading: false, error: null })
  })

  it('reports a failed page without publishing partial notes and retries on refresh', async () => {
    signIn()
    const error = new Error('offline')
    list
      .mockResolvedValueOnce(page([note('partial', 'JHN.3.1')], 'p2'))
      .mockRejectedValueOnce(error)
    const { result } = renderNotes()
    expect(result.current).toMatchObject({ notes: [], loading: true, error: null })
    await waitFor(() => expect(result.current).toMatchObject({ notes: [], loading: false, error }))
    list.mockResolvedValueOnce(page([note('fresh', 'JHN.3.2')]))
    await act(async () => result.current.refresh())
    expect(ids(result.current)).toEqual(['fresh'])
    expect(result.current).toMatchObject({ loading: false, error: null })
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

  it('continues to the last page even when the server returns many short pages', async () => {
    signIn()
    list.mockImplementation(async (_, query) => {
      const index = Number(query?.page_token ?? 1)
      return index === 51 ? page([note('last', 'JHN.3.1')]) : page([], String(index + 1))
    })
    const { result } = renderNotes()
    await waitFor(() => expect(ids(result.current)).toEqual(['last']))
  })

  it('keeps the new account’s notes when an earlier account finishes loading', async () => {
    signIn()
    const stale = deferred<NotePage>()
    list.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(page([note('mine', 'JHN.3.1')]))
    const { result, rerender } = renderNotes()
    await waitFor(() => expect(list).toHaveBeenCalledTimes(1))
    signIn('user-2')
    rerender({ ...JHN3 })
    await waitFor(() => expect(ids(result.current)).toEqual(['mine']))
    await act(async () => {
      stale.resolve(page([note('private', 'JHN.3.1')], 'more'))
      await stale.promise
    })
    expect(list).toHaveBeenCalledTimes(2)
    expect(ids(result.current)).toEqual(['mine'])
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
    expect(result.current.loading).toBe(true)
    expect(ids(result.current)).toEqual(['a'])
    await act(async () => {
      pending.reject(new Error('offline'))
      await pending.promise.catch(() => undefined)
    })
    expect(result.current).toMatchObject({ loading: false, error: new Error('offline') })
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

  it('ignores an earlier refusal after a write reloads the same chapter', async () => {
    signIn()
    const stale = deferred<NotePage>()
    list.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(page([note('new', 'JHN.3.16')]))
    const { result, edit } = renderNotes()
    await waitFor(() => expect(list).toHaveBeenCalledTimes(1))
    await act(async () => {
      await edit()
    })
    await waitFor(() => expect(ids(result.current)).toEqual(['new']))
    await act(async () => {
      stale.reject(Object.assign(new Error('Forbidden'), { status: 403 }))
      await stale.promise.catch(() => undefined)
    })
    expect(ids(result.current)).toEqual(['new'])
    expect(result.current).toMatchObject({ loading: false, error: null })
  })

  it('drops a superseded answer from an earlier chapter', async () => {
    signIn()
    const stale = deferred<NotePage>()
    list.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(page([note('k', 'JHN.4.1')]))
    const { result, rerender } = renderNotes()
    await waitFor(() => expect(list).toHaveBeenCalledTimes(1))
    rerender({ ...JHN3, chapter: '4' })
    await waitFor(() => expect(ids(result.current)).toEqual(['k']))
    await act(async () => {
      stale.resolve(page([note('a', 'JHN.3.16')]))
      await stale.promise
    })
    expect(ids(result.current)).toEqual(['k'])
  })

  it('ignores an old version’s late refusal and retained refresh callback', async () => {
    signIn()
    const stale = deferred<NotePage>()
    list
      .mockReturnValueOnce(stale.promise)
      .mockResolvedValueOnce(page([note('new', 'JHN.3.1', 222)]))
    const { result, rerender } = renderNotes()
    await waitFor(() => expect(list).toHaveBeenCalledTimes(1))
    const oldRefresh = result.current.refresh
    rerender({ ...JHN3, versionId: 222 })
    await waitFor(() => expect(ids(result.current)).toEqual(['new']))
    await act(async () => {
      stale.reject(Object.assign(new Error('Forbidden'), { status: 403 }))
      await oldRefresh()
    })
    expect(list).toHaveBeenCalledTimes(2)
    expect(ids(result.current)).toEqual(['new'])
    expect(result.current.error).toBeNull()
  })

  it('starts empty on returning to a chapter until its reload lands', async () => {
    signIn()
    list.mockResolvedValueOnce(page([note('a', 'JHN.3.16')]))
    const { result, rerender } = renderNotes()
    await waitFor(() => expect(ids(result.current)).toEqual(['a']))
    list.mockReturnValue(new Promise(() => undefined))
    rerender({ ...JHN3, chapter: '4' })
    rerender(JHN3)
    expect(result.current.notes).toEqual([])
  })

  it('clears on an account change, sign-out, or lost read access', async () => {
    signIn('user-1')
    list.mockResolvedValue(page([note('a', 'JHN.3.16')]))
    const { result, rerender } = renderNotes()
    await waitFor(() => expect(ids(result.current)).toEqual(['a']))

    const stale = deferred<NotePage>()
    list.mockReturnValueOnce(stale.promise)
    signIn('user-2')
    rerender({ ...JHN3 })
    expect(result.current.notes).toEqual([])
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2))

    signIn('user-2', ['write_notes'])
    rerender({ ...JHN3 })
    await act(async () => {
      stale.resolve(page([note('private', 'JHN.3.1')]))
      await stale.promise
    })
    expect(result.current).toMatchObject({ notes: [], loading: false, error: null })

    hookOverrides.useYVAuth = null
    rerender({ ...JHN3 })
    expect(result.current.notes).toEqual([])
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
    await waitFor(() => expect(result.current.notes).toEqual([]))
    expect(result.current.error).toMatchObject({ status: 403 })
  })
})
