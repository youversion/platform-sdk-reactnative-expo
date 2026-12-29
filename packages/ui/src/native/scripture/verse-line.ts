import type { Block, Inline } from './parse-passage'
import { resolveChars } from './styles'

export type LineBox = { y: number; height: number }

type LineMetrics = { text: string; y: number; height: number }

// Lowercase runs are drawn as smaller capitals. The line string contains those capitals.
export function applySmallCaps(text: string): string {
  return text.replace(/\p{Ll}+/gu, (letters) => letters.toUpperCase())
}

type Needle = { verse: number; runs: string[] }

// Readable runs of a verse, in the order the paragraph lays the verses out.
// Labels, notes, and raised runs are inline views, so they are not in the line string.
function verseNeedles(block: Block, smallCaps: boolean): Needle[] {
  const needles: Needle[] = []
  for (const segment of block.segments) {
    if (segment.verse === null) {
      continue
    }
    needles.push({ verse: segment.verse, runs: readableRuns(segment.inlines, smallCaps) })
  }
  return needles
}

function readableRuns(inlines: readonly Inline[], smallCaps: boolean): string[] {
  const runs: string[] = []
  for (const inline of inlines) {
    if (inline.kind !== 'text') {
      continue
    }
    const chars = resolveChars(inline.classes)
    if (chars.raised) {
      continue
    }
    // The space after a verse label is its own run. It is not the verse's words.
    if (inline.text.trim() === '') {
      continue
    }
    if (chars.smallCaps || smallCaps) {
      runs.push(applySmallCaps(inline.text))
      continue
    }
    runs.push(inline.text)
  }
  return runs
}

function isWordStart(actual: string, index: number): boolean {
  if (index <= 0) {
    return true
  }
  return !/[\p{L}\p{N}]/u.test(actual.charAt(index - 1))
}

// A trimmed search can land inside an earlier word, so keep looking until the
// match starts a word.
function indexOfWordStart(actual: string, text: string, cursor: number): number {
  let from = cursor
  while (from <= actual.length) {
    const index = actual.indexOf(text, from)
    if (index < 0) {
      return -1
    }
    if (isWordStart(actual, index)) {
      return index
    }
    from = index + 1
  }
  return -1
}

// Prefer the space before the words when the line still has it. If layout dropped
// that space, a later " Then" must not win over the verse's opening "Then".
function findNeedle(
  actual: string,
  needle: string,
  text: string,
  cursor: number,
): { index: number; cursor: number } | null {
  const trimmedIndex = indexOfWordStart(actual, text, cursor)
  let boundedIndex = -1
  if (needle !== text) {
    boundedIndex = actual.indexOf(needle, cursor)
  }
  if (boundedIndex >= 0) {
    const boundedWord = boundedIndex + (needle.length - text.length)
    if (trimmedIndex < 0 || boundedWord <= trimmedIndex) {
      return { index: boundedWord, cursor: boundedIndex + needle.length }
    }
  }
  if (trimmedIndex < 0) {
    return null
  }
  return { index: trimmedIndex, cursor: trimmedIndex + text.length }
}

function matchRunAt(actual: string, run: string, text: string, cursor: number): number | null {
  if (actual.startsWith(run, cursor)) {
    return cursor + run.length
  }
  if (text !== run && actual.startsWith(text, cursor)) {
    return cursor + text.length
  }
  return null
}

// Later runs continue this verse. They can follow a letter directly, as in
// 神创造, so this search does not require a word start.
function findContinuation(
  actual: string,
  run: string,
  text: string,
  cursor: number,
): number | null {
  const atCursor = matchRunAt(actual, run, text, cursor)
  if (atCursor !== null) {
    return atCursor
  }
  let from = cursor
  while (from < actual.length && actual.charAt(from).trim() === '') {
    from += 1
  }
  if (from !== cursor) {
    const afterSpace = matchRunAt(actual, run, text, from)
    if (afterSpace !== null) {
      return afterSpace
    }
  }
  const exact = actual.indexOf(run, cursor)
  let trimmed = -1
  if (text !== run) {
    trimmed = actual.indexOf(text, cursor)
  }
  if (exact < 0 && trimmed < 0) {
    return null
  }
  if (exact < 0 || (trimmed >= 0 && trimmed < exact)) {
    return trimmed + text.length
  }
  return exact + run.length
}

