/**
 * Raised after a successful create, update, or delete. Module-wide, like the drain
 * signals: a write anywhere refreshes every reader's indicators and highlights.
 */
export type NotesChange = {
  type: 'create' | 'update' | 'delete'
  noteId: string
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
      console.error('[YouVersion SDK] An onNotesChanged listener threw.', error)
    }
  }
}
