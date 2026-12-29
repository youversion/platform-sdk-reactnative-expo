import { transformBibleHtml } from '@youversion/platform-core'
import { parseHTML } from 'linkedom'

import { footnoteMarker } from '../../lib/footnote-html'

export type Inline =
  | {
      kind: 'text'
      text: string
      classes: readonly string[]
      /** Source `qs` span. Sibling Selahs keep separate ids so they stay on separate lines. */
      qsSpan?: number
    }
  | {
      kind: 'label'
      text: string
      /** Source `qs` span. Sibling Selahs keep separate ids so they stay on separate lines. */
      qsSpan?: number
    }
  | {
      kind: 'note'
      html: string
      /** Source `qs` span. Sibling Selahs keep separate ids so they stay on separate lines. */
      qsSpan?: number
    }

export type Segment = { verse: number | null; inlines: Inline[] }

/** A table cell's place. Swift pads short rows with empty cells to the widest row. */
export type TableSlot = { id: number; row: number; col: number; columns: number }

export type Block = {
  classes: readonly string[]
  heading: boolean
  segments: Segment[]
  /** Verses with a fragment in this block, for per-block memo checks. */
  verses: readonly number[]
  /** Set on a table cell; the cell's text is a block of its own. */
  table?: TableSlot
}

export type VerseInfo = {
  /** Share text: every fragment, labels and notes dropped, whitespace collapsed. */
  text: string
  /** Footnote-sheet HTML: classed text spans, with `<sup>` letters where the notes sat. */
  html: string
  notes: string[]
}

export type ParsedPassage = {
  blocks: Block[]
  verses: ReadonlyMap<number, VerseInfo>
  rtl: boolean
}

const HIDDEN = new Set(['x', 'yv-n'])

/** Runs platform-core's transformer under linkedom, then flattens it into blocks of verse runs. */
export function parsePassage(rawHtml: string): ParsedPassage {
  let captured: Document | null = null
  // Keep the transformed Document instead of serializing and reparsing it.
  transformBibleHtml(rawHtml, {
    parseHtml: (html) => parseHTML(`<!doctype html><html><body>${html}</body></html>`).document,
    serializeHtml: (doc) => {
      captured = doc
      return ''
    },
  })
  const source = captured === null ? [] : walk(captured)
  const blocks = source.flatMap(splitSelahPauses)
  return { blocks, verses: collectVerses(source), rtl: isRtlText(blocks) }
}

/** Which inline marks a surface draws. The reader draws both. */
export type PassageMarks = { verseNumbers: boolean; notes: boolean }

/**
 * Drops verse labels and/or footnote markers. Returns `blocks` itself when both
 * show, so `Passage`'s per-block measure cache keeps its keys. The space the
 * parser moved after a note stays, so the words keep their gap.
 */
export function visibleBlocks(blocks: readonly Block[], marks: PassageMarks): readonly Block[] {
  if (marks.verseNumbers && marks.notes) {
    return blocks
  }
  const shows = (inline: Inline): boolean => {
    if (inline.kind === 'label') {
      return marks.verseNumbers
    }
    if (inline.kind === 'note') {
      return marks.notes
    }
    return true
  }
  return blocks.flatMap((block) => {
    const segments = block.segments
      .map((segment) => ({
        ...segment,
        inlines: segment.inlines.filter(shows),
      }))
      .filter((segment) => segment.inlines.length > 0)
    // A note-only Selah leaves an empty pause line when notes are hidden.
    if (segments.length === 0) {
      return []
    }
    return [{ ...block, segments }]
  })
}

