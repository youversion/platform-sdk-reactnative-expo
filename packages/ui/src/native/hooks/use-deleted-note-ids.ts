import { useState, type Dispatch, type SetStateAction } from 'react'

const NO_DELETED: ReadonlySet<string> = new Set()

/** Drop deleted ids on the scope-change render. An effect would hide a same-id note for one paint. */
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
