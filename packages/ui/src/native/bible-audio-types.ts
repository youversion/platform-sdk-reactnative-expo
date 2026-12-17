import type { AudioBible } from '@youversion/platform-react-native-expo-core'

export type AudioBiblePassage = {
  reference: string
  versionId: number
  bookId: string
  chapter: number
  verseStart: number
  verseEnd: number
}

export type AudioBibleSelection = (
  passage: AudioBiblePassage,
  recordings: readonly AudioBible[],
) => readonly AudioBible[]

export type BibleAudioClip = {
  url: string
  startSeconds: number
  endSeconds: number
}

export function clipsEqual(left: BibleAudioClip, right: BibleAudioClip): boolean {
  return (
    left.url === right.url &&
    left.startSeconds === right.startSeconds &&
    left.endSeconds === right.endSeconds
  )
}

export type BibleCardAudioPlaybackOptions = {
  buttonBackgroundColor?: string
  buttonForegroundColor?: string
  progressColor?: string
  progressTrackColor?: string
  /** Fired when clip playback starts or resumes after pause. */
  onPlaybackStart?: () => void
  /** Fired when playback pauses or ends (button, player, takeover, unmount, clip end). */
  onPlaybackStop?: () => void
  /** Fired when clip load or native playback fails. */
  onPlaybackError?: () => void
}

export type PlaybackSnapshot =
  | { status: 'idle' }
  | { status: 'playing'; ownerId: string; scopeId: string; progress: number }
  | { status: 'paused'; ownerId: string; scopeId: string; progress: number }

export type AudioTransportListener = {
  onProgress: (positionSeconds: number) => void
  onPaused: () => void
  onEnded: () => void
  onFailed: () => void
}

export type AudioTransport = {
  load: (url: string, startSeconds: number, endSeconds: number) => Promise<void>
  play: () => Promise<void>
  pause: () => Promise<void>
  unload: () => Promise<void>
  seek: (seconds: number) => Promise<void>
  setRate: (rate: number) => void
  subscribe: (listener: AudioTransportListener) => () => void
}

const DEFAULT_AUDIO_OPTIONS: BibleCardAudioPlaybackOptions = {}

export function audioPlaybackOptions(
  audioPlayback: boolean | BibleCardAudioPlaybackOptions | undefined,
): BibleCardAudioPlaybackOptions | null {
  if (audioPlayback === true) {
    return DEFAULT_AUDIO_OPTIONS
  }
  if (audioPlayback === false || audioPlayback === undefined) {
    return null
  }
  return audioPlayback
}