function walk(doc: Document): Block[] {
  const root = doc.querySelector('[data-yv-transformed]') ?? doc.body
  const blocks: Block[] = []
  // Poetry continuation lines (q2 after q1) sit outside any .yv-v; native SDKs give them to the last verse.
  let carried: number | null = null
  let tables = 0

  const pushBlock = (
    classes: readonly string[],
    heading: boolean,
    nodes: readonly Node[],
    table?: TableSlot,
  ): void => {
    let segments: Segment[] = []
    // Set once a nested table has split this block.
    let split = false
    // Core spaces a footnote off the word before it; Swift sets the icon against the
    // word, so that space moves to after the note. Holds the moved space's classes.
    let movedSpace: readonly string[] | null = null
    const push = (verse: number | null, given: Inline): void => {
      let inline = given
      const last = segments.at(-1)
      const tail = last?.inlines.at(-1)
      if (inline.kind === 'note' && tail?.kind === 'text' && tail.text.endsWith(' ')) {
        tail.text = tail.text.slice(0, -1)
        if (tail.text === '') {
          last?.inlines.pop()
        }
        movedSpace = tail.classes
      } else if (movedSpace !== null && inline.kind !== 'note') {
        // A label opens the next verse, so the space closes the note's verse instead.
        if (inline.kind === 'label') {
          last?.inlines.push({ kind: 'text', text: ' ', classes: movedSpace })
        } else if (!inline.text.startsWith(' ')) {
          inline = { ...inline, text: ` ${inline.text}` }
        }
        movedSpace = null
      }
      if (last !== undefined && last.verse === verse) {
        last.inlines.push(inline)
      } else {
        segments.push({ verse, inlines: [inline] })
      }
    }

    // Core wraps a verse in a `yv-v` span, but stops at an element that holds the next
    // marker. What it leaves bare (a `qs` that runs over a verse boundary) belongs to the
    // verse opened last, as in Swift. A bare count cell carries its row's verse the same
    // way, so it highlights with the name (unlike web). A heading takes no verse.
    const verseOf = (wrapped: number | null): number | null => {
      if (wrapped !== null || heading) {
        return wrapped
      }
      return carried
    }

    let qsSpans = 0
    const visit = (
      node: Node,
      /** The enclosing `yv-v` span's verse; null outside one. */
      wrapped: number | null,
      chars: readonly string[],
      qsSpan: number | null,
    ): void => {
      if (node.nodeType === 3) {
        const text = (node.textContent ?? '').replace(/[ \t\n\r]+/g, ' ')
        if (text !== '') {
          push(verseOf(wrapped), withQsSpan({ kind: 'text', text, classes: chars }, qsSpan))
        }
        return
      }
      if (node.nodeType !== 1) {
        return
      }
      // SAFETY: nodeType 1 is ELEMENT_NODE.
      const child = node as Element
      // Core wraps a verse's content in a span, so a table or a nested block can sit
      // at any depth. Either breaks the paragraph, as in Swift's block handler.
      const tag = child.tagName.toUpperCase()
      if (tag === 'TABLE' || tag === 'DIV') {
        if (segments.length > 0) {
          flush()
        }
        split = true
        if (tag === 'TABLE') {
          pushTable(child)
        } else {
          pushElement(child)
        }
        return
      }
      const noteHtml = child.getAttribute('data-verse-footnote-content')
      if (noteHtml !== null) {
        push(verseOf(wrapped), withQsSpan({ kind: 'note', html: noteHtml }, qsSpan))
        return
      }
      const childClasses = classList(child)
      if (childClasses.some((c) => HIDDEN.has(c))) {
        return
      }
      if (childClasses.includes('yv-vlbl')) {
        push(
          verseOf(wrapped),
          withQsSpan({ kind: 'label', text: (child.textContent ?? '').trim() }, qsSpan),
        )
        return
      }
      let nextVerse = wrapped
      if (childClasses.includes('yv-v')) {
        const v = Number(child.getAttribute('v'))
        if (Number.isInteger(v) && v > 0) {
          nextVerse = v
        }
        // A marker without a usable number keeps the verse around it.
        carried = verseOf(nextVerse)
      }
      const nextChars = childClasses.length > 0 ? [...chars, ...childClasses] : chars
      // Nested markup and entities stay in the same source span; a sibling `qs` starts a new one.
      let nextQs = qsSpan
      if (childClasses.includes('qs') && qsSpan === null) {
        qsSpans += 1
        nextQs = qsSpans
      }
      for (const grandchild of Array.from(child.childNodes)) {
        visit(grandchild, nextVerse, nextChars, nextQs)
      }
    }

    function flush(): void {
      // Swift draws a blank `b` or `ib` (a stanza break, or NIV's line around a table) as an
      // unlinked no-break-space line, and emits no block for any other empty paragraph.
      // Empty cells stay: they hold their column.
      if (table === undefined && isBlankLineClass(classes) && segments.every(isBlankSegment)) {
        segments = [{ verse: null, inlines: [{ kind: 'text', text: ' ', classes: [] }] }]
      }
      // Empty and whitespace-only `ie` markers take no height.
      if (table === undefined && classes.includes('ie') && segments.every(isBlankSegment)) {
        movedSpace = null
        return
      }
      if (table === undefined && segments.length === 0) {
        movedSpace = null
        return
      }
      if (table !== undefined || split) {
        // Swift trims a cell's trailing whitespace; the HTML's leading space goes too.
        trimEdges(segments)
      }
      const verses = [...new Set(segments.flatMap((s) => (s.verse === null ? [] : [s.verse])))]
      blocks.push(
        table === undefined
          ? { classes, heading, segments, verses }
          : { classes, heading, segments, verses, table },
      )
      segments = []
      movedSpace = null
    }

    for (const node of nodes) {
      visit(node, null, [], null)
    }
    if (!split || segments.length > 0) {
      flush()
    }
  }

  // Swift's grid: every row gets the widest row's cell count.
  const pushTable = (table: Element): void => {
    const rows = Array.from(table.querySelectorAll('tr'))
      .map((row) => Array.from(row.children).filter(isCell))
      .filter((cells) => cells.length > 0)
    const columns = Math.max(0, ...rows.map((cells) => cells.length))
    const id = tables
    tables += 1
    rows.forEach((cells, row) => {
      cells.forEach((cell, col) => {
        pushBlock(classList(cell), false, Array.from(cell.childNodes), { id, row, col, columns })
      })
    })
  }

  function pushElement(el: Element): void {
    if (el.tagName.toUpperCase() === 'TABLE') {
      pushTable(el)
      return
    }
    const classes = classList(el)
    // Chapter label ("Psalm 119"); the reader header already shows it, as in Swift and Web.
    if (classes.includes('cl')) {
      return
    }
    const heading = isSectionHeadingClass(classes) || isHeadingClass(classes)
    pushBlock(classes, heading, Array.from(el.childNodes))
  }

  for (const el of Array.from(root.children)) {
    pushElement(el)
  }
  return blocks
}

