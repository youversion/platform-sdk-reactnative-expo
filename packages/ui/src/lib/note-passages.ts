import type { Note } from '@youversion/platform-react-native-expo-core'

export type NoteChapterScope = { versionId: number; book: string; chapter: string }

type Point = { book: string; chapter: number; verse: number | null }

/** An inclusive verse span in one chapter. `end` is Infinity when a note runs past it. */
export type VerseSpan = { start: number; end: number }

function parsePoint(text: string, fallback: Point | null): Point | null {
  const parts = text.split('.')
  if (parts.length === 1 && fallback !== null) {
    const verse = Number(parts[0])
    return Number.isInteger(verse) && verse > 0 ? { ...fallback, verse } : null
  }
  const [book, chapterText, verseText] = parts
  const chapter = Number(chapterText)
  if (
    book === undefined ||
    book.length === 0 ||
    !Number.isInteger(chapter) ||
    chapter <= 0 ||
    parts.length > 3
  ) {
    return null
  }
  if (verseText === undefined) {
    return { book: book.toUpperCase(), chapter, verse: null }
  }
  const verse = Number(verseText)
  return Number.isInteger(verse) && verse > 0 ? { book: book.toUpperCase(), chapter, verse } : null
}

/**
 * The verses of `scope`'s chapter a passage id covers. Reads `JHN.3.16`, `JHN.3.16-18`,
 * `JHN.3.16-JHN.4.2`, a bare `JHN.3`, and gapped selections joined with `+`.
 */
export function noteSpansInChapter(passageId: string, scope: NoteChapterScope): VerseSpan[] {
  const book = scope.book.toUpperCase()
  const chapter = Number(scope.chapter)
  if (!Number.isInteger(chapter)) {
    return []
  }
  const spans: VerseSpan[] = []
  for (const part of passageId.split('+')) {
    const [fromText, toText, extra] = part.trim().split('-')
    if (fromText === undefined || extra !== undefined) {
      continue
    }
    const from = parsePoint(fromText, null)
    const to = toText === undefined ? from : parsePoint(toText, from)
    if (from === null || to === null || from.book !== book || to.book !== book) {
      continue
    }
    if (chapter < from.chapter || chapter > to.chapter) {
      continue
    }
    const start = chapter === from.chapter ? (from.verse ?? 1) : 1
    const end = chapter === to.chapter ? (to.verse ?? Infinity) : Infinity
    if (start <= end) {
      spans.push({ start, end })
    }
  }
  return spans
}

export function noteCoversVerse(note: Note, scope: NoteChapterScope, verse: number): boolean {
  const passage = note.passage
  if (passage == null || passage.version_id !== scope.versionId) {
    return false
  }
  return noteSpansInChapter(passage.passage_id, scope).some(
    (span) => verse >= span.start && verse <= span.end,
  )
}

export function noteTouchesChapter(note: Note, scope: NoteChapterScope): boolean {
  const passage = note.passage
  return (
    passage != null &&
    passage.version_id === scope.versionId &&
    noteSpansInChapter(passage.passage_id, scope).length > 0
  )
}

/** Notes covering `verse`, newest first. */
export function notesForVerse(
  notes: readonly Note[],
  scope: NoteChapterScope,
  verse: number,
): Note[] {
  return notes
    .filter((note) => noteCoversVerse(note, scope, verse))
    .sort((a, b) => noteTime(b) - noteTime(a))
}

/**
 * How many notes cover at least one of `verses`. A note across several of them
 * counts once. Notes in `excludeIds` (deleted but not yet reloaded) do not count.
 */
export function countNotesOnVerses(
  notes: readonly Note[],
  scope: NoteChapterScope,
  verses: readonly number[],
  excludeIds: ReadonlySet<string> = new Set(),
): number {
  if (verses.length === 0) {
    return 0
  }
  return notes.filter(
    (note) =>
      !excludeIds.has(note.id) && verses.some((verse) => noteCoversVerse(note, scope, verse)),
  ).length
}

function noteTime(note: Note): number {
  const stamp = note.updated_dt ?? note.created_dt
  const time = stamp == null ? NaN : Date.parse(stamp)
  return Number.isNaN(time) ? 0 : time
}

/** `JHN.3.16-18+JHN.3.20` reads "John 3:16-18, 20". Parts in another book keep their id. */
export function formatNotePassage(passageId: string, book: string, bookName: string): string {
  const code = book.toUpperCase()
  let lastChapter: number | null = null
  const labels: string[] = []
  for (const part of passageId.split('+')) {
    const [fromText, toText] = part.trim().split('-')
    const from = fromText === undefined ? null : parsePoint(fromText, null)
    const to = toText === undefined ? from : parsePoint(toText, from)
    if (from === null || to === null || from.book !== code || to.book !== code) {
      labels.push(part.trim())
      lastChapter = null
      continue
    }
    let label = from.chapter === lastChapter && from.verse !== null ? `${from.verse}` : point(from)
    if (to !== from) {
      label += `-${to.chapter === from.chapter && to.verse !== null ? to.verse : point(to)}`
    }
    labels.push(label)
    lastChapter = to.chapter
  }
  const text = labels.join(', ')
  return labels.length > 0 && passageId.toUpperCase().startsWith(code)
    ? `${bookName} ${text}`
    : text
}

function point(value: Point): string {
  return value.verse === null ? `${value.chapter}` : `${value.chapter}:${value.verse}`
}
