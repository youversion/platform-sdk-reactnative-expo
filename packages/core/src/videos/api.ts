import {
  VideosClient,
  getHttpStatus,
  type ContentLibraryVideo,
  type GetVideoOptions,
  type GetVideosOptions,
  type VideoCollection,
} from '@youversion/platform-core'

import { createApiClient } from '../api-client'
import { toMessage } from '../error-message'
import { err, ok } from '../result'
import { isZodError } from '../zod-error'
import type { VideosApiError, VideosApiResult } from './types'

export type CreateVideosApiConfig = {
  appKey: string
  installationId: string
  apiHost?: string
  additionalHeaders?: Record<string, string>
  timeout?: number
}

export type VideosApi = {
  /** One page. Reuse the filters and language with each next_page_token until null. */
  list: (options?: GetVideosOptions) => Promise<VideosApiResult<VideoCollection>>
  get: (videoId: string, options?: GetVideoOptions) => Promise<VideosApiResult<ContentLibraryVideo>>
}

export function createVideosApi(config: CreateVideosApiConfig): VideosApi {
  const client = new VideosClient(createApiClient(config))

  return {
    list(options) {
      return catchAsResult(() => client.getVideos(options))
    },
    get(videoId, options) {
      return catchAsResult(() => client.getVideo(videoId, options))
    },
  }
}

async function catchAsResult<Value>(run: () => Promise<Value>): Promise<VideosApiResult<Value>> {
  try {
    return ok(await run())
  } catch (caught) {
    return err(toVideosApiError(caught instanceof Error ? caught : new Error(String(caught))))
  }
}

function toVideosApiError(caught: Error): VideosApiError {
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
