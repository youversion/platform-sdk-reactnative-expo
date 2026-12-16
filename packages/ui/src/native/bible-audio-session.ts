import { AppState, type AppStateStatus } from 'react-native'

import { BibleAudioPlayback } from './bible-audio-playback'
import type * as BibleAudioTransportModule from './bible-audio-transport'

let shared: BibleAudioPlayback | null = null
let appStateSubscription: { remove: () => void } | null = null

function createSharedPlayback(): BibleAudioPlayback {
  // SAFETY: local SDK module; require loads expo-audio only on first playback init.
  const { createExpoAudioTransport } =
    require('./bible-audio-transport') as typeof BibleAudioTransportModule
  return new BibleAudioPlayback(createExpoAudioTransport())
}

function ensureAppStateListener(): void {
  if (appStateSubscription !== null) {
    return
  }
  appStateSubscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
    // `inactive` is Control Center and the notification shade on iOS. Swift stops only in the background.
    if (nextState === 'background') {
      shared?.stopAll()
    }
  })
}

export function getSharedBibleAudioPlayback(): BibleAudioPlayback {
  if (shared === null) {
    shared = createSharedPlayback()
  }
  ensureAppStateListener()
  return shared
}

export function setSharedBibleAudioPlayback(playback: BibleAudioPlayback): void {
  shared = playback
  ensureAppStateListener()
}

export function stopOwnerIfInitialized(ownerId: string): void {
  shared?.stopOwner(ownerId)
}

export function stopScopeIfInitialized(scopeId: string): void {
  shared?.stopScope(scopeId)
}

/** Resets module singletons. For unit tests only. */
export function resetBibleAudioSessionForTests(): void {
  appStateSubscription?.remove()
  appStateSubscription = null
  shared = null
}
