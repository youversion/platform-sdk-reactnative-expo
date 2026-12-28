import type { NotePassage } from '@youversion/platform-core'

import { logSdkError } from '../sdk-log'

/**
 * Raised after a successful create, update, or delete. Module-wide, like the drain
 * signals: a write anywhere refreshes every reader's indicators and highlights.
 */
export type NotesChange = {
  type: 'create' | 'update' | 'delete'
  noteId: string
  /** The note's passage. `null` when a delete did not pass it; readers then refresh every verse. */
  passage: NotePassage | null
  /**
   * True when this write can add, recolor, or clear a highlight. Create when
   * the note has a color; delete when the note's color is set or unknown;
   * updates only when the payload includes `color`. Colorless creates, known
   * colorless deletes, and text-only edits stay false so a pending highlight
   * write is not wiped by a stale GET.
   */
  affectsHighlights: boolean
  /**
   * Account that started the write. Captured before the request so a finish
   * after sign-out or account switch does not clear another session's
   * highlight reconciliation.
   */
  userId: string | null
}

export type NotesChangeListener = (change: NotesChange) => void

const listeners = new Set<NotesChangeListener>()

export function onNotesChanged(listener: NotesChangeListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

// A throwing listener must not fail an accepted write or skip the rest. Logged, not
// rethrown, because a rethrow crashes a release build.
export function notifyNotesChanged(change: NotesChange): void {
  for (const listener of listeners) {
    try {
      listener(change)
    } catch (error) {
      logSdkError('An onNotesChanged listener threw.', error)
    }
  }
}
