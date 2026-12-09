import {
  parseChapterScopeFromUsfm,
  type FetchBibleContent,
} from '@youversion/platform-react-native-expo-core'
import type { FootnoteData } from '../../types/bible-ui-types'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { z } from 'zod'

import { stripDirectionMarks } from './direction-mark'
import { parsePassage, type ParsedPassage } from './parse-passage'

/**
 * Where a passage lives. `usfm` is the API path segment; `book` and `chapter`
 * name the catalog chapter (numeric or intro). Highlight paint still needs a
 * numeric chapter — use `highlightScopeFor` for that. Build one with
 * `chapterRef` or `passageRefFor`.
 */
export type PassageRef = {
  /** `JHN.3`, `JHN.INTRO`, `JHN.3.16`, or `JHN.3.16-18`. */
  usfm: string
  book: string
  chapter: string
}

/** A whole chapter, by any chapter id the catalog uses, intros included. */
export function chapterRef(book: string, chapter: string): PassageRef {
  return { usfm: `${book}.${chapter}`, book, chapter }
}

/**
 * A consumer USFM (chapter, verse, or range) the reader can fetch. Accepts
 * catalog chapter ids such as `INTRO`. Numeric chapter rules stay with the
 * highlight-scope parser; `null` when the string is not a book.chapter address.
 */
export function passageRefFor(usfm: string): PassageRef | null {
  const scope = parseChapterScopeFromUsfm(usfm)
  if (scope !== null) {
    return { usfm, book: scope.book, chapter: scope.chapter }
  }
  // Catalog ids (e.g. INTRO) load as chapters but are not highlight-scoped.
  const parts = usfm.split('.')
  if (parts.length !== 2) {
    return null
  }
  const [book, chapter] = parts
  if (!book || !chapter) {
    return null
  }
  // A numeric chapter that failed the scope parser (e.g. `0`) stays refused.
  if (/^\d+$/.test(chapter)) {
    return null
  }
  return { usfm, book, chapter }
}

export type LoadedPassage = PassageRef & {
  /** `${versionId}:${usfm}`; compare before trusting the content. */
  key: string
  versionId: number
  parsed: ParsedPassage
  /** Human reference from the API, e.g. "John 3" or "John 3:16". */
  reference: string
}

export type PassageError = 'offline' | 'unavailable' | 'failed'

export type PassageLoad = {
  /** The last passage that loaded; it stays up, dimmed, while the next one loads. */
  passage: LoadedPassage | null
  loading: boolean
  error: PassageError | null
  retry: () => void
}

const passageBodySchema = z.object({
  content: z.string(),
  reference: z.string().optional(),
})

const versionBodySchema = z.object({
  copyright: z.string().nullish(),
  promotional_content: z.string().nullish(),
  publisher_url: z.string().nullish(),
})

export function passageKey(versionId: number, ref: PassageRef): string {
  return `${versionId}:${ref.usfm}`
}

/** HTML the host already holds. When set, `usePassage` parses it and does not fetch. */
export type SuppliedPassageHtml = {
  content: string
  reference?: string
}

/** Fetches through the native content cache and parses off the same tick; a `null` ref skips the request. */
export function usePassage(
  fetchBibleContent: FetchBibleContent,
  versionId: number,
  address: PassageRef | null,
  supplied: SuppliedPassageHtml | null = null,
): PassageLoad {
  const [passage, setPassage] = useState<LoadedPassage | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<PassageError | null>(null)
  const [attempt, setAttempt] = useState(0)
  // Strings, so an address rebuilt each render does not refetch.
  const usfm = address?.usfm ?? null
  const book = address?.book ?? ''
  const chapter = address?.chapter ?? ''
  const suppliedContent = supplied?.content ?? null
  const suppliedReference = supplied?.reference

  const suppliedLoad = useMemo((): {
    passage: LoadedPassage | null
    error: PassageError | null
  } | null => {
    if (suppliedContent === null || usfm === null) {
      return null
    }
    const requested: PassageRef = { usfm, book, chapter }
    try {
      return {
        passage: {
          ...requested,
          key: passageKey(versionId, requested),
          versionId,
          parsed: parsePassage(suppliedContent),
          reference:
            suppliedReference !== undefined && suppliedReference.length > 0
              ? suppliedReference
              : fallbackReference(requested),
        },
        error: null,
      }
    } catch {
      return { passage: null, error: 'failed' }
    }
  }, [book, chapter, suppliedContent, suppliedReference, usfm, versionId])

  useEffect(() => {
    if (suppliedContent !== null || usfm === null) {
      setPending(null)
      setError(null)
      return
    }
    let cancelled = false
    const requested: PassageRef = { usfm, book, chapter }
    const key = passageKey(versionId, requested)
    setPending(key)
    setError(null)
    const path = `/v1/bibles/${versionId}/passages/${usfm}?format=html&include_headings=true&include_notes=true`
    fetchBibleContent({ path })
      .then((response) => {
        if (cancelled) {
          return
        }
        // Only 403/404 mean the version lacks this passage; rate limits, 5xx, and
        // bad bodies are transient, so they stay retryable instead of reading as missing.
        if (response.status === 403 || response.status === 404) {
          setError('unavailable')
          return
        }
        const body = response.status === 200 ? parseBody(passageBodySchema, response.body) : null
        if (body === null) {
          setError('failed')
          return
        }
        // Parse here, not in the chain: a throw on bad markup is a content failure, not offline.
        let parsed: ParsedPassage
        try {
          parsed = parsePassage(body.content)
        } catch {
          setError('failed')
          return
        }
        setPassage({
          ...requested,
          key,
          versionId,
          parsed,
          reference: body.reference ?? fallbackReference(requested),
        })
      })
      .catch(() => {
        if (!cancelled) {
          setError('offline')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPending(null)
        }
      })
    return () => {
      cancelled = true
    }
  }, [attempt, usfm, book, chapter, fetchBibleContent, suppliedContent, versionId])

  const retry = (): void => setAttempt((n) => n + 1)
  if (suppliedLoad !== null) {
    return {
      passage: suppliedLoad.passage,
      loading: false,
      error: suppliedLoad.error,
      retry,
    }
  }
  return {
    passage,
    loading: pending !== null,
    error,
    retry,
  }
}

