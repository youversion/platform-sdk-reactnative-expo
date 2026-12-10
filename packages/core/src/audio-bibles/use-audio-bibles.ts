import { useCallback, useMemo } from 'react'

import { useYVAuthOptional, type GetAccessTokenOptions } from '../auth'
import { useYouVersion } from '../use-youversion'
import { createAudioBiblesApi, type AudioBiblesApi } from './api'

export type UseAudioBiblesResult = AudioBiblesApi

export function useAudioBibles(): UseAudioBiblesResult {
  const { appKey, apiHost, installationId, hookOverrides } = useYouVersion()
  const auth = useYVAuthOptional()
  const override = hookOverrides?.useAudioBibles

  const api = useMemo(
    () => createAudioBiblesApi({ appKey, apiHost, installationId }),
    [appKey, apiHost, installationId],
  )

  const telemetryToken = useCallback(
    async (options?: GetAccessTokenOptions) => {
      const getAccessToken = auth?.getAccessToken
      if (!getAccessToken) {
        return undefined
      }
      const result = await getAccessToken(options)
      if (result.status === 'ok') {
        return result.token
      }
      return undefined
    },
    [auth?.getAccessToken],
  )

  const bound = useMemo((): AudioBiblesApi => {
    return {
      list(options) {
        return telemetryToken().then((token) => api.list(options, token))
      },
      get(audioBibleId) {
        return telemetryToken().then((token) => api.get(audioBibleId, token))
      },
      getIndex(audioBibleId) {
        return telemetryToken().then((token) => api.getIndex(audioBibleId, token))
      },
      getBooks(audioBibleId) {
        return telemetryToken().then((token) => api.getBooks(audioBibleId, token))
      },
      getBook(audioBibleId, bookId) {
        return telemetryToken().then((token) => api.getBook(audioBibleId, bookId, token))
      },
      getChapters(audioBibleId, bookId) {
        return telemetryToken().then((token) => api.getChapters(audioBibleId, bookId, token))
      },
      getChapter(audioBibleId, bookId, chapterId) {
        return telemetryToken().then((token) => api.getChapter(audioBibleId, bookId, chapterId, token))
      },
    }
  }, [api, telemetryToken])

  return override?.() ?? bound
}