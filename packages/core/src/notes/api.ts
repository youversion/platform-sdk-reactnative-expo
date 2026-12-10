import {
  NotesClient,
  type CreateNote,
  type GetNotesOptions,
  type Note,
  type NotePassage,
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
  /**
   * Pass the note's `passage` so highlights refresh only its verses.
   * Pass `color` when known so a colorless delete does not drop pending paint.
   */
  delete: (
    accessToken: string,
    noteId: string,
    passage?: NotePassage,
    color?: string | null,
  ) => Promise<void>
}

export function createNotesApi(
  config: CreateNotesApiConfig,
  getUserId?: () => string | null,
): NotesApi {
  const client = new NotesClient(createApiClient(config))
  return withNotesChanges(
    {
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
    },
    getUserId,
  )
}

/** Wraps the mutations so each success raises {@link notifyNotesChanged}. */
export function withNotesChanges(api: NotesApi, getUserId?: () => string | null): NotesApi {
  return {
    list: api.list,
    get: api.get,
    async create(accessToken, data) {
      const userId = getUserId?.() ?? null
      const note = await api.create(accessToken, data)
      notifyNotesChanged({
        type: 'create',
        noteId: note.id,
        passage: note.passage ?? null,
        // Only a colored note can add or recolor paint.
        affectsHighlights: note.color != null,
        userId,
      })
      return note
    },
    async update(accessToken, noteId, data) {
      const userId = getUserId?.() ?? null
      const note = await api.update(accessToken, noteId, data)
      notifyNotesChanged({
        type: 'update',
        noteId,
        passage: note.passage ?? null,
        // Color edits recolor paint; passage moves or clears on a colored note do too.
        affectsHighlights:
          Object.hasOwn(data, 'color') ||
          (Object.hasOwn(data, 'passage') && note.color != null),
        userId,
      })
      return note
    },
    async delete(accessToken, noteId, passage, color) {
      const userId = getUserId?.() ?? null
      await api.delete(accessToken, noteId, passage, color)
      notifyNotesChanged({
        type: 'delete',
        noteId,
        passage: passage ?? null,
        // Unknown color stays true so a host that omits it still refreshes paint.
        affectsHighlights: color === undefined || color != null,
        userId,
      })
    },
  }
}
