import { getHttpStatus } from '@youversion/platform-core'
import {
  NOTE_SCOPES,
  useNotes,
  useYouVersion,
  useYVAuthOptional,
  type CreateNote,
  type HighlightScope,
} from '@youversion/platform-react-native-expo-core'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert } from 'react-native'

import { useSdkTranslation } from '../../i18n/use-sdk-translation'
import {
  newNoteRequestId,
  noteFlowReducer,
  notePassageId,
  type KeptNoteText,
  type NoteAccount,
  type NoteAuthGate,
  type NoteDraft,
  type NoteFlow,
  type NoteFlowEvent,
  type NoteVisibility,
} from '../../lib/note-draft'
import type { BibleReaderVerseRange } from '../../types/verse-hook-types'
import { useNextRender } from './use-next-render'

type StartInput = {
  ranges: readonly BibleReaderVerseRange[]
  title: string
  verses: readonly number[]
  writeOnSave?: boolean
}

function accountFrom(
  userId: string | undefined,
  signedIn: boolean,
  appKey: string,
  apiHost: string,
): NoteAccount | null {
  if (!signedIn || userId === undefined || userId.length === 0) {
    return null
  }
  return { userId, appKey, apiHost }
}

type NoteDraftController = {
  draft: NoteDraft | null
  composing: boolean
  saving: boolean
  signInPromptOpen: boolean
  restore: {
    seq: number
    verses: readonly number[]
    versionId: number
    book: string
    chapter: string
  } | null
  start: (input: StartInput) => boolean
  confirmSignIn: () => Promise<void>
  cancelSignIn: () => void
  setText: (text: string) => void
  setVisibility: (visibility: NoteVisibility) => void
  setColor: (color: string | null) => void
  /** Turns the open draft into a new note holding a deleted note's unsaved text. */
  keepDeletedNote: (kept: KeptNoteText) => void
  save: () => Promise<void>
  requestDismiss: () => boolean
}

