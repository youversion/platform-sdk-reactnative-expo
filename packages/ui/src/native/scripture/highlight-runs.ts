import type { HighlightLine, HighlightRun } from './highlight-outline'

/** The fields of an `onTextLayout` line the highlight geometry reads. */
export type LayoutLine = {
  text: string
  x: number
  y: number
  width: number
  height: number
  ascender: number
  descender: number
}

/** One segment's paint: `style` is null when the verse has no highlight. */
export type SegmentPaint = {
  style: string | null
  dimmed: boolean
  /** Trailing whitespace characters, which stay unpainted unless a highlight follows. */
  trailing: number
}

export type BlockFrame = {
  rtl: boolean
  /** Paragraph padding; line x is measured inside it. */
  paddingStart: number
  paddingEnd: number
  /** Left edge of shrink-wrapped end-aligned text inside the block. */
  originX: number
  /** Width of the first line's indent view. */
  firstIndent: number
  /** Width of one space in the block's face. */
  space: number
  size: number
  /** iOS reports a wrapped RTL line's trailing spaces on its left; Android on its right. */
  spacesLeftInRtl: boolean
}

// The glyph band's ascent and descent in em, measured off Swift's serif.
export const BAND_ASCENT = 0.98
export const BAND_DESCENT = 0.26

// Both platforms centre the glyphs in a line box enlarged by lineHeight.
export function baselineOf(line: LayoutLine): number {
  return line.y + (line.height + line.ascender - Math.abs(line.descender)) / 2
}

export type GlyphBand = { top: number; bottom: number }

export type LineSpan = { x: number; width: number }

/** The line's typographic bounds, which Swift's outline bands are built from. */
export function glyphBand(line: LayoutLine, size: number): GlyphBand {
  const baseline = baselineOf(line)
  return { top: baseline - BAND_ASCENT * size, bottom: baseline + BAND_DESCENT * size }
}

function trailingSpaces(text: string): number {
  return /[ \u00a0]*$/.exec(text)?.[0].length ?? 0
}

/**
 * The line's words without the trailing spaces both platforms count in a wrapped line's
 * width, in block coordinates. Android right-aligns a last RTL line with its spaces
 * counted, so there they sit on the left, like iOS.
 */
export function lineSpan(
  line: LayoutLine,
  frame: Pick<BlockFrame, 'rtl' | 'paddingStart' | 'paddingEnd' | 'space' | 'spacesLeftInRtl'>,
  last: boolean,
): LineSpan {
  const trim = Math.min(trailingSpaces(line.text) * frame.space, line.width)
  const shift = frame.rtl && (frame.spacesLeftInRtl || last) ? trim : 0
  const x = line.x + shift + (frame.rtl ? frame.paddingEnd : frame.paddingStart)
  return { x, width: line.width - trim }
}

type PaintGroup = SegmentPaint & { start: number; end: number }

/** Highlighted segments `start..end-1`, with neighbours of one colour and dimming as one group. */
function paintGroups(segments: readonly SegmentPaint[]): PaintGroup[] {
  const groups: PaintGroup[] = []
  segments.forEach((segment, i) => {
    if (segment.style === null) return
    const last = groups.at(-1)
    if (last?.end === i && last.style === segment.style && last.dimmed === segment.dimmed) {
      last.end = i + 1
      last.trailing = segment.trailing
    } else {
      groups.push({ ...segment, start: i, end: i + 1 })
    }
  })
  return groups
}

/**
 * Segment boundaries whose x the paragraph cannot report: the start and end of every
 * group of like-painted segments, except the block's own ends. Boundary `b` is the end of segment
 * `b - 1`, measured by laying out segments `0..b-1` alone.
 */
export function probeBoundaries(segments: readonly SegmentPaint[]): number[] {
  const wanted = new Set<number>()
  for (const { start, end } of paintGroups(segments)) {
    if (start > 0) wanted.add(start)
    if (end < segments.length) wanted.add(end)
  }
  return [...wanted].sort((a, b) => a - b)
}

