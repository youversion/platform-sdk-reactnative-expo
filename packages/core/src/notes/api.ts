import {
  NotesClient,
  type CreateNote,
  type GetNotesOptions,
  type Note,
  type UpdateNote,
} from '@youversion/platform-core'

import { createApiClient } from '../api-client'
import { notifyNotesChanged } from './changes'
import type { NotePage } from './types'

export type CreateNotesApiConfig = {
  appKey: string
  installationId: string
  apiHost?: string
  additionalHeaders?: Record<string, string>
  timeout?: number
}

export type NotesApi = {
  list: (accessToken: string, options?: GetNotesOptions) => Promise<NotePage>
  get: (accessToken: string, noteId: string) => Promise<Note>
  create: (accessToken: string, data: CreateNote) => Promise<Note>
  update: (accessToken: string, noteId: string, data: UpdateNote) => Promise<Note>
  delete: (accessToken: string, noteId: string) => Promise<void>
}

export function createNotesApi(config: CreateNotesApiConfig): NotesApi {
  const client = new NotesClient(createApiClient(config))
  return withNotesChanges({
    list(accessToken, options) {
      return client.getNotes(options, accessToken)
    },
    get(accessToken, noteId) {
      return client.getNote(noteId, accessToken)
    },
    create(accessToken, data) {
      return client.createNote(data, accessToken)
    },
    update(accessToken, noteId, data) {
      return client.updateNote(noteId, data, accessToken)
    },
    delete(accessToken, noteId) {
      return client.deleteNote(noteId, accessToken)
    },
  })
}

/** Wraps the mutations so each success raises {@link notifyNotesChanged}. */
export function withNotesChanges(api: NotesApi): NotesApi {
  return {
    list: api.list,
    get: api.get,
    async create(accessToken, data) {
      const note = await api.create(accessToken, data)
      notifyNotesChanged({ type: 'create', noteId: note.id })
      return note
    },
    async update(accessToken, noteId, data) {
      const note = await api.update(accessToken, noteId, data)
      notifyNotesChanged({ type: 'update', noteId })
      return note
    },
    async delete(accessToken, noteId) {
      await api.delete(accessToken, noteId)
      notifyNotesChanged({ type: 'delete', noteId })
    },
  }
}