export function useNoteDraft(options: {
  gate: NoteAuthGate
  scope: HighlightScope
}): NoteDraftController {
  const { gate, scope } = options
  const auth = useYVAuthOptional()
  const { appKey, apiHost } = useYouVersion()
  const notes = useNotes()
  const { t } = useSdkTranslation()
  const [flow, setFlow] = useState<NoteFlow>({ status: 'idle' })
  const flowRef = useRef(flow)
  const authRef = useRef(auth)
  authRef.current = auth
  const mountedRef = useRef(true)
  const [restore, setRestore] = useState<{
    seq: number
    verses: readonly number[]
    versionId: number
    book: string
    chapter: string
  } | null>(null)
  const restoreSeq = useRef(0)
  const nextRender = useNextRender()

  const userId = auth?.userInfo?.id
  const signedIn = auth?.isAuthenticated ?? false
  const account = useMemo(
    () => accountFrom(userId, signedIn, appKey, apiHost),
    [userId, signedIn, appKey, apiHost],
  )
  const hasWriteNotes = auth?.grantedScopes?.includes('write_notes') ?? false

  const send = useCallback((event: NoteFlowEvent) => {
    const previous = flowRef.current
    const result = noteFlowReducer(previous, event, newNoteRequestId)
    flowRef.current = result.flow
    setFlow(result.flow)
    // A marker draft had no selection to put back.
    if (
      result.restoreVerses !== null &&
      result.restoreVerses.length > 0 &&
      previous.status !== 'idle'
    ) {
      const range = previous.draft.ranges[0]
      restoreSeq.current += 1
      setRestore({
        seq: restoreSeq.current,
        verses: result.restoreVerses,
        versionId: range?.versionId ?? 0,
        book: range?.book ?? '',
        chapter: range?.chapter ?? '',
      })
    }
    return result
  }, [])

  const runSignIn = useCallback(async () => {
    const attemptId = newNoteRequestId()
    const begun = send({ type: 'begin-sign-in', attemptId })
    if (begun.flow.status !== 'needs-auth' || begun.flow.attemptId !== attemptId) {
      return
    }
    const current = authRef.current
    if (current === null) {
      send({ type: 'sign-in-cancelled', attemptId })
      return
    }
    try {
      await current.signIn({ scopes: NOTE_SCOPES })
    } catch {
      Alert.alert(t('error'), t('generic.requestErrorBody'), [{ text: t('ok') }])
      send({
        type: 'sign-in-finished',
        attemptId,
        grantedWriteNotes: false,
        account: null,
      })
      return
    }
    await nextRender()
    const after = authRef.current
    send({
      type: 'sign-in-finished',
      attemptId,
      grantedWriteNotes: after?.grantedScopes?.includes('write_notes') ?? false,
      account: accountFrom(after?.userInfo?.id, after?.isAuthenticated ?? false, appKey, apiHost),
    })
  }, [apiHost, appKey, nextRender, send, t])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    send({ type: 'auth-settled', gate, hasWriteNotes, account })
  }, [account, gate, hasWriteNotes, send])

  useEffect(() => {
    send({ type: 'account-changed', account })
  }, [account, send])

  useEffect(() => {
    const current = flowRef.current
    if (current.status === 'idle') {
      return
    }
    const range = current.draft.ranges[0]
    if (range === undefined) {
      return
    }
    if (
      range.versionId !== scope.versionId ||
      range.book !== scope.book ||
      range.chapter !== scope.chapter
    ) {
      send({ type: 'left-passage' })
    }
  }, [scope, send])

  const showSaveError = useCallback(() => {
    let chose = false
    Alert.alert(
      t('error'),
      t('generic.requestErrorBody'),
      [
        {
          text: t('ok'),
          onPress: () => {
            chose = true
            send({ type: 'dismiss-error' })
          },
        },
      ],
      // Android can fire onDismiss after a button; ignore it once the user chose.
      {
        cancelable: true,
        onDismiss: () => {
          if (!chose) {
            send({ type: 'dismiss-error' })
          }
        },
      },
    )
  }, [send, t])

  const showDiscardConfirm = useCallback(() => {
    let chose = false
    Alert.alert(
      t('notesDiscardTitle'),
      t('notesDiscardMessage'),
      [
        {
          text: t('cancel'),
          onPress: () => {
            chose = true
            send({ type: 'keep-editing' })
          },
        },
        {
          text: t('notesDiscard'),
          style: 'destructive',
          onPress: () => {
            chose = true
            send({ type: 'confirm-discard' })
          },
        },
      ],
      // Android can fire onDismiss after a button; ignore it once the user chose.
      {
        cancelable: true,
        onDismiss: () => {
          if (!chose) {
            send({ type: 'keep-editing' })
          }
        },
      },
    )
  }, [send, t])

  const start = useCallback(
    (input: StartInput) => {
      if (flowRef.current.status !== 'idle') {
        return false
      }
      const passageId = notePassageId(input.ranges)
      const first = input.ranges[0]
      if (passageId === null || first === undefined) {
        return false
      }
      const result = send({
        type: 'start',
        gate,
        hasWriteNotes,
        account,
        draft: {
          ranges: input.ranges,
          title: input.title,
          versionId: first.versionId,
          passageId,
          verses: input.verses,
          text: '',
          visibility: 'private',
          color: null,
          requestId: newNoteRequestId(),
          account: null,
          writeOnSave: input.writeOnSave === true,
          authRetried: false,
        },
      })
      return result.flow.status !== 'idle'
    },
    [account, gate, hasWriteNotes, send],
  )

  const save = useCallback(async () => {
    const current = flowRef.current
    if (current.status !== 'composing' || current.saving) {
      return
    }
    if (authRef.current?.grantedScopes?.includes('write_notes') !== true) {
      send({ type: 'save-needs-write' })
      return
    }
    const { draft } = current
    send({ type: 'save-started' })
    const alertIfSaveFailed = (type: 'save-failed' | 'save-auth-failed'): void => {
      const result = send({ type, requestId: draft.requestId })
      // Only this save may alert. A late failure from a dropped draft must not
      // reuse another draft's saveError flag.
      if (
        mountedRef.current &&
        result.flow.status === 'composing' &&
        result.flow.saveError &&
        !result.flow.saving &&
        result.flow.draft.requestId === draft.requestId
      ) {
        showSaveError()
      }
    }
    try {
      const token = await authRef.current?.getAccessToken()
      // The session may have changed during the lookup. Only this save's draft may act on it.
      const active = flowRef.current
      if (
        active.status !== 'composing' ||
        !active.saving ||
        active.draft.requestId !== draft.requestId
      ) {
        return
      }
      if (token === undefined || token.status !== 'ok') {
        alertIfSaveFailed('save-failed')
        return
      }
      if (draft.account !== null && token.userId !== draft.account.userId) {
        send({ type: 'account-changed', account: null })
        return
      }
      const body: CreateNote = {
        request_id: draft.requestId,
        content: draft.text,
        status: draft.visibility,
        passage: { version_id: draft.versionId, passage_id: draft.passageId },
      }
      if (draft.color !== null) {
        body.color = draft.color
      }
      // Raises notes-changed, which refreshes highlights and indicators.
      await notes.create(token.token, body)
      send({ type: 'save-succeeded', requestId: draft.requestId })
    } catch (error) {
      const status = getHttpStatus(error)
      if (status === 401 || status === 403) {
        const active = flowRef.current
        // A second refusal is terminal (ADR 0016), so it keeps the grant and asks nothing.
        if (
          active.status === 'composing' &&
          active.saving &&
          active.draft.requestId === draft.requestId &&
          !active.draft.authRetried
        ) {
          authRef.current?.invalidateGrantedScopes()
        }
        alertIfSaveFailed('save-auth-failed')
        return
      }
      alertIfSaveFailed('save-failed')
    }
  }, [notes, send, showSaveError])

  const draft: NoteDraft | null = flow.status === 'idle' ? null : flow.draft
  const signInPromptOpen =
    flow.status === 'needs-auth' &&
    flow.attemptId === '' &&
    (gate === 'signed-out' || (gate === 'ready' && !hasWriteNotes))

  return {
    draft,
    composing: flow.status === 'composing',
    saving: flow.status === 'composing' && flow.saving,
    signInPromptOpen,
    restore,
    start,
    confirmSignIn: runSignIn,
    cancelSignIn: (): void => {
      const current = flowRef.current
      const attemptId = current.status === 'needs-auth' ? current.attemptId : ''
      send({ type: 'sign-in-cancelled', attemptId })
    },
    setText: (text: string): void => {
      send({ type: 'set-text', text })
    },
    setVisibility: (visibility: NoteVisibility): void => {
      send({ type: 'set-visibility', visibility })
    },
    setColor: (color: string | null): void => {
      send({ type: 'set-color', color })
    },
    keepDeletedNote: (kept: KeptNoteText): void => {
      send({ type: 'keep-deleted-note', kept })
    },
    save,
    requestDismiss: (): boolean => {
      const previous = flowRef.current
      const wasConfirming = previous.status === 'composing' && previous.confirmDiscard
      const result = send({ type: 'request-dismiss' })
      if (
        result.flow.status === 'composing' &&
        result.flow.confirmDiscard &&
        !wasConfirming
      ) {
        showDiscardConfirm()
      }
      return result.flow.status === 'composing'
    },
  }
}
