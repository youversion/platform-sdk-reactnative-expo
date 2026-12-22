import type { Note, UpdateNote } from '@youversion/platform-react-native-expo-core'

import type { NoteVisibility } from './note-draft'

/** The composer fields of a saved note being edited. */
export type NoteEditFields = {
  text: string
  visibility: NoteVisibility
  /** Lowercase hex without `#`, or null for no color. */
  color: string | null
}

/** Lowercase hex, or null for a missing or empty color, so spellings compare equal. */
export function normalizeNoteColor(color: string | null | undefined): string | null {
  if (color == null) {
    return null
  }
  const trimmed = color.trim().replace(/^#/, '').toLowerCase()
  return trimmed.length === 0 ? null : trimmed
}

export function noteEditFields(note: Note): NoteEditFields {
  return {
    text: note.content,
    visibility: note.status,
    color: normalizeNoteColor(note.color),
  }
}

/**
 * The PATCH body: only the fields that differ from the saved note. A removed color
 * is an explicit `null`. Passage and other metadata are never sent, so they keep their saved values.
 */
export function noteEditChanges(note: Note, fields: NoteEditFields): UpdateNote {
  const changes: UpdateNote = {}
  if (fields.text !== note.content) {
    changes.content = fields.text
  }
  if (fields.visibility !== note.status) {
    changes.status = fields.visibility
  }
  if (fields.color !== normalizeNoteColor(note.color)) {
    changes.color = fields.color
  }
  return changes
}

export function noteEditHasChanges(note: Note, fields: NoteEditFields): boolean {
  return Object.keys(noteEditChanges(note, fields)).length > 0
}

/** Deleting the note must keep text the user typed but never saved. */
export function noteEditHasUnsavedText(note: Note, fields: NoteEditFields): boolean {
  return fields.text !== note.content && fields.text.trim().length > 0
}

/** Save needs a change, and changed text cannot be blank: the API rejects empty content. */
export function noteEditCanSave(note: Note, fields: NoteEditFields): boolean {
  const changes = noteEditChanges(note, fields)
  if (Object.keys(changes).length === 0) {
    return false
  }
  return changes.content === undefined || changes.content.trim().length > 0
}
