import type { Note } from '@youversion/platform-core'

import { withNotesChanges, type NotesApi } from '../api'
import { onNotesChanged, type NotesChange } from '../changes'

const note: Note = { id: 'note-1', content: '', status: 'private' }

function fakeApi(fail = false): NotesApi {
  const settle = <T>(value: T): Promise<T> =>
    fail ? Promise.reject(new Error('boom')) : Promise.resolve(value)
  return {
    list: () => settle({ data: [], next_page_token: null }),
    get: () => settle(note),
    create: () => settle(note),
    update: () => settle(note),
    delete: () => settle(undefined),
  }
}

describe('notes changes', () => {
  let seen: NotesChange[]
  let stop: () => void

  beforeEach(() => {
    seen = []
    stop = onNotesChanged((change) => seen.push(change))
  })

  afterEach(() => stop())

  it('raises one change per successful mutation', async () => {
    const api = withNotesChanges(fakeApi())
    await api.create('token', { request_id: 'r', content: '', status: 'private' })
    await api.update('token', 'note-2', { color: null })
    await api.delete('token', 'note-3')
    expect(seen).toEqual([
      { type: 'create', noteId: 'note-1' },
      { type: 'update', noteId: 'note-2' },
      { type: 'delete', noteId: 'note-3' },
    ])
  })

  it('stays quiet for reads and failures', async () => {
    const ok = withNotesChanges(fakeApi())
    await ok.list('token')
    await ok.get('token', 'note-1')
    const failing = withNotesChanges(fakeApi(true))
    await expect(failing.create('token', { request_id: 'r', content: '', status: 'private' })).rejects.toThrow('boom')
    await expect(failing.delete('token', 'note-1')).rejects.toThrow('boom')
    expect(seen).toEqual([])
  })

  it('keeps a throwing listener from failing the write or the listeners after it', async () => {
    const hostBug = new Error('host bug')
    const logged = jest.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const stopThrowing = onNotesChanged(() => {
        throw hostBug
      })
      const after: NotesChange[] = []
      const stopAfter = onNotesChanged((change) => after.push(change))

      await expect(
        withNotesChanges(fakeApi()).create('token', { request_id: 'r', content: '', status: 'private' }),
      ).resolves.toEqual(note)
      expect(after).toEqual([{ type: 'create', noteId: 'note-1' }])
      expect(logged).toHaveBeenCalledWith(expect.stringContaining('onNotesChanged'), hostBug)

      stopThrowing()
      stopAfter()
    } finally {
      logged.mockRestore()
    }
  })

  it('stops calling a listener after it unsubscribes', async () => {
    stop()
    await withNotesChanges(fakeApi()).delete('token', 'note-1')
    expect(seen).toEqual([])
  })
})
