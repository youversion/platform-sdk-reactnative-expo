import { useState, type Dispatch, type SetStateAction } from 'react'

const NO_DELETED: ReadonlySet<string> = new Set()

/**
 * Ids hidden until the chapter list reloads.
 * A new scope drops them on this render. An effect would keep the previous
 * chapter's ids for one paint, so a note with the same id would stay hidden.
 */
export function useDeletedNoteIds(
  scopeKey: string,
): readonly [ReadonlySet<string>, Dispatch<SetStateAction<ReadonlySet<string>>>] {
  const [storedIds, setStoredIds] = useState<ReadonlySet<string>>(NO_DELETED)
  const [prevScopeKey, setPrevScopeKey] = useState(scopeKey)
  if (scopeKey !== prevScopeKey) {
    setPrevScopeKey(scopeKey)
    setStoredIds(NO_DELETED)
  }
  const ids = scopeKey === prevScopeKey ? storedIds : NO_DELETED
  return [ids, setStoredIds]
}
