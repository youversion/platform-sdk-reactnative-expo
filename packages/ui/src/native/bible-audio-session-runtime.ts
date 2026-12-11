import type * as BibleAudioSessionModule from './bible-audio-session'

export function loadBibleAudioSession(): typeof BibleAudioSessionModule {
  // SAFETY: local SDK module; defers loading expo-audio until playback starts.
  return require('./bible-audio-session') as typeof BibleAudioSessionModule
}