function isCell(el: Element): boolean {
  const tag = el.tagName.toUpperCase()
  return tag === 'TD' || tag === 'TH'
}

function trimEdges(segments: Segment[]): void {
  const first = segments[0]?.inlines[0]
  if (first?.kind === 'text') {
    first.text = first.text.trimStart()
  }
  const lastSegment = segments.at(-1)
  const last = lastSegment?.inlines.at(-1)
  if (last?.kind === 'text') {
    last.text = last.text.trimEnd()
  }
  for (const segment of segments) {
    segment.inlines = segment.inlines.filter(
      (inline) => inline.kind !== 'text' || inline.text !== '',
    )
  }
  const kept = segments.filter((segment) => segment.inlines.length > 0)
  segments.splice(0, segments.length, ...kept)
}

type PlacedInline = { verse: number | null; inline: Inline }

function isSelahText(inline: Inline): boolean {
  return inline.kind === 'text' && inline.classes.includes('qs')
}

/** A pause starts on Selah text, or on a note that sits alone inside a `qs` span. */
function isSelahRun(inline: Inline): boolean {
  return isSelahText(inline) || inline.qsSpan !== undefined
}

/** Punctuation that opens the next sibling `qs` stays with that pause. */
function inOtherSelahSpan(inline: Inline, span: number | undefined): boolean {
  return inline.qsSpan !== undefined && inline.qsSpan !== span
}

function withQsSpan(inline: Inline, qsSpan: number | null): Inline {
  if (qsSpan === null) {
    return inline
  }
  return { ...inline, qsSpan }
}

/** Same source `qs` span. Hand-built inlines without an id still combine, as before. */
function sameSelahSpan(inline: Inline, span: number | undefined): boolean {
  if (span !== undefined) {
    return inline.qsSpan === span
  }
  return isSelahText(inline) && inline.qsSpan === undefined
}

function isBlankLineClass(classes: readonly string[]): boolean {
  return classes.includes('b') || classes.includes('ib')
}

/** A blank `b` or `ib` line: a stanza break, or NIV's line around a table. */
export function isSpacer(block: Block): boolean {
  return (
    block.table === undefined &&
    isBlankLineClass(block.classes) &&
    block.segments.every(isBlankSegment)
  )
}

function isBlankSegment(segment: Segment): boolean {
  return segment.inlines.every(isBlankText)
}

