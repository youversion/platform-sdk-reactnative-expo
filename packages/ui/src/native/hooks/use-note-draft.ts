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
  type NoteAccount,
  type NoteAuthGate,
  type NoteDraft,
  type NoteFlow,
  type NoteFlowEvent,
  type NoteVisibility,
} from '../../lib/note-draft'
import type { BibleReaderVerseRange } from '../../types/verse-hook-types'

type StartInput = {
  ranges: readonly BibleReaderVerseRange[]
  title: string
  verses: readonly number[]
  /** A note marker opened it: read access is enough to open, and Save asks for write. */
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
  const [restore, setRestore] = useState<{
    seq: number
    verses: readonly number[]
    versionId: number
    book: string
    chapter: string
  } | null>(null)
  const restoreSeq = useRef(0)
  const renderWaiters = useRef<Array<() => void>>([])
  const [, bumpRender] = useState(0)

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
    // A draft opened from a note marker had no selection, so there is nothing to put back.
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

  useEffect(() => {
    const waiters = renderWaiters.current
    renderWaiters.current = []
    for (const resolve of waiters) {
      resolve()
    }
  })

  const nextRender = useCallback(
    () =>
      new Promise<void>((resolve) => {
        renderWaiters.current.push(resolve)
        bumpRender((count) => count + 1)
      }),
    [],
  )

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

  useEffect(() => {
    if (flow.status !== 'needs-auth' || flow.attemptId !== '' || gate !== 'ready' || hasWriteNotes) {
      return
    }
    void runSignIn()
  }, [flow, gate, hasWriteNotes, runSignIn])

  const saveError = flow.status === 'composing' && flow.saveError
  const confirmDiscard = flow.status === 'composing' && flow.confirmDiscard

  useEffect(() => {
    if (!saveError) {
      return
    }
    Alert.alert(t('error'), t('generic.requestErrorBody'), [
      { text: t('ok'), onPress: () => send({ type: 'dismiss-error' }) },
    ])
  }, [saveError, send, t])

  useEffect(() => {
    if (!confirmDiscard) {
      return
    }
    Alert.alert(t('notesDiscardTitle'), t('notesDiscardMessage'), [
      { text: t('cancel'), onPress: () => send({ type: 'keep-editing' }) },
      { text: t('notesDiscard'), style: 'destructive', onPress: () => send({ type: 'confirm-discard' }) },
    ])
  }, [confirmDiscard, send, t])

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
        send({ type: 'save-failed', requestId: draft.requestId })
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
      // `useNotes` raises the notes-changed signal, which re-fetches highlights and indicators.
      await notes.create(token.token, body)
      send({ type: 'save-succeeded', requestId: draft.requestId })
    } catch (error) {
      const status = getHttpStatus(error)
      if (status === 401 || status === 403) {
        const active = flowRef.current
        if (
          active.status === 'composing' &&
          active.saving &&
          active.draft.requestId === draft.requestId
        ) {
          authRef.current?.invalidateGrantedScopes()
        }
        send({ type: 'save-auth-failed', requestId: draft.requestId })
        return
      }
      send({ type: 'save-failed', requestId: draft.requestId })
    }
  }, [notes, send])

  const draft: NoteDraft | null = flow.status === 'idle' ? null : flow.draft
  const signInPromptOpen =
    flow.status === 'needs-auth' && flow.attemptId === '' && gate === 'signed-out'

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
    save,
    requestDismiss: (): boolean => {
      const result = send({ type: 'request-dismiss' })
      return result.flow.status === 'composing'
    },
  }
}
