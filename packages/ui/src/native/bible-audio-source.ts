import type {
  AudioBible,
  AudioBibleChapter,
  UseAudioBiblesResult,
} from '@youversion/platform-react-native-expo-core'

import {
  loadCachedAudioBiblePage,
  loadCachedAudioChapter,
  type AudioCatalogSource,
} from './bible-audio-catalog-cache'
import { clipForPassage, type AudioTimingCue } from './bible-audio-clip'
import type { AudioBiblePassage, AudioBibleSelection, BibleAudioClip } from './bible-audio-types'

export type ResolvedAudioClip = BibleAudioClip & {
  recordingId: string
}

const CATALOG_PAGE_SIZE = 99

export type AudioBiblesClipApi = Pick<UseAudioBiblesResult, 'list' | 'getChapter'>

export async function resolvePlayableClip(
  api: AudioBiblesClipApi,
  source: AudioCatalogSource,
  passage: AudioBiblePassage,
  selection?: AudioBibleSelection,
  signal?: AbortSignal,
): Promise<ResolvedAudioClip | null> {
  if (passage.verseStart < 1) {
    return null
  }
  if (selection !== undefined) {
    const catalog = await loadVersionCatalog(api, source, passage, signal)
    if (catalog === null || signal?.aborted) {
      return null
    }
    return playableClipFromSelection(api, source, passage, selection, catalog, signal)
  }

  let nextPageToken: string | undefined
  const usedPageTokens = new Set<string>()

  do {
    if (signal?.aborted) {
      return null
    }
    const page = await loadCachedAudioBiblePage(
      source,
      api.list,
      passage.versionId,
      CATALOG_PAGE_SIZE,
      nextPageToken,
    )
    if (signal?.aborted) {
      return null
    }
    if (!page.ok) {
      return null
    }
    const entries = page.value.data.filter((recording) =>
      recording.bible_ids.includes(passage.versionId),
    )
    const clip = await playableClip(api, source, passage, entries, signal)
    if (clip !== null) {
      return clip
    }
    const token = page.value.next_page_token
    nextPageToken = token == null || token === '' ? undefined : token
    if (nextPageToken !== undefined) {
      if (usedPageTokens.has(nextPageToken)) {
        return null
      }
      usedPageTokens.add(nextPageToken)
    }
  } while (nextPageToken !== undefined)

  return null
}

export function recordingKeyFromCatalog(
  passage: AudioBiblePassage,
  catalog: readonly AudioBible[],
  selection: AudioBibleSelection,
): string {
  if (passage.verseStart < 1) {
    return ''
  }
  return selection(passage, catalog)
    .map((recording) => recording.id)
    .join(',')
}

/** First timed recording the selection would try. Catalog growth that keeps this id must not stop playback. */
export function preferredRecordingIdFromCatalog(
  passage: AudioBiblePassage,
  catalog: readonly AudioBible[],
  selection: AudioBibleSelection,
): string | null {
  if (passage.verseStart < 1) {
    return null
  }
  for (const recording of selection(passage, catalog)) {
    if (recording.has_timings) {
      return recording.id
    }
  }
  return null
}

export async function resolvePlayableClipFromCatalog(
  api: AudioBiblesClipApi,
  source: AudioCatalogSource,
  passage: AudioBiblePassage,
  catalog: readonly AudioBible[],
  selection: AudioBibleSelection,
  signal?: AbortSignal,
): Promise<ResolvedAudioClip | null> {
  return playableClipFromSelection(api, source, passage, selection, catalog, signal)
}

export async function loadVersionCatalog(
  api: AudioBiblesClipApi,
  source: AudioCatalogSource,
  passage: AudioBiblePassage,
  signal: AbortSignal | undefined,
  onProgress?: (catalog: readonly AudioBible[]) => void,
): Promise<AudioBible[] | null> {
  let nextPageToken: string | undefined
  const usedPageTokens = new Set<string>()
  const catalog: AudioBible[] = []

  do {
    if (signal?.aborted) {
      return null
    }
    const page = await loadCachedAudioBiblePage(
      source,
      api.list,
      passage.versionId,
      CATALOG_PAGE_SIZE,
      nextPageToken,
    )
    if (signal?.aborted) {
      return null
    }
    if (!page.ok) {
      return null
    }
    catalog.push(
      ...page.value.data.filter((recording) => recording.bible_ids.includes(passage.versionId)),
    )
    const token = page.value.next_page_token
    nextPageToken = token == null || token === '' ? undefined : token
    if (nextPageToken !== undefined) {
      if (usedPageTokens.has(nextPageToken)) {
        return null
      }
      usedPageTokens.add(nextPageToken)
    }
  } while (nextPageToken !== undefined)

  if (signal?.aborted) {
    return null
  }
  onProgress?.(catalog)
  return catalog
}

