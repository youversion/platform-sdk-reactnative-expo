import type {
  Collection,
  GetPlaylistOptions,
  GetPlaylistsOptions,
  VideoPlaylist,
  VideoPlaylistField,
} from '@youversion/platform-core'

import type { Result } from '../result'

export type {
  GetPlaylistOptions,
  GetPlaylistsOptions,
  VideoPlaylist,
  VideoPlaylistField,
}

/** Full playlist. Every field is present. Matches `VideosClient.getPlaylist`. */
export type VideoPlaylistDetail = Readonly<Required<VideoPlaylist>>

export type YouVersionPlaylistPage = Collection<VideoPlaylist>

export type PlaylistsApiError =
  | { kind: 'auth'; status: 401 | 403; message: string }
  | { kind: 'not-found'; status: 404; message: string }
  | { kind: 'transient'; status?: number; message: string }
  | { kind: 'invalid-parameter'; status?: number; message: string }

export type PlaylistsApiResult<Value> = Result<Value, PlaylistsApiError>
