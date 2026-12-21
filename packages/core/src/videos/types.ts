import type {
  ContentLibraryVideo,
  GetVideoOptions,
  GetVideosOptions,
  VideoCollection,
  VideoPlaybackSource,
  VideoThumbnail,
  VideoThumbnailSize,
} from '@youversion/platform-core'

import type { Result } from '../result'

export type {
  ContentLibraryVideo,
  GetVideoOptions,
  GetVideosOptions,
  VideoCollection,
  VideoPlaybackSource,
  VideoThumbnail,
  VideoThumbnailSize,
}

export type VideosApiError =
  | { kind: 'auth'; status: 401 | 403; message: string }
  | { kind: 'not-found'; status: 404; message: string }
  | { kind: 'transient'; status?: number; message: string }
  | { kind: 'invalid-parameter'; status?: number; message: string }

export type VideosApiResult<Value> = Result<Value, VideosApiError>
