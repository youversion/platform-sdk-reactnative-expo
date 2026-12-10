import { BibleAudioPlayback } from './bible-audio-playback'
import { createExpoAudioTransport } from './bible-audio-transport'

let shared: BibleAudioPlayback | null = null

export function getSharedBibleAudioPlayback(): BibleAudioPlayback {
  if (shared === null) {
    shared = new BibleAudioPlayback(createExpoAudioTransport())
  }
  return shared
}

export function setSharedBibleAudioPlayback(playback: BibleAudioPlayback): void {
  shared = playback
}
