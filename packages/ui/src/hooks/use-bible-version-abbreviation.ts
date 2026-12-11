import { useYouVersion, type FetchBibleContent } from '@youversion/platform-react-native-expo-core'
import { useCallback, useEffect, useState } from 'react'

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

type CacheEntry =
  | { kind: 'ready'; meta: VersionMeta }
  | { kind: 'pending'; promise: Promise<VersionLookupResult> }

type VersionCache = {
  epoch: number
  entries: Map<number, CacheEntry>
}

const caches = new WeakMap<FetchBibleContent, VersionCache>()
let cacheEpoch = 0

function entriesFor(fetchBibleContent: FetchBibleContent): Map<number, CacheEntry> {
  const existing = caches.get(fetchBibleContent)
  if (existing !== undefined && existing.epoch === cacheEpoch) {
    return existing.entries
  }
  const entries = new Map<number, CacheEntry>()
  caches.set(fetchBibleContent, { epoch: cacheEpoch, entries })
  return entries
}

function peekReady(
  fetchBibleContent: FetchBibleContent,
  versionId: number,
): VersionMeta | undefined {
  const cache = caches.get(fetchBibleContent)
  if (cache === undefined || cache.epoch !== cacheEpoch) {
    return undefined
  }
  const entry = cache.entries.get(versionId)
  if (entry === undefined || entry.kind !== 'ready') {
    return undefined
  }
  return entry.meta
}

function loadShared(
  fetchBibleContent: FetchBibleContent,
  versionId: number,
): Promise<VersionLookupResult> {
  const entries = entriesFor(fetchBibleContent)
  const existing = entries.get(versionId)
  if (existing !== undefined) {
    if (existing.kind === 'ready') {
      return Promise.resolve({ ok: true, meta: existing.meta })
    }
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

  const pending: CacheEntry = { kind: 'pending', promise }
  entries.set(versionId, pending)

  void promise.then((result) => {
    if (entries.get(versionId) !== pending) {
      return
    }
    if (!result.ok) {
      entries.delete(versionId)
      return
    }
    const ready: CacheEntry = { kind: 'ready', meta: result.meta }
    entries.set(versionId, ready)
  })

  return promise
}

/** Drops shared abbreviation results so the next test or retry starts clean. */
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
  const [versionIdForState, setVersionIdForState] = useState(versionId)
  // One version's short name and language move together: a mix of two versions would hand the
  // consumer this version's name with the last one's language.
  const [meta, setMeta] = useState<OwnedMeta | null>(() => {
    const ready = peekReady(fetchBibleContent, versionId)
    if (ready === undefined) {
      return null
    }
    return { versionId, value: ready }
  })
  const [settled, setSettled] = useState(meta !== null)
  const [attempt, setAttempt] = useState(0)
  const [errorOwned, setErrorOwned] = useState<{
    versionId: number
    error: VersionLookupError
  } | null>(null)
  const retry = useCallback(() => {
    entriesFor(fetchBibleContent).delete(versionId)
    setErrorOwned(null)
    setSettled(false)
    setAttempt((n) => n + 1)
  }, [fetchBibleContent, versionId])

  if (versionIdForState !== versionId) {
    setVersionIdForState(versionId)
    const ready = peekReady(fetchBibleContent, versionId)
    if (ready !== undefined) {
      setMeta({ versionId, value: ready })
      setSettled(true)
      setErrorOwned(null)
    } else {
      setSettled(false)
    }
  }

  if (enabled && !settled) {
    const ready = peekReady(fetchBibleContent, versionId)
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
    const ready = peekReady(fetchBibleContent, versionId)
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
