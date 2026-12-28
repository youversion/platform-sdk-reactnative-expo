import { useReaderLyricsLive, type ReaderLyricsApi } from './use-reader-lyrics'
import {
  readerReadAlongFrom,
  type ReaderAudioDrawerChrome,
  type ReaderReadAlong,
} from './read-along'

/**
 * Read Along follows playback only in drawer mode, where the chapter stays
 * on screen. Lyrics covers the Reader, so the bar stays off there.
 */
export function useReaderReadAlong(
  lyrics: ReaderLyricsApi,
  chrome: ReaderAudioDrawerChrome | null,
): ReaderReadAlong | null {
  const live = useReaderLyricsLive(lyrics.live)
  return readerReadAlongFrom(chrome, live.verse?.verses ?? null, lyrics.seekCount)
}