type Mark = { line: number; at: number }

/**
 * The block's lines with each group of like-painted segments as a run. `probes` holds the lines of
 * each prefix layout from `probeBoundaries`; `null` until every one has reported.
 */
export function blockHighlightLines(
  lines: readonly LayoutLine[],
  probes: ReadonlyMap<number, readonly LayoutLine[]>,
  segments: readonly SegmentPaint[],
  frame: BlockFrame,
): HighlightLine[] | null {
  const lastLine = lines.length - 1
  if (lastLine < 0) return null
  const spans = lines.map((line, index) => lineSpan(line, frame, index === lastLine))
  // Offsets run from each line's start edge: the left in LTR, the right in RTL.
  const contentStart = (index: number): number => (index === 0 ? frame.firstIndent : 0)
  const contentEnd = (index: number): number => spans[index]?.width ?? 0
  const toX = (index: number, at: number): number => {
    const span = spans[index]
    if (span === undefined) return 0
    return frame.originX + (frame.rtl ? span.x + span.width - at : span.x + at)
  }

  // Where segments 0..b-1 end, and whether more text follows on that line.
  const boundary = (b: number): (Mark & { more: boolean }) | null => {
    if (b === 0) return { line: 0, at: contentStart(0), more: true }
    if (b >= segments.length) return { line: lastLine, at: contentEnd(lastLine), more: false }
    const probe = probes.get(b)
    const end = probe?.at(-1)
    if (probe === undefined || end === undefined) return null
    const line = Math.min(probe.length - 1, lastLine)
    const words = end.text.trimEnd().length
    const at = Math.min(lineSpan(end, frame, true).width, contentEnd(line))
    return { line, at, more: words < (lines[line]?.text.trimEnd().length ?? 0) }
  }

  const runs: HighlightRun[][] = lines.map(() => [])
  for (const group of paintGroups(segments)) {
    const before = boundary(group.start)
    const after = boundary(group.end)
    if (before === null || after === null) return null
    const gap = (segments[group.start - 1]?.trailing ?? 0) * frame.space
    const start: Mark = before.more
      ? { line: before.line, at: before.at + (group.start === 0 ? 0 : gap) }
      : { line: Math.min(before.line + 1, lastLine), at: contentStart(before.line + 1) }
    const space = group.trailing * frame.space
    // The padding stops where the next verse's number starts (YPE-6661).
    const room = after.more && (segments[group.end]?.style ?? null) === null ? space : Infinity
    for (let line = start.line; line <= after.line; line += 1) {
      const from = line === start.line ? start.at : contentStart(line)
      const to = line === after.line ? after.at : contentEnd(line)
      if (to - from <= 0) continue
      pushRun(
        runs[line],
        from,
        to,
        group,
        frame.rtl,
        from <= contentStart(line) + 0.5,
        false,
        toX,
        line,
        line === after.line ? room : Infinity,
      )
    }
    // The space before the next verse, painted only if a highlight follows it.
    if (after.more && group.trailing > 0) {
      const to = after.at + space
      pushRun(runs[after.line], after.at, to, group, frame.rtl, false, true, toX, after.line)
    }
  }

  return lines.map((line, index) => ({ ...glyphBand(line, frame.size), runs: runs[index] ?? [] }))
}

function pushRun(
  into: HighlightRun[] | undefined,
  from: number,
  to: number,
  segment: SegmentPaint,
  rtl: boolean,
  atLineStart: boolean,
  whitespace: boolean,
  toX: (line: number, at: number) => number,
  line: number,
  room = Infinity,
): void {
  if (into === undefined || segment.style === null) return
  const a = toX(line, from)
  const b = toX(line, to)
  into.push({
    style: segment.style,
    minX: Math.min(a, b),
    maxX: Math.max(a, b),
    leadingFlush: atLineStart && !rtl,
    trailingFlush: atLineStart && rtl,
    leadingRoom: rtl ? room : Infinity,
    trailingRoom: rtl ? Infinity : room,
    whitespace,
    dimmed: segment.dimmed,
  })
}
