import { getHttpStatus } from '@youversion/platform-core'
import {
  NOTE_SCOPES,
  useNotes,
  useYouVersion,
  useYVAuthOptional,
  type HighlightScope,
  type Note,
} from '@youversion/platform-react-native-expo-core'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Alert } from 'react-native'

import { useSdkTranslation } from '../../i18n/use-sdk-translation'
import {
  noteEditCanSave,
  noteEditChanges,
  noteEditFields,
  noteEditHasChanges,
  noteEditHasUnsavedText,
  type NoteEditFields,
} from '../../lib/note-edit'
import type { NoteVisibility } from '../../lib/note-draft'
import { useNextRender } from './use-next-render'

export type NoteEditSession = {
  id: number
  note: Note
  /** The saved passage's label, used as the editor title. */
  passage: string
  fields: NoteEditFields
  saving: boolean
  /** The account the note was opened under. Another account closes the editor. */
  userId: string
  /** Bound at start so a later account change can be compared without reading refs. */
  accountKey: string
  /** Bound at start so a later chapter/version change can be compared without reading refs. */
  scopeKey: string
  /** Save already re-prompted after an auth failure; a second one shows an error (ADR 0016). */
  authRetried: boolean
}

export type NoteDismissAction = 'back' | 'close'

type NoteEditorController = {
  session: NoteEditSession | null
  canSave: boolean
  start: (note: Note, passage: string) => boolean
  setText: (text: string) => void
  setVisibility: (visibility: NoteVisibility) => void
  setColor: (color: string | null) => void
  save: () => Promise<void>
  /** True while the edit stays: a save is running or a discard confirmation is up. */
  requestDismiss: (action?: NoteDismissAction) => boolean
  /** Drops the edit without asking, as when the composer closes. */
  cancel: () => void
  /** Confirms, then deletes from the list. Resolves true once the server has deleted the note. */
  deleteNote: (note: Note) => Promise<boolean>
  /** Confirms, then deletes the open edit. Resolves true once the server has deleted the note. */
  deleteFromEdit: () => Promise<boolean>
  deletingId: string | null
}

function isLive(ref: { current: NoteEditSession | null }, id: number): boolean {
  return ref.current?.id === id
}