function isBlankText(inline: Inline): boolean {
  return inline.kind === 'text' && inline.text.trim() === ''
}

function placedInlines(block: Block): PlacedInline[] {
  const placed: PlacedInline[] = []
  for (const segment of block.segments) {
    for (const inline of segment.inlines) {
      placed.push({ verse: segment.verse, inline })
    }
  }
  return placed
}

function blockFromPlaced(
  classes: readonly string[],
  heading: boolean,
  placed: readonly PlacedInline[],
): Block | null {
  // A blank run left after a note before a pause would underline past the note icon.
  const lastInk = placed.map((item) => !isBlankText(item.inline)).lastIndexOf(true)
  const kept = placed.slice(0, lastInk + 1)
  if (kept.length === 0) {
    return null
  }
  const segments: Segment[] = []
  for (const item of kept) {
    const last = segments.at(-1)
    if (last !== undefined && last.verse === item.verse) {
      last.inlines.push(item.inline)
    } else {
      segments.push({ verse: item.verse, inlines: [item.inline] })
    }
  }
  const verses = [
    ...new Set(segments.flatMap((segment) => (segment.verse === null ? [] : [segment.verse]))),
  ]
  return { classes, heading, segments, verses }
}

// Every punctuation category except opening marks (Ps, Pi), which belong to the next line.
const PAUSE_PUNCTUATION = /^[\s\p{Pc}\p{Pd}\p{Pe}\p{Pf}\p{Po}]+$/u

function isPausePunctuation(inline: Inline): boolean {
  return inline.kind === 'text' && PAUSE_PUNCTUATION.test(inline.text) && inline.text.trim() !== ''
}

function splitLeadingPausePunctuation(text: string): { punct: string; rest: string } | null {
  const match = text.match(/^[\s\p{Pc}\p{Pd}\p{Pe}\p{Pf}\p{Po}]+/u)
  if (match === null || match[0].trim() === '') {
    return null
  }
  return { punct: match[0], rest: text.slice(match[0].length) }
}

/** Shared-node tail: `. God` belongs on the pause line; `; and` stays with the clause. */
function leadingPausePunctuationBelongsOnPause(
  placed: readonly PlacedInline[],
  selahStart: number,
  index: number,
  split: { punct: string; rest: string },
): boolean {
  if (opensFollowingWords(placed, selahStart, index)) {
    return false
  }
  const rest = split.rest.trimStart()
  if (rest === '') {
    return true
  }
  return /^\p{Lu}/u.test(rest)
}