async function playableClipFromSelection(
  api: AudioBiblesClipApi,
  source: AudioCatalogSource,
  passage: AudioBiblePassage,
  selection: AudioBibleSelection,
  catalog: readonly AudioBible[],
  signal: AbortSignal | undefined,
): Promise<ResolvedAudioClip | null> {
  if (signal?.aborted) {
    return null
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
  return playableClip(api, source, passage, selected, signal)
}

async function playableClip(
  api: AudioBiblesClipApi,
  source: AudioCatalogSource,
  passage: AudioBiblePassage,
  entries: readonly AudioBible[],
  signal: AbortSignal | undefined,
): Promise<ResolvedAudioClip | null> {
  for (const entry of entries) {
    if (!entry.has_timings) {
      continue
    }
    if (signal?.aborted) {
      return null
    }
    const recording = await recordingFor(api, source, passage, entry)
    if (signal?.aborted) {
      return null
    }
    if (recording === null) {
      continue
    }
    const clip = clipForPassage(passage, recording.url, recording.cues)
    if (clip !== null) {
      return { ...clip, recordingId: entry.id }
    }
  }
  return null
}

async function recordingFor(
  api: AudioBiblesClipApi,
  source: AudioCatalogSource,
  passage: AudioBiblePassage,
  entry: AudioBible,
): Promise<{ url: string; cues: AudioTimingCue[] } | null> {
  const result = await loadCachedAudioChapter(
    source,
    api.getChapter,
    entry.id,
    passage.bookId,
    String(passage.chapter),
  )
  if (!result.ok || result.value === null) {
    return null
  }
  return cuesFromChapter(passage, result.value)
}

/** How far a verse may run past the reported chapter length and still count. */
const TIMING_END_TOLERANCE_MS = 1000

export type ChapterMedia = {
  url: string
  cues: AudioTimingCue[]
  durationSeconds: number
}

/** Playback file for a chapter. An empty cue list is a chapter with no verse timings. */
export function mediaFromAudioChapter(
  bookId: string,
  chapterNumber: number,
  chapter: AudioBibleChapter,
): ChapterMedia | null {
  const chapterPassageId = `${bookId}.${chapterNumber}`
  if (chapter.passage_id !== chapterPassageId || chapter.duration_ms <= 0) {
    return null
  }
  const httpsSources = chapter.playback_sources.filter((source) => isHttpsUrl(source.url))
  const source =
    httpsSources.find((entry) => entry.format === 'mp3') ??
    httpsSources.find((entry) => entry.format === 'hls')
  if (source === undefined) {
    return null
  }
  const timings = chapter.timings ?? []
  const cues: AudioTimingCue[] = []
  for (const timing of timings) {
    if (
      timing.start_ms < 0 ||
      timing.end_ms <= timing.start_ms ||
      timing.start_ms >= chapter.duration_ms
    ) {
      continue
    }
    // Some chapters report a last verse a few milliseconds past the file length.
    const endMs = Math.min(timing.end_ms, chapter.duration_ms)
    if (timing.end_ms > chapter.duration_ms + TIMING_END_TOLERANCE_MS) {
      continue
    }
    cues.push({
      passageId: timing.passage_id,
      startSeconds: timing.start_ms / 1000,
      endSeconds: endMs / 1000,
    })
  }
  return { url: source.url, cues, durationSeconds: chapter.duration_ms / 1000 }
}

function cuesFromChapter(
  passage: AudioBiblePassage,
  chapter: AudioBibleChapter,
): { url: string; cues: AudioTimingCue[] } | null {
  const media = mediaFromAudioChapter(passage.bookId, passage.chapter, chapter)
  if (media === null || media.cues.length === 0) {
    return null
  }
  return { url: media.url, cues: media.cues }
}

function isHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && parsed.hostname.length > 0
  } catch {
    return false
  }
}
