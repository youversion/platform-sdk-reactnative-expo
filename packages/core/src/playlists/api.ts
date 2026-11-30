import {
  VideosClient,
  getHttpStatus,
  type GetPlaylistOptions,
  type GetPlaylistsOptions,
} from '@youversion/platform-core'

import { createApiClient } from '../api-client'
import { toMessage } from '../error-message'
import { err, ok } from '../result'
import { isZodError } from '../zod-error'
import type {
  PlaylistsApiError,
  PlaylistsApiResult,
  VideoPlaylistDetail,
  YouVersionPlaylistPage,
} from './types'

export type CreatePlaylistsApiConfig = {
  appKey: string
  installationId: string
  apiHost?: string
  additionalHeaders?: Record<string, string>
  timeout?: number
}

export type PlaylistsApi = {
  list: (
    organizationId: string,
    options?: GetPlaylistsOptions,
  ) => Promise<PlaylistsApiResult<YouVersionPlaylistPage>>
  get: (
    organizationId: string,
    playlistId: number,
    options?: GetPlaylistOptions,
  ) => Promise<PlaylistsApiResult<VideoPlaylistDetail>>
}

export function createPlaylistsApi(config: CreatePlaylistsApiConfig): PlaylistsApi {
  const client = new VideosClient(createApiClient(config))

  return {
    list(organizationId, options) {
      // Core throws a plain Error for this case, so reject it here instead of matching its message.
      if (options?.pageSize === '*' && (!options.fields?.length || options.fields.length > 3)) {
        return Promise.resolve(
          err({
            kind: 'invalid-parameter',
            message: 'pageSize="*" requires 1-3 fields to be specified',
          }),
        )
      }
      return catchAsResult(() => client.getPlaylists(organizationId, options))
    },
    get(organizationId, playlistId, options) {
      return catchAsResult(() => client.getPlaylist(organizationId, playlistId, options))
    },
  }
}

async function catchAsResult<Value>(run: () => Promise<Value>): Promise<PlaylistsApiResult<Value>> {
  try {
    return ok(await run())
  } catch (caught) {
    return err(toPlaylistsApiError(caught instanceof Error ? caught : new Error(String(caught))))
  }
}

function toPlaylistsApiError(caught: Error): PlaylistsApiError {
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
