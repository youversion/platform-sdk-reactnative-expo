import { useState, type Dispatch, type SetStateAction } from 'react'

const NO_DELETED: ReadonlySet<string> = new Set()

/** Deleted note ids for the current scope. A new scope clears them. */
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