// A straight quote has no opening or closing form, so spacing decides: a space before and a
// word right after means it opens the next line.
function opensFollowingWords(
  placed: readonly PlacedInline[],
  previousEnd: number,
  index: number,
): boolean {
  const quote = placed[index]?.inline
  const next = placed[index + 1]?.inline
  if (quote?.kind !== 'text' || next?.kind !== 'text') {
    return false
  }
  // Space may sit on this node, in a skipped blank, or at the end of the prior node
  // (e.g. `. &quot;Next` → `. ` then `"`).
  const previous = index > 0 ? placed[index - 1]?.inline : undefined
  const spaced =
    index > previousEnd ||
    /^\s/.test(quote.text) ||
    (previous?.kind === 'text' && /\s$/.test(previous.text))
  return spaced && /^\s*['"]$/.test(quote.text) && /^[^\s\p{P}]/u.test(next.text)
}

/**
 * Shared text `. "Next words"`: keep `.` on the pause, leave the spaced quote with the words.
 * ` "Next words"` alone peels to an empty pause punct and the quote on the next line.
 */
function peelPausePunctBeforeOpeningQuote(split: {
  punct: string
  rest: string
}): { pausePunct: string; nextText: string } | null {
  const rest = split.rest.trimStart()
  if (rest === '' || !/^[^\s\p{P}]/u.test(rest)) {
    return null
  }
  const match = split.punct.match(/^(.*?)(\s['"]\s*)$/u)
  if (match === null) {
    return null
  }
  return {
    pausePunct: (match[1] ?? '').trim(),
    nextText: `${match[2] ?? ''}${split.rest}`,
  }
}

function skipBlanks(placed: readonly PlacedInline[], start: number): number {
  let cursor = start
  while (cursor < placed.length) {
    const item = placed[cursor]
    if (item === undefined || !isBlankText(item.inline)) {
      break
    }
    cursor += 1
  }
  return cursor
}

function selahRunEnd(placed: readonly PlacedInline[], start: number): number {
  const startInline = placed[start]?.inline
  const span = startInline?.qsSpan
  let end = start
  while (end < placed.length) {
    const item = placed[end]
    if (item === undefined || !sameSelahSpan(item.inline, span)) {
      break
    }
    end += 1
  }
  // Order on the pause line: the pause, then its footnote, then trailing punctuation.
  let cursor = skipBlanks(placed, end)
  let runEnd = end
  const marker = placed[cursor]
  // A note inside the next sibling `qs` belongs to that pause, not this one.
  if (marker !== undefined && marker.inline.kind === 'note' && marker.inline.qsSpan === undefined) {
    runEnd = cursor + 1
    cursor = skipBlanks(placed, runEnd)
  }
  // linkedom splits a text node at each entity, so `.&#8221;` arrives as two runs.
  let punct = placed[cursor]
  while (
    punct !== undefined &&
    isPausePunctuation(punct.inline) &&
    !inOtherSelahSpan(punct.inline, span) &&
    !opensFollowingWords(placed, runEnd, cursor)
  ) {
    runEnd = cursor + 1
    cursor = skipBlanks(placed, runEnd)
    punct = placed[cursor]
  }
  return runEnd
}

function isBareVerseLabel(placed: readonly PlacedInline[]): boolean {
  return (
    placed.some((item) => item.inline.kind === 'label') &&
    placed.every((item) => item.inline.kind === 'label' || isBlankText(item.inline))
  )
}

function splitSelahPauses(block: Block): Block[] {
  if (block.table !== undefined) {
    return [block]
  }
  const placed = placedInlines(block)
  if (!placed.some((item) => isSelahRun(item.inline))) {
    return [block]
  }
  const blocks: Block[] = []
  let leadingLabel: readonly PlacedInline[] = []
  let cursor = 0
  while (cursor < placed.length) {
    const current = placed[cursor]
    if (current !== undefined && isSelahRun(current.inline)) {
      const end = selahRunEnd(placed, cursor)
      // `qr` already sits on the trailing edge. Adding `qs` would change that to `end`.
      const pauseClasses =
        block.classes.includes('qs') || block.classes.includes('qr')
          ? block.classes
          : [...block.classes, 'qs']
      const pauseItems = placed.slice(cursor, end).map((item) => {
        if (item.inline.kind !== 'text' || !isPausePunctuation(item.inline)) {
          return item
        }
        const text = item.inline.text.trim()
        if (text === item.inline.text) {
          return item
        }
        return { verse: item.verse, inline: { ...item.inline, text } }
      })
      const shared = placed[end]
      let proseHead: PlacedInline | undefined
      let nextCursor = end
      if (
        shared?.inline.kind === 'text' &&
        !inOtherSelahSpan(shared.inline, placed[cursor]?.inline.qsSpan)
      ) {
        const split = splitLeadingPausePunctuation(shared.inline.text)
        if (split !== null) {
          const peeled = peelPausePunctBeforeOpeningQuote(split)
          if (peeled !== null) {
            if (peeled.pausePunct !== '') {
              pauseItems.push({
                verse: shared.verse,
                inline: {
                  kind: 'text',
                  text: peeled.pausePunct,
                  classes: shared.inline.classes,
                },
              })
            }
            if (peeled.nextText.trim() !== '') {
              proseHead = {
                verse: shared.verse,
                inline: { ...shared.inline, text: peeled.nextText },
              }
            }
            nextCursor = end + 1
          } else if (leadingPausePunctuationBelongsOnPause(placed, cursor, end, split)) {
            const punctText = split.punct.trim()
            if (punctText !== '') {
              pauseItems.push({
                verse: shared.verse,
                inline: { kind: 'text', text: punctText, classes: shared.inline.classes },
              })
            }
            const rest = split.rest.trimStart()
            if (rest !== '') {
              proseHead = {
                verse: shared.verse,
                inline: { ...shared.inline, text: rest },
              }
            }
            nextCursor = end + 1
          }
        }
      }
      const pause = blockFromPlaced(pauseClasses, block.heading, [...leadingLabel, ...pauseItems])
      leadingLabel = []
      if (pause !== null) {
        blocks.push(pause)
      }
      if (proseHead !== undefined) {
        let proseEnd = nextCursor
        while (proseEnd < placed.length) {
          const next = placed[proseEnd]
          if (next !== undefined && isSelahRun(next.inline)) {
            break
          }
          proseEnd += 1
        }
        const prose = blockFromPlaced(block.classes, block.heading, [
          proseHead,
          ...placed.slice(nextCursor, proseEnd),
        ])
        if (prose !== null) {
          blocks.push(prose)
        }
        cursor = proseEnd
      } else {
        cursor = nextCursor
      }
      continue
    }
    let end = cursor + 1
    while (end < placed.length) {
      const next = placed[end]
      if (next !== undefined && isSelahRun(next.inline)) {
        break
      }
      end += 1
    }
    const proseItems = placed.slice(cursor, end)
    // Every `qr` line is right-aligned, so a verse number shares the line of the pause it opens.
    if (block.classes.includes('qr') && end < placed.length && isBareVerseLabel(proseItems)) {
      leadingLabel = proseItems
      cursor = end
      continue
    }
    const prose = blockFromPlaced(block.classes, block.heading, proseItems)
    if (prose !== null) {
      blocks.push(prose)
    }
    cursor = end
  }
  if (blocks.length === 0) {
    return [block]
  }
  return blocks
}

function joinVerseParts(parts: readonly string[]): string {
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

function classList(el: Element): string[] {
  return (el.getAttribute('class') ?? '').split(/\s+/).filter((c) => c !== '')
}

function isHeadingClass(classes: readonly string[]): boolean {
  return classes.some((c) => /^(s\d?|ms\d?|mr|r|d|qa|sp|sr)$/.test(c))
}

function isSectionHeadingClass(classes: readonly string[]): boolean {
  return classes.includes('yv-h') || classes.includes('yvh')
}

/**
 * A Psalm title (`d`). The API leaves it unmarked by `yv-h`, so Swift reads it as
 * scripture: it stays in share text and in a range that holds the verse beside it.
 */
export function isPsalmTitle(block: Block): boolean {
  return block.heading && block.classes.includes('d') && !isSectionHeadingClass(block.classes)
}

/** Per verse: share text, footnote-sheet HTML, and notes, across every fragment in order. */
export function collectVerses(blocks: readonly Block[]): Map<number, VerseInfo> {
  const fragments = new Map<number, Inline[][]>()
  // Swift's share text keeps a Psalm title on its own line: before verse 1 it
  // opens the first verse, later it closes the verse before it.
  const titles = new Map<number, { before: string[]; after: string[] }>()
  let opening: string[] = []
  let last: number | null = null
  for (const block of blocks) {
    // A title some versions number as its own verse is that verse's text.
    const numbered =
      isPsalmTitle(block) &&
      block.segments.some((segment) => segment.verse !== null && segment.verse !== last)
    if (block.heading && !numbered) {
      const text = isPsalmTitle(block) ? plainText(block) : ''
      if (text !== '' && last === null) {
        opening.push(text)
      } else if (text !== '' && last !== null) {
        titlesFor(titles, last).after.push(text)
      }
      continue
    }
    for (const segment of block.segments) {
      if (segment.verse === null) {
        continue
      }
      if (opening.length > 0) {
        titlesFor(titles, segment.verse).before.push(...opening)
        opening = []
      }
      last = segment.verse
      const list = fragments.get(segment.verse) ?? []
      list.push(segment.inlines)
      fragments.set(segment.verse, list)
    }
  }
  const verses = new Map<number, VerseInfo>()
  for (const [verse, list] of fragments) {
    const notes: string[] = []
    const texts: string[] = []
    const htmls: string[] = []
    for (const inlines of list) {
      let text = ''
      let html = ''
      for (const inline of inlines) {
        if (inline.kind === 'text') {
          text += inline.text
          html += classedSpan(inline.text, inline.classes)
        } else if (inline.kind === 'note') {
          html += `<sup class="yv:text-muted-foreground">${footnoteMarker(notes.length)}</sup>`
          notes.push(inline.html)
        }
      }
      texts.push(text.trim())
      htmls.push(html.trim())
    }
    const title = titles.get(verse)
    verses.set(verse, {
      text: [...(title?.before ?? []), joinVerseParts(texts), ...(title?.after ?? [])].join('\n'),
      html: htmls.join(' '),
      notes,
    })
  }
  return verses
}

function titlesFor(
  titles: Map<number, { before: string[]; after: string[] }>,
  verse: number,
): { before: string[]; after: string[] } {
  let entry = titles.get(verse)
  if (entry === undefined) {
    entry = { before: [], after: [] }
    titles.set(verse, entry)
  }
  return entry
}

function plainText(block: Block): string {
  const text = block.segments
    .flatMap((segment) => segment.inlines)
    .map((inline) => (inline.kind === 'text' ? inline.text : ''))
    .join('')
  return joinVerseParts([text])
}

export type NoteRun = { text: string; classes: readonly string[] }

// USFM styling arrives as classes; these tags carry it in markup instead.
const TAG_CLASS = new Map([
  ['SUP', 'sup'],
  ['B', 'bd'],
  ['STRONG', 'bd'],
  ['I', 'it'],
  ['EM', 'it'],
])

/**
 * Footnote and footnote-sheet verse HTML through the passage walker, one run list per
 * paragraph. Swift breaks a note before each `fp`.
 */
export function parseNoteHtml(html: string): NoteRun[][] {
  const { document } = parseHTML(`<!doctype html><html><body><div>${html}</div></body></html>`)
  const body = document.body
  const source = body.firstElementChild
  if (source === null) {
    return []
  }
  for (const el of Array.from(source.querySelectorAll('sup, b, strong, i, em'))) {
    const extra = TAG_CLASS.get(el.tagName.toUpperCase())
    el.setAttribute('class', [...classList(el), extra].join(' '))
  }
  let paragraph = document.createElement('div')
  body.appendChild(paragraph)
  for (const node of Array.from(source.childNodes)) {
    // SAFETY: nodeType 1 is ELEMENT_NODE.
    if (node.nodeType === 1 && classList(node as Element).includes('fp')) {
      paragraph = document.createElement('div')
      body.appendChild(paragraph)
    }
    paragraph.appendChild(node)
  }
  source.remove()

  return walk(document).flatMap((block) => {
    const runs: NoteRun[] = []
    for (const segment of block.segments) {
      for (const inline of segment.inlines) {
        if (inline.kind !== 'text') {
          continue
        }
        // linkedom splits a text node at each entity.
        const previous = runs.at(-1)
        if (previous !== undefined && previous.classes.join(' ') === inline.classes.join(' ')) {
          previous.text += inline.text
        } else {
          runs.push({ text: inline.text, classes: inline.classes })
        }
      }
    }
    const first = runs[0]
    if (first !== undefined) {
      first.text = first.text.trimStart()
    }
    const last = runs.at(-1)
    if (last !== undefined) {
      last.text = last.text.trimEnd()
    }
    const kept = runs.filter((run) => run.text !== '')
    return kept.length > 0 ? [kept] : []
  })
}

function classedSpan(text: string, all: readonly string[]): string {
  const classes = all.filter((c) => c !== 'yv-v')
  if (classes.length === 0) {
    return escapeHtml(text)
  }
  return `<span class="${classes.join(' ')}">${escapeHtml(text)}</span>`
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

// Hebrew through Arabic Extended, plus the presentation forms.
const RTL_LETTER = /[֐-ࣿיִ-﷿ﹰ-﻿]/
const LETTER = /\p{L}/gu

/**
 * The fallback for the version index's `text_direction`, while it loads or when it fails. The
 * scripture's strong letters vote: a first-letter rule flips ASV Psalm 119, whose `qc` acrostic
 * lines open with Hebrew.
 */
export function isRtlText(blocks: readonly Block[]): boolean {
  // Headings can quote another script, so only scripture votes.
  const texts: string[] = []
  for (const block of blocks) {
    if (block.heading) {
      continue
    }
    for (const segment of block.segments) {
      for (const inline of segment.inlines) {
        if (inline.kind === 'text') {
          texts.push(inline.text)
        }
      }
    }
  }
  return isRtlRuns(texts)
}

/** The same strong-letter vote over plain strings, for footnote sheets that arrive without a direction. */
export function isRtlRuns(texts: Iterable<string>): boolean {
  let rtl = 0
  let ltr = 0
  for (const text of texts) {
    for (const [letter] of text.matchAll(LETTER)) {
      if (RTL_LETTER.test(letter)) {
        rtl += 1
      } else {
        ltr += 1
      }
    }
  }
  return rtl > ltr
}
