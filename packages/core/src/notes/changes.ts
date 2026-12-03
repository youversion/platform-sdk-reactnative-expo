/**
 * Raised after a successful create, update, or delete, so readers reload their
 * note indicators and re-fetch highlights a colored note may have painted.
 * Module-wide like the drain signals: a write anywhere invalidates every reader.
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

/**
 * A throwing listener must not fail a write the server already accepted, or starve the
 * listeners after it, so its error is rethrown on a later tick instead.
 */
export function notifyNotesChanged(change: NotesChange): void {
  for (const listener of listeners) {
    try {
      listener(change)
    } catch (error) {
      setTimeout(() => {
        throw error
      }, 0)
    }
  }
}