/** `JHN 3` for a chapter, `JHN 3:16` for a verse, when the API sends no reference. */
function fallbackReference({ usfm, book }: PassageRef): string {
  return `${book} ${usfm.slice(book.length + 1).replace('.', ':')}`
}

/**
 * `FootnoteContent` treats `reference` as a chapter label and appends
 * `:${verseNum}`. Verse and range API strings must be trimmed to the chapter.
 * Drops API U+200E / U+200F so an RTL heading is not scrambled by a leftover mark.
 */
export function chapterReference(reference: string | undefined): string | undefined {
  if (reference === undefined) {
    return undefined
  }
  const cleaned = stripDirectionMarks(reference)
  const colon = cleaned.indexOf(':')
  return colon === -1 ? cleaned : cleaned.slice(0, colon)
}

/** The footnote sheet payload for a tapped note. `verse` null is a note outside any verse. */
export function footnoteFor(
  passage: LoadedPassage | null,
  verse: number | null,
  html: string,
): FootnoteData {
  const info = verse === null ? undefined : passage?.parsed.verses.get(verse)
  return {
    verseNum: verse === null ? '' : String(verse),
    notes: info?.notes ?? [html],
    verseHtml: info?.html ?? '',
    reference: chapterReference(passage?.reference),
  }
}

export type PassageMessageKey =
  | 'offlineConnectionLostMessage'
  | 'passageUnavailable'
  | 'generic.requestErrorBody'

/** One message per failure. A version lookup error (`offline` or `failed`) maps the same way. */
export function passageErrorKey(error: PassageError): PassageMessageKey {
  switch (error) {
    case 'offline':
      return 'offlineConnectionLostMessage'
    case 'unavailable':
      return 'passageUnavailable'
    case 'failed':
      return 'generic.requestErrorBody'
  }
}

export type VersionCopyrightError = 'offline' | 'failed'

export type VersionCopyright = {
  copyright: string | null
  publisherUrl: string | null
  /** True while an enabled lookup has not settled. */
  loading: boolean
  /** Set when the lookup failed. An empty copyright is a success, not a failure. */
  error: VersionCopyrightError | null
  retry: () => void
}

type VersionCopyrightValue = {
  copyright: string | null
  publisherUrl: string | null
}

type VersionCopyrightPhase =
  | { versionId: number; kind: 'loading' }
  | { versionId: number; kind: 'ready'; value: VersionCopyrightValue }
  | { versionId: number; kind: 'failed'; error: VersionCopyrightError }

const NO_COPYRIGHT: VersionCopyrightValue = { copyright: null, publisherUrl: null }

/** Copyright line and publisher link. A failure stays on `error` so the caller can retry. */
export function useVersionCopyright(
  fetchBibleContent: FetchBibleContent,
  versionId: number,
  { enabled = true }: { enabled?: boolean } = {},
): VersionCopyright {
  const [phase, setPhase] = useState<VersionCopyrightPhase | null>(null)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => {
    setPhase({ versionId, kind: 'loading' })
    setAttempt((count) => count + 1)
  }, [versionId])

  useEffect(() => {
    if (!enabled) {
      return
    }
    let cancelled = false
    fetchBibleContent({ path: `/v1/bibles/${versionId}` })
      .then((response) => {
        const body = response.status === 200 ? parseBody(versionBodySchema, response.body) : null
        if (cancelled) {
          return
        }
        if (body === null) {
          setPhase({ versionId, kind: 'failed', error: 'failed' })
          return
        }
        setPhase({
          versionId,
          kind: 'ready',
          value: {
            copyright: body.copyright?.trim() || body.promotional_content?.trim() || null,
            publisherUrl: body.publisher_url?.trim() || null,
          },
        })
      })
      .catch(() => {
        if (!cancelled) {
          setPhase({ versionId, kind: 'failed', error: 'offline' })
        }
      })
    return () => {
      cancelled = true
    }
  }, [attempt, enabled, fetchBibleContent, versionId])

  const current = enabled && phase !== null && phase.versionId === versionId ? phase : null
  const value = current?.kind === 'ready' ? current.value : NO_COPYRIGHT
  const loading = enabled && (current === null || current.kind === 'loading')
  const error = current?.kind === 'failed' ? current.error : null
  return useMemo(() => ({ ...value, loading, error, retry }), [error, loading, retry, value])
}

export function parseBody<T>(schema: z.ZodType<T>, body: string): T | null {
  try {
    const parsed = schema.safeParse(JSON.parse(body))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}
