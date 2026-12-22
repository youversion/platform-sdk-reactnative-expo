import { mmkvStorage, type AudioBible } from '@youversion/platform-react-native-expo-core'

import { READER_AUDIO_BIBLE_STABLE_ID_PERSIST_KEY } from '../lib/constants'

/** Saved narrator key, or null when the listener has not picked one. */
export function readPreferredAudioBibleStableId(): string | null {
  const stored = mmkvStorage.getString(READER_AUDIO_BIBLE_STABLE_ID_PERSIST_KEY)
  if (stored === undefined || stored === '') {
    return null
  }
  return stored
}

/** Writes only a durable `stable_id`. Route ids are never stored. */
export function writePreferredAudioBibleStableId(stableId: string): void {
  if (stableId === '') {
    return
  }
  mmkvStorage.set(READER_AUDIO_BIBLE_STABLE_ID_PERSIST_KEY, stableId)
}

/** Current catalog route `id` for a saved `stable_id`, if that recording is listed. */
export function recordingIdForStableId(
  catalog: readonly AudioBible[],
  stableId: string | null,
): string | null {
  if (stableId === null || stableId === '') {
    return null
  }
  const match = catalog.find((recording) => recording.stable_id === stableId)
  return match?.id ?? null
}

/** Looks up the chosen recording's `stable_id` in the catalog that listed it. */
export function stableIdForRecordingId(
  catalog: readonly AudioBible[],
  recordingId: string,
): string | null {
  const match = catalog.find((recording) => recording.id === recordingId)
  if (match === undefined || match.stable_id === '') {
    return null
  }
  return match.stable_id
}
