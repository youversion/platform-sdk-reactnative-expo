import { useYouVersion, type FetchBibleContent } from '@youversion/platform-react-native-expo-core'
import { useCallback, useEffect, useRef, useState } from 'react'

import { versionMetaFromBody, type VersionMeta } from '../lib/bible-version-abbreviation'

export type VersionLookupError = 'offline' | 'failed'

export type BibleVersionAbbreviation = {
  abbreviation: string | null
  languageId: string | null
  isLoading: boolean
  /** Set when this version's lookup failed. A settled empty name is not a failure. */
  error: VersionLookupError | null
  retry: () => void
}

const EMPTY_META: VersionMeta = { abbreviation: null, languageId: null }

/** The version each short name belongs to, so a settled miss cannot keep the last one's. */
type OwnedMeta = {
  versionId: number
  value: VersionMeta
}

type VersionLookupResult =
  | { ok: true; meta: VersionMeta }
  | { ok: false; error: VersionLookupError }

type PendingLookup = {
  promise: Promise<VersionLookupResult>
}

type VersionCache = {
  epoch: number
  entries: Map<number, PendingLookup>
}

const caches = new WeakMap<FetchBibleContent, VersionCache>()
let cacheEpoch = 0

function entriesFor(fetchBibleContent: FetchBibleContent): Map<number, PendingLookup> {
  const existing = caches.get(fetchBibleContent)
  if (existing !== undefined && existing.epoch === cacheEpoch) {
    return existing.entries
  }
  const entries = new Map<number, PendingLookup>()
  caches.set(fetchBibleContent, { epoch: cacheEpoch, entries })
  return entries
}

function loadShared(
  fetchBibleContent: FetchBibleContent,
  versionId: number,
): Promise<VersionLookupResult> {
  const entries = entriesFor(fetchBibleContent)
  const existing = entries.get(versionId)
  if (existing !== undefined) {
    return existing.promise
  }

  const promise = fetchBibleContent({
    path: `/v1/bibles/${versionId}`,
  })
    .then((response): VersionLookupResult => {
      if (response.status !== 200) {
        return { ok: false, error: 'failed' }
      }
      return { ok: true, meta: versionMetaFromBody(response.body) }
    })
    .catch((): VersionLookupResult => ({ ok: false, error: 'offline' }))

  const pending: PendingLookup = { promise }
  entries.set(versionId, pending)

  void promise.finally(() => {
    if (entries.get(versionId) === pending) {
      entries.delete(versionId)
    }
  })

  return promise
}

/** Drops in-flight abbreviation requests so the next test starts clean. */
export function clearBibleVersionAbbreviationCache(): void {
  cacheEpoch += 1
}

/** Loads the short version name and language for the toolbar. */
export function useBibleVersionAbbreviation(
  versionId: number,
  options?: { enabled?: boolean },
): BibleVersionAbbreviation {
  const enabled = options?.enabled ?? true
  const { fetchBibleContent } = useYouVersion()
  // Settled names stay on this mount. A later mount asks Core, which applies Cache-Control.
  const settledByVersion = useRef(new Map<number, VersionMeta>())
  const settledForFetch = useRef(fetchBibleContent)
  const [versionIdForState, setVersionIdForState] = useState(versionId)
  // One version's short name and language move together: a mix of two versions would hand the
  // consumer this version's name with the last one's language.
  const [meta, setMeta] = useState<OwnedMeta | null>(null)
  const [settled, setSettled] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [errorOwned, setErrorOwned] = useState<{
    versionId: number
    error: VersionLookupError
  } | null>(null)
  const retry = useCallback(() => {
    settledByVersion.current.delete(versionId)
    entriesFor(fetchBibleContent).delete(versionId)
    setErrorOwned(null)
    setSettled(false)
    setAttempt((n) => n + 1)
  }, [fetchBibleContent, versionId])

  if (settledForFetch.current !== fetchBibleContent) {
    settledForFetch.current = fetchBibleContent
    settledByVersion.current.clear()
    setMeta(null)
    setSettled(false)
    setErrorOwned(null)
  }

  if (versionIdForState !== versionId) {
    setVersionIdForState(versionId)
    const ready = settledByVersion.current.get(versionId)
    if (ready !== undefined) {
      setMeta({ versionId, value: ready })
      setSettled(true)
      setErrorOwned(null)
    } else {
      setSettled(false)
    }
  }

  if (enabled && !settled) {
    const ready = settledByVersion.current.get(versionId)
    if (ready !== undefined) {
      setMeta({ versionId, value: ready })
      setErrorOwned(null)
      setSettled(true)
    }
  }

  useEffect(() => {
    if (!enabled) {
      return
    }
    const ready = settledByVersion.current.get(versionId)
    if (ready !== undefined) {
      setMeta({ versionId, value: ready })
      setSettled(true)
      setErrorOwned(null)
      return
    }

    let cancelled = false
    setSettled(false)

    void loadShared(fetchBibleContent, versionId)
      .then((result) => {
        if (cancelled) {
          return
        }
        if (!result.ok) {
          // Leave `meta` on the version it came from. `isStale` then drops it, so a
          // failed lookup cannot keep the previous version's name or language.
          setErrorOwned({ versionId, error: result.error })
          return
        }
        settledByVersion.current.set(versionId, result.meta)
        setMeta({ versionId, value: result.meta })
        setErrorOwned(null)
      })
      .finally(() => {
        if (!cancelled) {
          setSettled(true)
        }
      })

    return () => {
      cancelled = true
    }
  }, [attempt, enabled, fetchBibleContent, versionId])

  const isLoading = enabled && !settled
  // The last short name can stay on the return while `isLoading` is true. The toolbar
  // covers it with a spinner.
  const isStale = meta === null || (meta.versionId !== versionId && !isLoading)
  const error =
    errorOwned !== null && errorOwned.versionId === versionId && !isLoading
      ? errorOwned.error
      : null
  return { ...(isStale ? EMPTY_META : meta.value), isLoading, error, retry }
}
