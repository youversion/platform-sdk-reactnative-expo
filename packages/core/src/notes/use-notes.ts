import { useMemo } from 'react'

import { useYouVersion } from '../use-youversion'
import { createNotesApi, withNotesChanges, type NotesApi } from './api'

export type UseNotesResult = NotesApi

export function useNotes(): UseNotesResult {
  const { appKey, apiHost, installationId, hookOverrides } = useYouVersion()
  const override = hookOverrides?.useNotes
  const api = useMemo(
    () => createNotesApi({ appKey, apiHost, installationId }),
    [appKey, apiHost, installationId],
  )
  const overridden = override?.()
  // An override (tests, previews) still raises the signal, so readers refresh the same way.
  const wrapped = useMemo(
    () => (overridden === undefined ? undefined : withNotesChanges(overridden)),
    [overridden],
  )
  return wrapped ?? api
}
