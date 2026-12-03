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

const PAGE_SIZE = 99
const MAX_PAGES = 50

type Loaded = { key: string; notes: readonly Note[] }

const EMPTY: readonly Note[] = []

/**
 * Every saved note that touches the chapter, for indicators and the drawer. A refresh
 * keeps the last good list; a new chapter, version, or account starts empty, and lost
 * read access clears it.
 */
export function useChapterNotes(options: {
  scope: NoteChapterScope
  enabled: boolean
}): readonly Note[] {
  const { scope, enabled } = options
  const auth = useYVAuthOptional()
  const { appKey, apiHost } = useYouVersion()
  const notesApi = useNotes()
  const notesApiRef = useRef(notesApi)
  notesApiRef.current = notesApi
  const authRef = useRef(auth)
  authRef.current = auth

  const userId = auth?.isAuthenticated === true ? (auth.userInfo?.id ?? null) : null
  const canRead = enabled && userId !== null && auth?.grantedScopes?.includes('read_notes') === true
  const { versionId, book, chapter } = scope
  const key = canRead ? `${userId}|${appKey}|${apiHost}|${versionId}|${book}|${chapter}` : null

  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const keyRef = useRef(key)
  keyRef.current = key
  const seqRef = useRef(0)

  const load = useCallback(async () => {
    const requestKey = keyRef.current
    seqRef.current += 1
    const seq = seqRef.current
    if (requestKey === null || userId === null) {
      return
    }
    const current = (): boolean => seqRef.current === seq && keyRef.current === requestKey
    const token = await authRef.current?.getAccessToken()
    if (!current() || token === undefined || token.status !== 'ok' || token.userId !== userId) {
      return
    }
    const target = { versionId, book, chapter }
    const seen = new Set<string>()
    const notes: Note[] = []
    try {
      let pageToken: string | undefined
      const tokens = new Set<string>()
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const query: GetNotesOptions = {
          version_id: versionId,
          passage_id: `${book}.${chapter}`,
          page_size: PAGE_SIZE,
        }
        if (pageToken !== undefined) {
          query.page_token = pageToken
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
        const next = result.next_page_token
        if (next == null || next.length === 0 || tokens.has(next)) {
          break
        }
        tokens.add(next)
        pageToken = next
      }
    } catch (error) {
      const status = getHttpStatus(error)
      if (current() && (status === 401 || status === 403)) {
        setLoaded({ key: requestKey, notes: EMPTY })
      }
      return
    }
    setLoaded({ key: requestKey, notes })
  }, [userId, versionId, book, chapter])

  useEffect(() => {
    // Leaving drops the list, so coming back cannot flash notes the reload may not confirm.
    setLoaded((current) => (current === null || current.key === key ? current : null))
    void load()
  }, [key, load])

  useEffect(() => {
    if (key === null) {
      return
    }
    const stop = onNotesChanged(() => {
      void load()
    })
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void load()
      }
    })
    return () => {
      stop()
      subscription.remove()
    }
  }, [key, load])

  return loaded !== null && loaded.key === key ? loaded.notes : EMPTY
}
