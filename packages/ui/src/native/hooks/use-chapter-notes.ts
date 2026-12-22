import { getHttpStatus } from '@youversion/platform-core'
import {
  onNotesChanged,
  useNotes,
  useYouVersion,
  useYVAuthOptional,
  type GetNotesOptions,
  type Note,
} from '@youversion/platform-react-native-expo-core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'

import { noteTouchesChapter, type NoteChapterScope } from '../../lib/note-passages'
import { toError } from '../../lib/to-error'

const PAGE_SIZE = 99

export type UseChapterNotesOptions = NoteChapterScope & { enabled?: boolean }

export type UseChapterNotesResult = {
  notes: readonly Note[]
  loading: boolean
  error: Error | null
  refresh: () => Promise<void>
}

type Snapshot = Omit<UseChapterNotesResult, 'refresh'> & { key: string }

const EMPTY: readonly Note[] = []

/**
 * Every saved note touching the chapter. A refresh keeps the last good list; a new
 * chapter, version, or account starts empty, and lost read access clears it.
 */
export function useChapterNotes(options: UseChapterNotesOptions): UseChapterNotesResult {
  const { versionId, book, chapter, enabled = true } = options
  const auth = useYVAuthOptional()
  const { appKey, apiHost } = useYouVersion()
  const notesApi = useNotes()
  const notesApiRef = useRef(notesApi)
  notesApiRef.current = notesApi
  const authRef = useRef(auth)
  authRef.current = auth

  const userId = auth?.isAuthenticated === true ? (auth.userInfo?.id ?? null) : null
  const canRead = enabled && userId !== null && auth?.grantedScopes?.includes('read_notes') === true
  const key = canRead ? `${userId}|${appKey}|${apiHost}|${versionId}|${book}|${chapter}` : null

  const [loaded, setLoaded] = useState<Snapshot | null>(null)
  const keyRef = useRef(key)
  keyRef.current = key
  const seqRef = useRef(0)

  const refresh = useCallback(async () => {
    if (key === null || keyRef.current !== key) {
      return
    }
    seqRef.current += 1
    const seq = seqRef.current
    const current = (): boolean => seqRef.current === seq && keyRef.current === key
    setLoaded((prev) => ({
      key,
      notes: prev?.key === key ? prev.notes : EMPTY,
      loading: true,
      error: null,
    }))
    const target = { versionId, book, chapter }
    const seen = new Set<string>()
    const notes: Note[] = []
    try {
      const token = await authRef.current?.getAccessToken()
      if (!current()) {
        return
      }
      if (token?.status === 'unavailable' && token.reason === 'refresh-failed') {
        throw new Error('Could not refresh the access token')
      }
      if (token?.status !== 'ok' || token.userId !== userId) {
        setLoaded({ key, notes: EMPTY, loading: false, error: null })
        return
      }
      let pageToken: string | undefined
      const tokens = new Set<string>()
      do {
        const query: GetNotesOptions = {
          version_id: versionId,
          passage_id: `${book}.${chapter}`,
          page_size: PAGE_SIZE,
        }
        if (pageToken !== undefined) {
          query.page_token = pageToken
          tokens.add(pageToken)
        }
        const result = await notesApiRef.current.list(token.token, query)
        if (!current()) {
          return
        }
        for (const note of result.data) {
          if (!seen.has(note.id) && noteTouchesChapter(note, target)) {
            seen.add(note.id)
            notes.push(note)
          }
        }
        pageToken = result.next_page_token ?? undefined
      } while (pageToken !== undefined && pageToken.length > 0 && !tokens.has(pageToken))
      setLoaded({ key, notes, loading: false, error: null })
    } catch (error) {
      if (!current()) {
        return
      }
      const status = getHttpStatus(error)
      setLoaded((prev) => ({
        key,
        notes: status === 401 || status === 403 ? EMPTY : (prev?.notes ?? EMPTY),
        loading: false,
        error: toError(error),
      }))
    }
  }, [key, userId, versionId, book, chapter])

  useEffect(() => {
    if (key === null) {
      setLoaded(null)
      return
    }
    keyRef.current = key
    void refresh()
    const stop = onNotesChanged(() => {
      void refresh()
    })
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refresh()
      }
    })
    return () => {
      keyRef.current = null
      seqRef.current += 1
      stop()
      subscription.remove()
    }
  }, [key, refresh])

  const snapshot = loaded?.key === key ? loaded : null
  return {
    notes: snapshot?.notes ?? EMPTY,
    loading: snapshot?.loading ?? key !== null,
    error: snapshot?.error ?? null,
    refresh,
  }
}
