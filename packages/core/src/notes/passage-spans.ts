/** An inclusive verse span in one chapter. `end` is Infinity when a passage runs past it. */
export type VerseSpan = { start: number; end: number }

type Point = { book: string; chapter: number; verse: number | null }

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
 * The spans of `book` `chapter` a passage id covers, reading `JHN.3.16`, `JHN.3.16-18`,
 * `JHN.2.25-JHN.3.2`, a bare `JHN.3`, and parts joined with `+`. `null` when a part
 * in `book` cannot be read, so the caller can treat the whole chapter as touched.
 * Mirrors the UI's `noteSpansInChapter`; core cannot import it.
 */
export function passageSpansInChapter(
  passageId: string,
  book: string,
  chapter: number,
): VerseSpan[] | null {
  if (!Number.isInteger(chapter)) {
    return []
  }
  const code = book.toUpperCase()
  const spans: VerseSpan[] = []
  for (const part of passageId.split('+')) {
    const id = part.trim()
    const [fromText, toText, extra] = id.split('-')
    const from = fromText === undefined ? null : parsePoint(fromText, null)
    const to = toText === undefined ? from : parsePoint(toText, from)
    if (from === null || to === null || extra !== undefined) {
      if (id.toUpperCase().startsWith(`${code}.`)) {
        return null
      }
      continue
    }
    if (from.book !== code || to.book !== code || chapter < from.chapter || chapter > to.chapter) {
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
