import type { ContentLibraryVideo } from '@youversion/platform-react-native-expo-core'

import type { ListedCollection } from './playlist-videos'

// Keyed by content language too, so a language change never reuses old-language records.
const collections = new Map<string, ListedCollection>()
const videos = new Map<string, ContentLibraryVideo>()

function key(id: string, language: string): string {
  return `${language}\u0000${id}`
}

export function rememberCollection(collection: ListedCollection, language: string): void {
  collections.set(key(collection.id, language), collection)
}

export function openedCollection(id: string, language: string): ListedCollection | undefined {
  return collections.get(key(id, language))
}

export function rememberPlaylistVideo(
  requestedId: string,
  language: string,
  video: ContentLibraryVideo,
): void {
  videos.set(key(requestedId, language), video)
}

export function openedPlaylistVideo(
  requestedId: string,
  language: string,
): ContentLibraryVideo | undefined {
  return videos.get(key(requestedId, language))
}
