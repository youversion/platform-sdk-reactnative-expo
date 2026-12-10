import { useCallback, useMemo, useRef } from 'react'

import { useYVAuthOptional } from '../auth'
import { useYouVersion } from '../use-youversion'
import { createNotesApi, withNotesChanges, type NotesApi } from './api'

export type UseNotesResult = NotesApi

export function useNotes(): UseNotesResult {
  const { appKey, apiHost, installationId, hookOverrides } = useYouVersion()
  const auth = useYVAuthOptional()
  const userIdRef = useRef(auth?.userInfo?.id ?? null)
  userIdRef.current = auth?.userInfo?.id ?? null
  const getUserId = useCallback(() => userIdRef.current, [])
  const override = hookOverrides?.useNotes
  const api = useMemo(
    () => createNotesApi({ appKey, apiHost, installationId }, getUserId),
    [appKey, apiHost, installationId, getUserId],
  )
  const overridden = override?.()
  // An override (tests, previews) still raises the signal.
  const wrapped = useMemo(
    () => (overridden === undefined ? undefined : withNotesChanges(overridden, getUserId)),
    [overridden, getUserId],
  )
  return wrapped ?? api
}
