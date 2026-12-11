import { BibleAudioPlayback } from './bible-audio-playback'
import type * as BibleAudioTransportModule from './bible-audio-transport'

let shared: BibleAudioPlayback | null = null

function createSharedPlayback(): BibleAudioPlayback {
  // SAFETY: local SDK module; require loads expo-audio only on first playback init.
  const { createExpoAudioTransport } =
    require('./bible-audio-transport') as typeof BibleAudioTransportModule
  return new BibleAudioPlayback(createExpoAudioTransport())
}

export function getSharedBibleAudioPlayback(): BibleAudioPlayback {
  if (shared === null) {
    shared = createSharedPlayback()
  }
  return shared
}

export function setSharedBibleAudioPlayback(playback: BibleAudioPlayback): void {
  shared = playback
}

export function stopOwnerIfInitialized(ownerId: string): void {
  shared?.stopOwner(ownerId)
}

export function stopScopeIfInitialized(scopeId: string): void {
  shared?.stopScope(scopeId)
}
