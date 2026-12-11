import type { Collection } from '@youversion/platform-core'

import type {
  AudioBible,
  AudioBibleChapter,
  AudioBibleIndex,
  AudioBiblePlaybackSource,
  AudioBibleTiming,
  GetAudioBiblesOptions,
} from '../interim/platform-core-audio-bibles/schemas/audio-bible'
import type { BibleBook } from '../interim/platform-core-audio-bibles/schemas/book'
import type { BibleChapter } from '../interim/platform-core-audio-bibles/schemas/chapter'
import type { Result } from '../result'

export type {
  AudioBible,
  AudioBibleChapter,
  AudioBibleIndex,
  AudioBiblePlaybackSource,
  AudioBibleTiming,
  BibleBook,
  BibleChapter,
  GetAudioBiblesOptions,
}

export type YouVersionAudioBiblePage = Collection<AudioBible>

export type AudioBiblesApiError =
  | { kind: 'auth'; status: 401 | 403; message: string }
  | { kind: 'not-found'; status: 404; message: string }
  | { kind: 'transient'; status?: number; message: string }
  | { kind: 'invalid-parameter'; status?: number; message: string }

export type AudioBiblesApiResult<Value> = Result<Value, AudioBiblesApiError>