import { useMemo, useRef } from 'react'

import { useYVAuthOptional } from '../auth'
import type { AuthContextValue } from '../auth/auth-context'
import { useYouVersion } from '../use-youversion'
import { createAudioBiblesApi } from './api'
import type {
  AudioBible,
  AudioBibleChapter,
  AudioBibleIndex,
  AudioBiblesApiResult,
  BibleBook,
  BibleChapter,
  GetAudioBiblesOptions,
  YouVersionAudioBiblePage,
} from './types'

export type UseAudioBiblesResult = {
  list: (
    options?: GetAudioBiblesOptions,
  ) => Promise<AudioBiblesApiResult<YouVersionAudioBiblePage>>
  get: (audioBibleId: string) => Promise<AudioBiblesApiResult<AudioBible>>
  getIndex: (audioBibleId: string) => Promise<AudioBiblesApiResult<AudioBibleIndex>>
  getBooks: (audioBibleId: string) => Promise<AudioBiblesApiResult<BibleBook[]>>
  getBook: (audioBibleId: string, bookId: string) => Promise<AudioBiblesApiResult<BibleBook>>
  getChapters: (
    audioBibleId: string,
    bookId: string,
  ) => Promise<AudioBiblesApiResult<BibleChapter[]>>
  getChapter: (
    audioBibleId: string,
    bookId: string,
    chapterId: string,
  ) => Promise<AudioBiblesApiResult<AudioBibleChapter | null>>
}

type TelemetryAuthSnapshot = {
  accessToken: string | null
  getAccessToken: AuthContextValue['getAccessToken'] | null
}

async function resolveTelemetryBearer(auth: TelemetryAuthSnapshot): Promise<string | undefined> {
  const getToken = auth.getAccessToken
  if (getToken) {
    const result = await getToken()
    if (result.status === 'ok') {
      return result.token
    }
    return undefined
  }
  if (auth.accessToken) {
    return auth.accessToken
  }
  return undefined
}

export function useAudioBibles(): UseAudioBiblesResult {
  const { appKey, apiHost, installationId, hookOverrides } = useYouVersion()
  const auth = useYVAuthOptional()
  const override = hookOverrides?.useAudioBibles

  const authRef = useRef<TelemetryAuthSnapshot>({
    accessToken: auth?.accessToken ?? null,
    getAccessToken: auth?.getAccessToken ?? null,
  })
  authRef.current = {
    accessToken: auth?.accessToken ?? null,
    getAccessToken: auth?.getAccessToken ?? null,
  }

  const api = useMemo(
    () => createAudioBiblesApi({ appKey, apiHost, installationId }),
    [appKey, apiHost, installationId],
  )

  const bound = useMemo((): UseAudioBiblesResult => {
    const withBearer = <Value>(
      call: (bearer: string | undefined) => Promise<Value>,
    ): Promise<Value> => resolveTelemetryBearer(authRef.current).then(call)

    return {
      list(options) {
        return withBearer((bearer) => api.list(options, bearer))
      },
      get(audioBibleId) {
        return withBearer((bearer) => api.get(audioBibleId, bearer))
      },
      getIndex(audioBibleId) {
        return withBearer((bearer) => api.getIndex(audioBibleId, bearer))
      },
      getBooks(audioBibleId) {
        return withBearer((bearer) => api.getBooks(audioBibleId, bearer))
      },
      getBook(audioBibleId, bookId) {
        return withBearer((bearer) => api.getBook(audioBibleId, bookId, bearer))
      },
      getChapters(audioBibleId, bookId) {
        return withBearer((bearer) => api.getChapters(audioBibleId, bookId, bearer))
      },
      getChapter(audioBibleId, bookId, chapterId) {
        return withBearer((bearer) => api.getChapter(audioBibleId, bookId, chapterId, bearer))
      },
    }
  }, [api])

  return override?.() ?? bound
}