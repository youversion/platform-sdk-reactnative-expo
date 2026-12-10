import type { Note } from '@youversion/platform-core'

import { withNotesChanges, type NotesApi } from '../api'
import { onNotesChanged, type NotesChange } from '../changes'

const passage = { version_id: 111, passage_id: 'JHN.3.16' }
const note: Note = { id: 'note-1', content: '', status: 'private', passage }
const coloredNote: Note = { ...note, id: 'note-color', color: '44aa44' }

function fakeApi(fail = false, created: Note = note): NotesApi {
  const settle = <T>(value: T): Promise<T> =>
    fail ? Promise.reject(new Error('boom')) : Promise.resolve(value)
  return {
    list: () => settle({ data: [], next_page_token: null }),
    get: () => settle(note),
    create: () => settle(created),
    update: () => settle(note),
    delete: jest.fn(() => settle(undefined)),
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

  it("raises one change per successful mutation, with the note's passage", async () => {
    const inner = fakeApi()
    const api = withNotesChanges(inner)
    await api.create('token', { request_id: 'r', content: '', status: 'private' })
    await withNotesChanges(fakeApi(false, coloredNote)).create('token', {
      request_id: 'r2',
      content: '',
      status: 'private',
      color: '44aa44',
    })
    await api.update('token', 'note-2', { color: null })
    await api.update('token', 'note-2', { content: 'edited' })
    await api.delete('token', 'note-3', passage, '44aa44')
    await api.delete('token', 'note-4', passage, null)
    await api.delete('token', 'note-5')
    expect(inner.delete).toHaveBeenCalledWith('token', 'note-3', passage, '44aa44')
    expect(seen).toEqual([
      { type: 'create', noteId: 'note-1', passage, affectsHighlights: false, userId: null },
      { type: 'create', noteId: 'note-color', passage, affectsHighlights: true, userId: null },
      { type: 'update', noteId: 'note-2', passage, affectsHighlights: true, userId: null },
      { type: 'update', noteId: 'note-2', passage, affectsHighlights: false, userId: null },
      { type: 'delete', noteId: 'note-3', passage, affectsHighlights: true, userId: null },
      { type: 'delete', noteId: 'note-4', passage, affectsHighlights: false, userId: null },
      { type: 'delete', noteId: 'note-5', passage: null, affectsHighlights: true, userId: null },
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
      expect(after).toEqual([
        { type: 'create', noteId: 'note-1', passage, affectsHighlights: false, userId: null },
      ])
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

  it('treats passage updates on colored notes as affecting highlights', async () => {
    const moved: Note = {
      ...coloredNote,
      passage: { version_id: 111, passage_id: 'JHN.3.17' },
    }
    const inner: NotesApi = {
      ...fakeApi(),
      update: jest.fn(async () => moved),
    }
    await withNotesChanges(inner).update('token', 'note-color', {
      passage: { version_id: 111, passage_id: 'JHN.3.17' },
    })
    expect(seen).toContainEqual({
      type: 'update',
      noteId: 'note-color',
      passage: moved.passage,
      affectsHighlights: true,
      userId: null,
    })
  })

  it('stamps the account captured when the write starts', async () => {
    let current = 'account-a'
    let resolveCreate!: (value: Note) => void
    const inner: NotesApi = {
      ...fakeApi(),
      create: () =>
        new Promise((resolve) => {
          resolveCreate = resolve
        }),
    }
    const api = withNotesChanges(inner, () => current)
    const pending = api.create('token', {
      request_id: 'r',
      content: '',
      status: 'private',
      color: '44aa44',
    })
    current = 'account-b'
    resolveCreate(coloredNote)
    await pending
    expect(seen).toEqual([
      {
        type: 'create',
        noteId: 'note-color',
        passage,
        affectsHighlights: true,
        userId: 'account-a',
      },
    ])
  })
})
