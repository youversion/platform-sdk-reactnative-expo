import { getHttpStatus } from '@youversion/platform-core'

import { createApiClient } from '../api-client'
import { toMessage } from '../error-message'
import { AudioBiblesClient } from '../interim/platform-core-audio-bibles/audio-bibles-client'
import type {
  AudioBible,
  AudioBibleChapter,
  AudioBibleIndex,
  GetAudioBiblesOptions,
} from '../interim/platform-core-audio-bibles/schemas/audio-bible'
import type { BibleBook } from '../interim/platform-core-audio-bibles/schemas/book'
import type { BibleChapter } from '../interim/platform-core-audio-bibles/schemas/chapter'
import { err, ok } from '../result'
import { isZodError } from '../zod-error'
import type { AudioBiblesApiError, AudioBiblesApiResult, YouVersionAudioBiblePage } from './types'

export type CreateAudioBiblesApiConfig = {
  appKey: string
  installationId: string
  apiHost?: string
  additionalHeaders?: Record<string, string>
  timeout?: number
}

export type AudioBiblesApi = {
  list: (
    options?: GetAudioBiblesOptions,
    accessToken?: string,
  ) => Promise<AudioBiblesApiResult<YouVersionAudioBiblePage>>
  get: (audioBibleId: string, accessToken?: string) => Promise<AudioBiblesApiResult<AudioBible>>
  getIndex: (
    audioBibleId: string,
    accessToken?: string,
  ) => Promise<AudioBiblesApiResult<AudioBibleIndex>>
  getBooks: (
    audioBibleId: string,
    accessToken?: string,
  ) => Promise<AudioBiblesApiResult<BibleBook[]>>
  getBook: (
    audioBibleId: string,
    bookId: string,
    accessToken?: string,
  ) => Promise<AudioBiblesApiResult<BibleBook>>
  getChapters: (
    audioBibleId: string,
    bookId: string,
    accessToken?: string,
  ) => Promise<AudioBiblesApiResult<BibleChapter[]>>
  getChapter: (
    audioBibleId: string,
    bookId: string,
    chapterId: string,
    accessToken?: string,
  ) => Promise<AudioBiblesApiResult<AudioBibleChapter | null>>
}

export function createAudioBiblesApi(config: CreateAudioBiblesApiConfig): AudioBiblesApi {
  const client = new AudioBiblesClient(createApiClient(config))

  return {
    list(options, accessToken) {
      return catchAsResult(() => client.getAudioBibles(options, accessToken))
    },
    get(audioBibleId, accessToken) {
      return catchAsResult(() => client.getAudioBible(audioBibleId, accessToken))
    },
    getIndex(audioBibleId, accessToken) {
      return catchAsResult(() => client.getIndex(audioBibleId, accessToken))
    },
    getBooks(audioBibleId, accessToken) {
      return catchAsResult(() => client.getBooks(audioBibleId, accessToken))
    },
    getBook(audioBibleId, bookId, accessToken) {
      return catchAsResult(() => client.getBook(audioBibleId, bookId, accessToken))
    },
    getChapters(audioBibleId, bookId, accessToken) {
      return catchAsResult(() => client.getChapters(audioBibleId, bookId, accessToken))
    },
    getChapter(audioBibleId, bookId, chapterId, accessToken) {
      return catchAsResult(() => client.getChapter(audioBibleId, bookId, chapterId, accessToken))
    },
  }
}

async function catchAsResult<Value>(
  run: () => Promise<Value>,
): Promise<AudioBiblesApiResult<Value>> {
  try {
    return ok(await run())
  } catch (caught) {
    return err(
      toAudioBiblesApiError(caught instanceof Error ? caught : new Error(String(caught))),
    )
  }
}

function toAudioBiblesApiError(caught: Error): AudioBiblesApiError {
  const status = getHttpStatus(caught)
  const message = toMessage(caught)

  if (status === 401 || status === 403) {
    return { kind: 'auth', status, message }
  }

  if (status === 404) {
    return { kind: 'not-found', status, message }
  }

  if (isClientError(status)) {
    return { kind: 'invalid-parameter', status, message }
  }

  if (status === undefined && isZodError(caught)) {
    return { kind: 'invalid-parameter', message }
  }

  if (status === undefined) {
    return { kind: 'transient', message }
  }

  return { kind: 'transient', status, message }
}

function isClientError(status: number | undefined): status is number {
  if (status === undefined) return false
  if (status === 401 || status === 403 || status === 404) return false
  if (status === 408 || status === 429) return false
  return status >= 400 && status < 500
}