import { useMemo } from 'react'

import { useYVAuthOptional } from '../auth'
import { useYouVersion } from '../use-youversion'
import { createAudioBiblesApi } from './api'
import type {
  AudioBible,
  AudioBibleChapter,
  AudioBibleIndex,
  AudioBiblesApiResult,
  BibleBook,
  BibleChapter,
  Collection,
  GetAudioBiblesOptions,
} from './types'

export type UseAudioBiblesResult = {
  list: (
    options?: GetAudioBiblesOptions,
  ) => Promise<AudioBiblesApiResult<Collection<AudioBible>>>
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

export function useAudioBibles(): UseAudioBiblesResult {
  const { appKey, apiHost, installationId, hookOverrides } = useYouVersion()
  const auth = useYVAuthOptional()
  const override = hookOverrides?.useAudioBibles
  const bearer = auth?.accessToken ?? undefined

  const api = useMemo(
    () => createAudioBiblesApi({ appKey, apiHost, installationId }),
    [appKey, apiHost, installationId],
  )

  const bound = useMemo((): UseAudioBiblesResult => {
    return {
      list(options) {
        return api.list(options, bearer)
      },
      get(audioBibleId) {
        return api.get(audioBibleId, bearer)
      },
      getIndex(audioBibleId) {
        return api.getIndex(audioBibleId, bearer)
      },
      getBooks(audioBibleId) {
        return api.getBooks(audioBibleId, bearer)
      },
      getBook(audioBibleId, bookId) {
        return api.getBook(audioBibleId, bookId, bearer)
      },
      getChapters(audioBibleId, bookId) {
        return api.getChapters(audioBibleId, bookId, bearer)
      },
      getChapter(audioBibleId, bookId, chapterId) {
        return api.getChapter(audioBibleId, bookId, chapterId, bearer)
      },
    }
  }, [api, bearer])

  return override?.() ?? bound
}