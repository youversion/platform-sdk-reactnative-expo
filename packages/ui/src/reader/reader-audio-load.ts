import type { AudioBible } from '@youversion/platform-react-native-expo-core'

import { loadCachedAudioChapter, type AudioCatalogSource } from '../audio/bible-audio-catalog-cache'
import { timedChapterPlayback, type TimedVerse } from '../audio/bible-audio-clip'
import {
  loadVersionCatalog,
  mediaFromAudioChapter,
  type AudioBiblesClipApi,
} from '../audio/bible-audio-source'
import type { AudioBiblePassage, AudioBibleSelection, BibleAudioClip } from '../audio/bible-audio-types'
import { preferredRouteId } from './reader-audio-preference'

export type ReaderRecording = {
  id: string
  title: string
  copyright: string | null
  dramatized: boolean
  clip: BibleAudioClip
  verses: TimedVerse[]
}

export type ReaderAudioLoad = {
  /** Shares the catalog and chapter caches with BibleCard under the same provider. */
  source: AudioCatalogSource
  versionId: number
  bookId: string
  chapter: number
  verseNumbers: readonly number[]
  selection?: AudioBibleSelection
  preferredId?: string | null
  /** Durable key of an explicit narrator choice. Resolved to the catalog's current route `id`. */
  preferredStableId?: string | null
  signal?: AbortSignal
  /** `selected` holds the recordings the host allows from `catalog`, in its order. */
  onCatalog?: (catalog: readonly AudioBible[], selected: readonly AudioBible[]) => void
}

type ReaderPassageRequest = Pick<ReaderAudioLoad, 'versionId' | 'bookId' | 'chapter' | 'verseNumbers'>

/** The recording ids `selection` picks from `catalog`, in order; a change means Lyrics must re-apply it. */
export function readerSelectionKey(
  request: ReaderPassageRequest,
  catalog: readonly AudioBible[],
  selection: AudioBibleSelection | undefined,
): string {
  return recordingIdsKey(selectRecordings(readerPassage(request), catalog, selection))
}

export function recordingIdsKey(recordings: readonly AudioBible[]): string {
  return recordings.map((recording) => recording.id).join(',')
}

function readerPassage(request: ReaderPassageRequest): AudioBiblePassage {
  const { verseNumbers } = request
  // A chapter with no verse text (an audio-only version) can still play untimed audio.
  return {
    reference: `${request.bookId}.${request.chapter}`,
    versionId: request.versionId,
    bookId: request.bookId,
    chapter: request.chapter,
    verseStart: verseNumbers[0] ?? 1,
    verseEnd: verseNumbers[verseNumbers.length - 1] ?? 1,
  }
}

/**
 * Loads every playable narrator for a chapter. Calls `onFirst` as soon as one can play;
 * `hasMore` says whether other narrators are still being fetched.
 */
export async function loadReaderRecordings(
  api: AudioBiblesClipApi,
  request: ReaderAudioLoad,
  onFirst?: (recording: ReaderRecording, hasMore: boolean) => void,
): Promise<ReaderRecording[] | null> {
  const { signal } = request
  const passage = readerPassage(request)
  const catalog = await loadVersionCatalog(api, request.source, passage, signal)
  if (catalog === null || signal?.aborted) {
    return null
  }
  const selected = selectRecordings(passage, catalog, request.selection)
  request.onCatalog?.(catalog, selected)
  const preferredId = preferredRouteId(
    selected,
    request.preferredId ?? null,
    request.preferredStableId ?? null,
  )
  const fetchOrder = preferredFirst(selected, preferredId)
  const found = new Map<string, ReaderRecording>()
  let announced = false
  for (const [index, entry] of fetchOrder.entries()) {
    if (signal?.aborted) {
      return null
    }
    const recording = await recordingForChapter(api, request, entry)
    if (signal?.aborted) {
      return null
    }
    if (recording === null) {
      continue
    }
    found.set(recording.id, recording)
    if (!announced) {
      announced = true
      onFirst?.(recording, index < fetchOrder.length - 1)
    }
  }
  const ordered: ReaderRecording[] = []
  for (const entry of selected) {
    const recording = found.get(entry.id)
    if (recording !== undefined) {
      ordered.push(recording)
    }
  }
  return ordered
}

function selectRecordings(
  passage: AudioBiblePassage,
  catalog: readonly AudioBible[],
  selection: AudioBibleSelection | undefined,
): AudioBible[] {
  if (selection === undefined) {
    return [...catalog]
  }
  const requested = selection(passage, catalog)
  const catalogById = new Map<string, AudioBible>()
  for (const recording of catalog) {
    if (!catalogById.has(recording.id)) {
      catalogById.set(recording.id, recording)
    }
  }
  const selected: AudioBible[] = []
  for (const recording of requested) {
    const fromCatalog = catalogById.get(recording.id)
    if (fromCatalog !== undefined) {
      catalogById.delete(recording.id)
      selected.push(fromCatalog)
    }
  }
  return selected
}

function preferredFirst(recordings: readonly AudioBible[], preferredId: string | null): AudioBible[] {
  if (preferredId === null) {
    return [...recordings]
  }
  const preferred = recordings.find((recording) => recording.id === preferredId)
  if (preferred === undefined) {
    return [...recordings]
  }
  return [preferred, ...recordings.filter((recording) => recording.id !== preferredId)]
}

async function recordingForChapter(
  api: AudioBiblesClipApi,
  request: ReaderAudioLoad,
  entry: AudioBible,
): Promise<ReaderRecording | null> {
  const result = await loadCachedAudioChapter(
    request.source,
    api.getChapter,
    entry.id,
    request.bookId,
    String(request.chapter),
  )
  if (!result.ok || result.value === null) {
    return null
  }
  const media = mediaFromAudioChapter(request.bookId, request.chapter, result.value)
  if (media === null) {
    return null
  }
  // With no verse text there is nothing for cues to follow; play the whole file, as for untimed audio.
  if (media.cues.length === 0 || request.verseNumbers.length === 0) {
    return {
      id: entry.id,
      title: entry.title,
      copyright: entry.copyright,
      dramatized: entry.dramatized,
      clip: { url: media.url, startSeconds: 0, endSeconds: media.durationSeconds },
      verses: [],
    }
  }
  const timed = timedChapterPlayback(
    request.bookId,
    request.chapter,
    new Set(request.verseNumbers),
    media.url,
    media.cues,
  )
  if (timed === null) {
    return null
  }
  return {
    id: entry.id,
    title: entry.title,
    copyright: entry.copyright,
    dramatized: entry.dramatized,
    clip: timed.clip,
    verses: timed.verses,
  }
}