// After a verse starts, walk its later runs so the next verse cannot match a
// word that still belongs to this one, such as Then after an opening quote.
function consumeRuns(actual: string, runs: readonly string[], cursor: number): number {
  let next = cursor
  for (const run of runs) {
    const text = run.trimStart()
    if (text.trim() === '') {
      continue
    }
    const found = findContinuation(actual, run, text, next)
    if (found === null) {
      return next
    }
    next = found
  }
  return next
}

// Where each verse's words sit inside the paragraph's line boxes. `null` when the
// line string does not contain those words, so the caller can keep the paragraph box.
export function verseLineBoxes(
  lines: readonly LineMetrics[],
  block: Block,
  smallCaps: boolean,
): ReadonlyMap<number, LineBox> | null {
  const actual = lines.map((line) => line.text).join('')
  const needles = verseNeedles(block, smallCaps)
  const points: { verse: number; index: number }[] = []
  let cursor = 0
  for (const needle of needles) {
    const opening = needle.runs[0]
    if (opening === undefined) {
      continue
    }
    // Keep the space before the words when the line still has it, so a short word
    // cannot match the end of a longer word in the verse before it. Drop that
    // space only when layout has already removed it. Keep the space after the
    // words, so a short word cannot match inside a longer word either.
    const text = opening.trimStart()
    if (text.trim() === '') {
      continue
    }
    const found = findNeedle(actual, opening, text, cursor)
    if (found === null) {
      break
    }
    points.push({ verse: needle.verse, index: found.index })
    cursor = consumeRuns(actual, needle.runs.slice(1), found.cursor)
  }
  if (points.length === 0) {
    return null
  }

  const boxes = new Map<number, LineBox>()
  for (let i = 0; i < points.length; i += 1) {
    const point = points[i]
    if (point === undefined) {
      continue
    }
    const next = points[i + 1]
    let end = actual.length
    if (next !== undefined) {
      end = next.index
      // The space and label before the next verse are not this verse's words. Leaving
      // them in the range pulls this box onto the next line when they wrap.
      while (end > point.index && /[\s\uFFFC\u2060]/.test(actual.charAt(end - 1))) {
        end -= 1
      }
    }
    const box = boxCovering(lines, point.index, end)
    if (box === null) {
      continue
    }
    const previous = boxes.get(point.verse)
    if (previous === undefined) {
      boxes.set(point.verse, box)
      continue
    }
    const top = Math.min(previous.y, box.y)
    const bottom = Math.max(previous.y + previous.height, box.y + box.height)
    boxes.set(point.verse, { y: top, height: bottom - top })
  }
  if (boxes.size === 0) {
    return null
  }
  return boxes
}

function boxCovering(lines: readonly LineMetrics[], start: number, end: number): LineBox | null {
  let cursor = 0
  let top = Number.POSITIVE_INFINITY
  let bottom = Number.NEGATIVE_INFINITY
  let found = false
  const last = Math.max(start, end - 1)
  for (const line of lines) {
    const lineStart = cursor
    const lineEnd = cursor + line.text.length
    if (last >= lineStart && start < lineEnd) {
      found = true
      top = Math.min(top, line.y)
      bottom = Math.max(bottom, line.y + line.height)
    }
    cursor = lineEnd
  }
  if (!found) {
    return null
  }
  return { y: top, height: bottom - top }
}

// The box that holds every requested verse found in this paragraph.
export function focusLineBox(
  boxes: ReadonlyMap<number, LineBox>,
  verses: readonly number[],
): LineBox | null {
  let top = Number.POSITIVE_INFINITY
  let bottom = Number.NEGATIVE_INFINITY
  for (const verse of verses) {
    const box = boxes.get(verse)
    if (box === undefined) {
      continue
    }
    top = Math.min(top, box.y)
    bottom = Math.max(bottom, box.y + box.height)
  }
  if (bottom <= top) {
    return null
  }
  return { y: top, height: bottom - top }
}

// A short box is centered. A box taller than the screen is pinned under the top padding.
export function focusScrollOffset(
  top: number,
  height: number,
  viewportHeight: number,
  topPadding: number,
): number {
  if (height < viewportHeight) {
    return Math.max(0, top + height / 2 - viewportHeight / 2)
  }
  return Math.max(0, top - topPadding)
}
