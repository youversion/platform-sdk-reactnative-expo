export { useYouVersion } from './use-youversion'
export type { HookOverrides } from './hook-overrides'
export type { YouVersionContextValue } from './youversion-context'
export { default as YouVersionProvider } from './youversion-provider'

export { NOTE_SCOPES, useYVAuth, useYVAuthOptional } from './auth'
export type {
  AccessTokenResult,
  AuthContextValue,
  GetAccessTokenOptions,
  SignInOptions,
  AuthConfig,
  AuthPermission,
  AuthScope,
  DataExchangeFailureReason,
  DataExchangeOutcome,
  YVUserInfo,
} from './auth'

export {
  deriveServerColors,
  hasQueuedHighlightWrites,
  HIGHLIGHT_COLORS,
  isHighlightColor,
  mixSrgb,
  expandPassageId,
  parseChapterScopeFromUsfm,
  useHighlightPaint,
  useHighlightPermissionFlow,
  useHighlights,
} from './highlights'
export type {
  Highlight,
  HighlightColor,
  HighlightScope,
  HighlightsFetchError,
  HighlightWriteOutcome,
  HighlightWriteReason,
  PermissionFlowError,
  PermissionFlowErrorReason,
  ServerColors,
  UseHighlightPermissionFlowResult,
  UseHighlightsOptions,
  UseHighlightsResult,
} from './highlights'

export { mmkvStorage } from './storage'

export type {
  BibleContentRequest,
  BibleContentResponse,
  FetchBibleContent,
} from './bible-content/client'

export { biblePassageAnchorFromPassageId } from './passage-anchor'
export type { BiblePassageAnchor } from './passage-anchor'

export { SEARCH_USER_INTENT, useSearch, useUnifiedSearch } from './search'
export type {
  SearchVideoHit,
  SearchVideosParams,
  SearchVideosResponse,
  SearchApiError,
  SearchApiResult,
  SearchImagesParams,
  SearchTopicsParams,
  SearchVersesParams,
  SuggestedQueriesParams,
  TrendingQueriesParams,
  UseSearchResult,
  UseUnifiedSearchOptions,
  UseUnifiedSearchProps,
  UseUnifiedSearchResult,
  YouVersionSearchQueries,
  YouVersionSearchQuery,
  YouVersionSearchTopic,
  YouVersionSearchUserIntent,
  YouVersionTopicSearchResults,
  YouVersionImageSearchResult,
  YouVersionImageSearchResults,
  YouVersionUnifiedSearchField,
  YouVersionUnifiedSearchResults,
  YouVersionVerseSearchResult,
  YouVersionVerseSearchResults,
} from './search'

export { useImages } from './images'
export { useVideos } from './videos'
export { usePlaylists } from './playlists'
export type {
  GetImagesOptions,
  ImagesApiError,
  ImagesApiResult,
  UseImagesResult,
  YouVersionImage,
  YouVersionImagePage,
} from './images'

export { onNotesChanged, useNotes } from './notes'
export type {
  CreateNote,
  GetNotesOptions,
  Note,
  NotePage,
  NotePassage,
  NotesChange,
  NotesChangeListener,
  UpdateNote,
  UseNotesResult,
} from './notes'
export type {
  ContentLibraryVideo,
  GetVideoOptions,
  GetVideosOptions,
  UseVideosResult,
  VideoCollection,
  VideoPlaybackSource,
  VideoThumbnail,
  VideoThumbnailSize,
  VideosApiError,
  VideosApiResult,
} from './videos'

export type {
  GetPlaylistOptions,
  GetPlaylistsOptions,
  PlaylistsApiError,
  PlaylistsApiResult,
  UsePlaylistsResult,
  VideoPlaylist,
  VideoPlaylistDetail,
  VideoPlaylistField,
  YouVersionPlaylistPage,
} from './playlists'

export { useAudioBibles } from './audio-bibles'
export type {
  AudioBible,
  AudioBibleChapter,
  AudioBibleIndex,
  AudioBiblePlaybackSource,
  AudioBibleTiming,
  AudioBiblesApiError,
  AudioBiblesApiResult,
  BibleBook,
  BibleChapter,
  GetAudioBiblesOptions,
  UseAudioBiblesResult,
  YouVersionAudioBiblePage,
} from './audio-bibles'

export { useVerseOfTheDay } from './verse-of-the-day'
export type {
  UseVerseOfTheDayResult,
  VerseOfTheDayApiError,
  VerseOfTheDayApiResult,
  VerseOfTheDayOptions,
  YouVersionVerseOfTheDay,
  YouVersionVerseOfTheDayPage,
} from './verse-of-the-day'
