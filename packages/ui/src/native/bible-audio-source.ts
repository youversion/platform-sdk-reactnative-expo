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
  let nextPageToken: string | undefined
  const usedPageTokens = new Set<string>()
  const catalog: AudioBible[] = []
  const hasSelection = selection !== undefined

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
    if (!hasSelection) {
      const clip = await playableClip(api, source, passage, entries, signal)
      if (clip !== null) {
        return clip
      }
    } else {
      catalog.push(...entries)
      const clip = await playableClipFromSelection(api, source, passage, selection, catalog, signal)
      if (clip !== null) {
        return clip
      }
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
      return catalog.length > 0 ? catalog : null
    }
    catalog.push(
      ...page.value.data.filter((recording) => recording.bible_ids.includes(passage.versionId)),
    )
    onProgress?.(catalog)
    const token = page.value.next_page_token
    nextPageToken = token == null || token === '' ? undefined : token
    if (nextPageToken !== undefined) {
      if (usedPageTokens.has(nextPageToken)) {
        return catalog.length > 0 ? catalog : null
      }
      usedPageTokens.add(nextPageToken)
    }
  } while (nextPageToken !== undefined)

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

function cuesFromChapter(
  passage: AudioBiblePassage,
  chapter: AudioBibleChapter,
): { url: string; cues: AudioTimingCue[] } | null {
  const chapterPassageId = `${passage.bookId}.${passage.chapter}`
  if (chapter.passage_id !== chapterPassageId || chapter.duration_ms <= 0) {
    return null
  }
  const timings = chapter.timings
  if (timings === null || timings.length === 0) {
    return null
  }
  const httpsSources = chapter.playback_sources.filter((source) => isHttpsUrl(source.url))
  // Timed verse clips are validated against MP3; use HLS only when MP3 is unavailable.
  const source =
    httpsSources.find((entry) => entry.format === 'mp3') ??
    httpsSources.find((entry) => entry.format === 'hls')
  if (source === undefined) {
    return null
  }
  const cues: AudioTimingCue[] = []
  for (const timing of timings) {
    if (
      timing.start_ms < 0 ||
      timing.end_ms <= timing.start_ms ||
      timing.end_ms > chapter.duration_ms
    ) {
      continue
    }
    cues.push({
      passageId: timing.passage_id,
      startSeconds: timing.start_ms / 1000,
      endSeconds: timing.end_ms / 1000,
    })
  }
  return { url: source.url, cues }
}

function isHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && parsed.hostname.length > 0
  } catch {
    return false
  }
}
