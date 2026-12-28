import { useReaderLyricsVerse, type ReaderLyricsApi } from './use-reader-lyrics'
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
  const active = chrome !== null && chrome.active
  const verses = useReaderLyricsVerse(lyrics.live, active)
  return readerReadAlongFrom(chrome, verses, lyrics.seekCount)
}