/** Edits and deletes saved notes. Both need `write_notes`; a missing grant asks to sign in first. */
export function useNoteEditor(options: {
  scope: HighlightScope
  /** After a confirmed discard via Close, also dismiss the sheet. */
  onDiscardClose?: () => void
}): NoteEditorController {
  const { scope, onDiscardClose } = options
  const auth = useYVAuthOptional()
  const { appKey, apiHost } = useYouVersion()
  const notes = useNotes()
  const { t } = useSdkTranslation()
  const [session, setSessionState] = useState<NoteEditSession | null>(null)
  const sessionRef = useRef(session)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const deletingRef = useRef<string | null>(null)
  // Notes whose delete already re-prompted after an auth failure.
  const deleteAuthRetried = useRef(new Set<string>())
  const authRef = useRef(auth)
  authRef.current = auth
  const notesRef = useRef(notes)
  notesRef.current = notes
  const nextId = useRef(0)
  const nextRender = useNextRender()
  const dismissAction = useRef<NoteDismissAction>('back')
  const discardCloseRef = useRef<(() => void) | null>(null)

  const setSession = useCallback((next: NoteEditSession | null) => {
    sessionRef.current = next
    setSessionState(next)
  }, [])

  const userId = auth?.isAuthenticated === true ? (auth.userInfo?.id ?? null) : null
  const accountKey = userId === null ? null : `${userId}|${appKey}|${apiHost}`
  const scopeKey = `${scope.versionId}|${scope.book}|${scope.chapter}`

  // Another account, or leaving the chapter, drops the edit without asking.
  // Compare props to session state only. Do not write sessionRef during render:
  // an abandoned concurrent render would leave the UI open with a null ref.
  const sessionStale =
    session !== null &&
    (session.accountKey !== accountKey || session.scopeKey !== scopeKey)
  if (sessionStale) {
    setSessionState(null)
  }
  const liveSession = sessionStale ? null : session

  useLayoutEffect(() => {
    if (session === null) {
      sessionRef.current = null
    }
  }, [session])

  const showError = useCallback(() => {
    Alert.alert(t('error'), t('generic.requestErrorBody'), [{ text: t('ok') }])
  }, [t])

  const ensureWrite = useCallback(async (): Promise<boolean> => {
    const current = authRef.current
    if (current?.grantedScopes?.includes('write_notes') === true) {
      return true
    }
    if (current === null) {
      return false
    }
    try {
      await current.signIn({ scopes: NOTE_SCOPES })
    } catch {
      showError()
      return false
    }
    await nextRender()
    return authRef.current?.grantedScopes?.includes('write_notes') === true
  }, [nextRender, showError])

  // The server refused the grant: forget it and ask again. The edit stays to retry.
  const reauthorize = useCallback(async () => {
    const current = authRef.current
    if (current === null) {
      return
    }
    current.invalidateGrantedScopes()
    try {
      await current.signIn({ scopes: NOTE_SCOPES })
    } catch {
      showError()
    }
  }, [showError])

  /** A token for `owner`, or null when there is none or it belongs to someone else. */
  const tokenFor = useCallback(async (owner: string): Promise<string | null> => {
    const token = await authRef.current?.getAccessToken()
    if (token === undefined || token.status !== 'ok' || token.userId !== owner) {
      return null
    }
    return token.token
  }, [])

  const start = useCallback(
    (note: Note, passage: string) => {
      if (sessionRef.current !== null || userId === null || accountKey === null) {
        return false
      }
      nextId.current += 1
      setSession({
        id: nextId.current,
        note,
        passage,
        fields: noteEditFields(note),
        saving: false,
        userId,
        accountKey,
        scopeKey,
        authRetried: false,
      })
      return true
    },
    [accountKey, scopeKey, setSession, userId],
  )

  const update = useCallback(
    (patch: Partial<NoteEditFields>) => {
      const current = sessionRef.current
      // Delete holds the edit until the server answers. A text change would be
      // saved onto a note that is already being removed.
      if (current === null || current.saving || deletingRef.current !== null) {
        return
      }
      setSession({ ...current, fields: { ...current.fields, ...patch } })
    },
    [setSession],
  )

  const save = useCallback(async () => {
    const current = sessionRef.current
    if (
      current === null ||
      current.saving ||
      deletingRef.current !== null ||
      !noteEditCanSave(current.note, current.fields)
    ) {
      return
    }
    const { id, note, fields, userId: owner } = current
    setSession({ ...current, saving: true })
    const stopSaving = () => {
      const active = sessionRef.current
      if (active !== null && active.id === id) {
        setSession({ ...active, saving: false })
      }
    }
    // A cancelled or refused grant keeps the edit open to retry.
    if (!(await ensureWrite()) || !isLive(sessionRef, id)) {
      stopSaving()
      return
    }
    try {
      const token = await tokenFor(owner)
      if (!isLive(sessionRef, id)) {
        return
      }
      if (token === null) {
        stopSaving()
        showError()
        return
      }
      // Raises notes-changed, which reloads markers, the saved list, and highlights.
      await notesRef.current.update(token, note.id, noteEditChanges(note, fields))
      if (isLive(sessionRef, id)) {
        setSession(null)
      }
    } catch (error) {
      if (!isLive(sessionRef, id)) {
        return
      }
      const status = getHttpStatus(error)
      const active = sessionRef.current
      if ((status === 401 || status === 403) && active !== null && !active.authRetried) {
        setSession({ ...active, authRetried: true })
        await reauthorize()
        stopSaving()
        return
      }
      stopSaving()
      showError()
    }
  }, [ensureWrite, reauthorize, setSession, showError, tokenFor])

  discardCloseRef.current = onDiscardClose ?? null

  const requestDismiss = useCallback((action: NoteDismissAction = 'back'): boolean => {
    const current = sessionRef.current
    if (current === null) {
      return false
    }
    // Same as a save: Back and Close wait until the delete finishes.
    if (current.saving || deletingRef.current !== null) {
      return true
    }
    if (!noteEditHasChanges(current.note, current.fields)) {
      setSession(null)
      if (action === 'close') {
        discardCloseRef.current?.()
      }
      return false
    }
    const { id } = current
    dismissAction.current = action
    Alert.alert(t('notesDiscardTitle'), t('notesDiscardMessage'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('notesDiscard'),
        style: 'destructive',
        onPress: () => {
          if (isLive(sessionRef, id)) {
            setSession(null)
            if (dismissAction.current === 'close') {
              discardCloseRef.current?.()
            }
          }
        },
      },
    ])
    return true
  }, [setSession, t])

  const cancel = useCallback(() => {
    if (sessionRef.current !== null) {
      setSession(null)
    }
  }, [setSession])

  const runDelete = useCallback(
    async (note: Note): Promise<boolean> => {
      // Read the account at confirm time: it may have changed while the Alert was up.
      // deleteNote already holds deletingRef for this note through the confirm.
      const current = authRef.current
      const owner = current?.isAuthenticated === true ? (current.userInfo?.id ?? null) : null
      if (owner === null || deletingRef.current !== note.id) {
        return false
      }
      try {
        if (!(await ensureWrite())) {
          return false
        }
        const token = await tokenFor(owner)
        if (token === null) {
          showError()
          return false
        }
        // The passage scopes the highlights refresh to the note's verses.
        await notesRef.current.delete(token, note.id, note.passage ?? undefined, note.color)
        deleteAuthRetried.current.delete(note.id)
        return true
      } catch (error) {
        const status = getHttpStatus(error)
        if ((status === 401 || status === 403) && !deleteAuthRetried.current.has(note.id)) {
          deleteAuthRetried.current.add(note.id)
          await reauthorize()
        } else {
          showError()
        }
        return false
      } finally {
        deletingRef.current = null
        setDeletingId(null)
      }
    },
    [ensureWrite, reauthorize, showError, tokenFor],
  )

  const deleteFromEdit = useCallback(
    () =>
      new Promise<boolean>((resolve) => {
        const current = sessionRef.current
        if (current === null || current.saving || deletingRef.current !== null) {
          resolve(false)
          return
        }
        const note = current.note
        deletingRef.current = note.id
        setDeletingId(note.id)
        let settled = false
        let chose = false
        const finish = (deleted: boolean) => {
          if (settled) {
            return
          }
          settled = true
          if (!deleted) {
            deletingRef.current = null
            setDeletingId(null)
          }
          if (deleted && isLive(sessionRef, current.id)) {
            setSession(null)
          }
          resolve(deleted)
        }
        Alert.alert(
          t('notesDeleteTitle'),
          noteEditHasUnsavedText(note, current.fields)
            ? t('notesDeleteMessage')
            : t('notesDeletePermanentMessage'),
          [
            {
              text: t('cancel'),
              style: 'cancel',
              onPress: () => {
                chose = true
                finish(false)
              },
            },
            {
              text: t('notesDelete'),
              style: 'destructive',
              onPress: () => {
                chose = true
                // The account or chapter changed while the alert was up.
                if (!isLive(sessionRef, current.id)) {
                  finish(false)
                  return
                }
                void runDelete(note).then(finish)
              },
            },
          ],
          {
            cancelable: true,
            onDismiss: () => {
              if (!chose) {
                finish(false)
              }
            },
          },
        )
      }),
    [runDelete, setSession, t],
  )

  const deleteNote = useCallback(
    (note: Note) =>
      new Promise<boolean>((resolve) => {
        // An open edit owns its note; list delete is hidden meanwhile.
        if (deletingRef.current !== null || sessionRef.current !== null) {
          resolve(false)
          return
        }
        // Hold through the alert so a second swipe cannot stack another confirm.
        deletingRef.current = note.id
        setDeletingId(note.id)
        let settled = false
        let chose = false
        const finish = (deleted: boolean) => {
          if (settled) {
            return
          }
          settled = true
          // Delete keeps the hold until runDelete's finally; cancel/dismiss clear it now.
          if (!deleted) {
            deletingRef.current = null
            setDeletingId(null)
          }
          resolve(deleted)
        }
        // Saved-note delete runs from the list in create mode with an empty composer
        // (`bible-note-composer.tsx`); edit mode blocks delete while a session is open.
        Alert.alert(
          t('notesDeleteTitle'),
          t('notesDeletePermanentMessage'),
          [
            {
              text: t('cancel'),
              style: 'cancel',
              onPress: () => {
                chose = true
                finish(false)
              },
            },
            {
              text: t('notesDelete'),
              style: 'destructive',
              onPress: () => {
                chose = true
                void runDelete(note).then(finish)
              },
            },
          ],
          // Android can fire onDismiss after a button; ignore it once the user chose.
          { cancelable: true, onDismiss: () => {
            if (!chose) {
              finish(false)
            }
          } },
        )
      }),
    [runDelete, t],
  )

  return {
    session: liveSession,
    canSave:
      liveSession !== null &&
      !liveSession.saving &&
      deletingId === null &&
      noteEditCanSave(liveSession.note, liveSession.fields),
    start,
    setText: (text: string): void => {
      update({ text })
    },
    setVisibility: (visibility: NoteVisibility): void => {
      update({ visibility })
    },
    setColor: (color: string | null): void => {
      update({ color })
    },
    save,
    requestDismiss,
    cancel,
    deleteNote,
    deleteFromEdit,
    deletingId,
  }
}
