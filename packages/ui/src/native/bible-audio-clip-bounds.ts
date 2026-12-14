import { requireOptionalNativeModule } from 'expo-modules-core'
import type { AudioPlayer } from 'expo-audio'

export type NativeClipBounds = {
  setClipEnd: (player: AudioPlayer, endSeconds: number) => void
  clearClipEnd: (player: AudioPlayer) => void
}

export function loadNativeClipBounds(): NativeClipBounds | null {
  return requireOptionalNativeModule<NativeClipBounds>('BibleAudioClipBounds')
}
