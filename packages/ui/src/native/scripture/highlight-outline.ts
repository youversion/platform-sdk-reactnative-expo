// Port of Swift's HighlightOutline (platform-sdk-swift #280): one rounded outline per
// colour that covers every highlighted run, with no gaps between lines or blocks.

export type Point = { x: number; y: number }
export type Range = { min: number; max: number }
export type Rect = { x: number; y: number; width: number; height: number }

export type HighlightRun = {
  style: string
  minX: number
  maxX: number
  leadingFlush?: boolean
  trailingFlush?: boolean
  /** Space before unhighlighted text on that side, which the padding must not cross. */
  leadingRoom?: number
  trailingRoom?: number
  whitespace?: boolean
  dimmed?: boolean
}

export type HighlightLine = {
  /** The line's typographic bounds. */
  top: number
  bottom: number
  runs: readonly HighlightRun[]
}

export type HighlightSpan = {
  minX: number
  maxX: number
  band: Range
  leadingShared: boolean
  trailingShared: boolean
  leadingFlush: boolean
  trailingFlush: boolean
  leadingRoom: number
  trailingRoom: number
  dimmed: Range[]
}

export type HighlightFill = {
  style: string
  /** SVG path data for the outline. */
  d: string
  /** Padded areas of dimmed runs, and the undimmed areas painted back over them. */
  dimmed: Rect[]
  undimmed: Rect[]
}

/** Fills that touch no other region's, and the tiles that together show them. */
export type HighlightRegion = { fills: HighlightFill[]; tiles: Rect[] }

const TOLERANCE = 0.5
// react-native-svg backs an Android view with one ARGB bitmap: 16 MiB here, against the
// ~100 MiB Android refuses to draw. The side stays within common GPU texture limits.
export const MAX_TILE_PIXELS = 2048 * 2048
export const MAX_TILE_SIDE = 4096
const DIMMED_BLEED = 1

export function span(
  minX: number,
  maxX: number,
  band: Range,
  extra: Partial<Omit<HighlightSpan, 'minX' | 'maxX' | 'band'>> = {},
): HighlightSpan {
  return {
    minX,
    maxX,
    band,
    leadingShared: false,
    trailingShared: false,
    leadingFlush: false,
    trailingFlush: false,
    leadingRoom: Infinity,
    trailingRoom: Infinity,
    dimmed: [],
    ...extra,
  }
}

/** Each line's vertical band: neighbours split their gap at the midpoint; the ends extend `outer`. */
export function bands(lines: readonly { top: number; bottom: number }[], outer: number): Range[] {
  return lines.map((line, i) => {
    const above = lines[i - 1]
    const below = lines[i + 1]
    const min = above === undefined ? line.top - outer : (above.bottom + line.top) / 2
    const max = below === undefined ? line.bottom + outer : (line.bottom + below.top) / 2
    return { min, max: Math.max(min, max) }
  })
}

/** Bands for every block; highlighted edge lines of neighbouring blocks meet at their midpoint. */
export function blockBands(
  blocks: readonly (readonly HighlightLine[])[],
  outer: number,
): Range[][] {
  const result = blocks.map((lines) => bands(lines, outer))
  for (let i = 1; i < blocks.length; i += 1) {
    const upper = blocks[i - 1]?.at(-1)
    const lower = blocks[i]?.[0]
    const upperBands = result[i - 1]
    const lowerBands = result[i]
    if (
      upper === undefined ||
      lower === undefined ||
      upperBands === undefined ||
      lowerBands === undefined ||
      upper.runs.length === 0 ||
      lower.runs.length === 0 ||
      upper.bottom > lower.top + TOLERANCE
    ) {
      continue
    }
    const meeting = (upper.bottom + lower.top) / 2
    const last = upperBands.length - 1
    const upperBand = upperBands[last]
    const lowerBand = lowerBands[0]
    if (upperBand === undefined || lowerBand === undefined) continue
    upperBands[last] = { min: upperBand.min, max: Math.max(upperBand.min, meeting) }
    lowerBands[0] = { min: Math.min(meeting, lowerBand.max), max: lowerBand.max }
  }
  return result
}

/** One filled fill per colour, in order of first appearance. */
export function highlightFills(
  blocks: readonly (readonly HighlightLine[])[],
  outer: number,
  padding: number,
  radius: number,
): HighlightFill[] {
  return fillsOf(blocks.flat(), blockBands(blocks, outer).flat(), padding, radius)
}

function fillsOf(
  lines: readonly HighlightLine[],
  lineBands: readonly Range[],
  padding: number,
  radius: number,
): HighlightFill[] {
  return spansByStyle(
    lines.map((line) => line.runs),
    lineBands,
  ).map(({ style, lines: spans }) => {
    const groups = chains(spans, padding).map(flushAligned)
    const outlines = groups.map((chain) => pathData(corners(chain, padding), radius))
    const joins = bridges(groups, padding, radius).map((points) => pathData(points, 0))
    return { style, d: [...outlines, ...joins].join(''), ...dimmedArea(groups, padding, radius) }
  })
}

/**
 * Splits the highlights where no line paints, then slices each region into tiles small enough
 * for one Android bitmap. Tiles sit on whole pixels so slices meet without a seam, and on whole
 * points where the density allows: iOS stretches a mask whose size is a fraction of a point.
 */
export function highlightRegions(
  blocks: readonly (readonly HighlightLine[])[],
  outer: number,
  padding: number,
  radius: number,
  scale: number,
): HighlightRegion[] {
  const cell = Number.isInteger(scale) ? 1 : 1 / scale
  const cellPixels = cell * scale
  const allBands = blockBands(blocks, outer).flat()
  const painted = blocks
    .flat()
    .flatMap((line, i) => {
      const band = allBands[i]
      return band === undefined || line.runs.length === 0 ? [] : [{ line, band }]
    })
    .sort((a, b) => a.band.min - b.band.min)
  const groups: { top: number; bottom: number; lines: typeof painted }[] = []
  for (const entry of painted) {
    const top = Math.floor(entry.band.min / cell)
    const bottom = Math.ceil(entry.band.max / cell)
    const group = groups.at(-1)
    // Lines close enough to share an outline stay together, and regions never overlap, or a
    // translucent colour would paint twice.
    if (group === undefined || top > group.bottom + TOLERANCE / cell) {
      groups.push({ top, bottom, lines: [entry] })
    } else {
      group.bottom = Math.max(group.bottom, bottom)
      group.lines.push(entry)
    }
  }
  return groups.flatMap(({ top, bottom, lines }) => {
    const fills = fillsOf(
      lines.map(({ line }) => line),
      lines.map(({ band }) => band),
      padding,
      radius,
    )
    if (fills.length === 0) return []
    const runs = lines.flatMap(({ line }) => line.runs)
    const left = Math.floor((Math.min(...runs.map((run) => run.minX)) - padding) / cell)
    const right = Math.ceil((Math.max(...runs.map((run) => run.maxX)) + padding) / cell)
    const tilePixels = Math.min(
      MAX_TILE_SIDE,
      MAX_TILE_PIXELS / Math.max(1, (right - left) * cellPixels),
    )
    const step = Math.max(1, Math.floor(tilePixels / cellPixels))
    const tiles: Rect[] = []
    for (let y = top; y < bottom; y += step) {
      tiles.push({
        x: left * cell,
        y: y * cell,
        width: (right - left) * cell,
        height: (Math.min(y + step, bottom) - y) * cell,
      })
    }
    return [{ fills, tiles }]
  })
}

/** Merges each line's runs into spans and groups them by colour, one entry per line. */
export function spansByStyle(
  lines: readonly (readonly HighlightRun[])[],
  lineBands: readonly Range[],
): { style: string; lines: HighlightSpan[][] }[] {
  const count = Math.min(lines.length, lineBands.length)
  const result: { style: string; lines: HighlightSpan[][] }[] = []
  for (let i = 0; i < count; i += 1) {
    const band = lineBands[i]
    if (band === undefined) continue
    for (const merged of mergedSpans(lines[i] ?? [], band)) {
      let group = result.find((entry) => entry.style === merged.style)
      if (group === undefined) {
        group = { style: merged.style, lines: Array.from({ length: count }, () => []) }
        result.push(group)
      }
      group.lines[i]?.push(merged.span)
    }
  }
  return result
}

/**
 * Groups spans on consecutive lines into chains drawn as one outline. A span continues the
 * chain above only when the two touch and neither touches another span on the other's line.
 */
export function chains(lines: readonly HighlightSpan[][], padding = 0): HighlightSpan[][] {
  const finished: HighlightSpan[][] = []
  let open: HighlightSpan[][] = []
  for (const line of lines) {
    const consumed = new Set<number>()
    const next = line.map((current) => {
      const predecessors = open.flatMap((chain, index) => {
        const tail = chain.at(-1)
        return tail !== undefined && touches(tail, current, padding) ? [index] : []
      })
      const index = predecessors[0]
      const tail = index === undefined ? undefined : open[index]?.at(-1)
      if (
        predecessors.length !== 1 ||
        index === undefined ||
        tail === undefined ||
        line.filter((other) => touches(tail, other, padding)).length !== 1
      ) {
        return [current]
      }
      consumed.add(index)
      return [...(open[index] ?? []), current]
    })
    open.forEach((chain, index) => {
      if (!consumed.has(index)) finished.push(chain)
    })
    open = next
  }
  return [...finished, ...open]
}

/** Moves a chain's flush edges to its outermost flush edge, so lines at the margin share one side. */
export function flushAligned(chain: readonly HighlightSpan[]): HighlightSpan[] {
  const leading = chain.filter((s) => s.leadingFlush).map((s) => s.minX)
  const trailing = chain.filter((s) => s.trailingFlush).map((s) => s.maxX)
  const leadingEdge = leading.length > 0 ? Math.min(...leading) : null
  const trailingEdge = trailing.length > 0 ? Math.max(...trailing) : null
  return chain.map((original) => {
    const next = { ...original, dimmed: [...original.dimmed] }
    if (next.leadingFlush && leadingEdge !== null) {
      const first = next.dimmed[0]
      if (first !== undefined && first.min <= next.minX + TOLERANCE) {
        next.dimmed[0] = { min: leadingEdge, max: first.max }
      }
      next.minX = leadingEdge
    }
    if (next.trailingFlush && trailingEdge !== null) {
      const last = next.dimmed.at(-1)
      if (last !== undefined && last.max >= next.maxX - TOLERANCE) {
        next.dimmed[next.dimmed.length - 1] = { min: last.min, max: trailingEdge }
      }
      next.maxX = trailingEdge
    }
    return next
  })
}

/** The outline's corners around a chain, clockwise from its top-right, without redundant points. */
export function corners(chain: readonly HighlightSpan[], padding: number): Point[] {
  const edges = chain.map((s) => ({ s, edge: paddedEdges(s, padding) }))
  const trailing = edges.flatMap(({ s, edge }) => [
    { x: edge.maxX, y: s.band.min },
    { x: edge.maxX, y: s.band.max },
  ])
  const leading = [...edges].reverse().flatMap(({ s, edge }) => [
    { x: edge.minX, y: s.band.max },
    { x: edge.minX, y: s.band.min },
  ])
  return simplified([...trailing, ...leading])
}

/** Square fills where a chain's last span touches another chain's first, so branches leave no notch. */
function bridges(groups: readonly HighlightSpan[][], padding: number, radius: number): Point[][] {
  const heads = groups.flatMap((chain) => (chain[0] === undefined ? [] : [chain[0]]))
  return groups.flatMap((chain) => {
    const upper = chain.at(-1)
    if (upper === undefined) return []
    return heads
      .filter((lower) => touches(upper, lower, padding))
      .map((lower) => {
        const a = paddedEdges(upper, padding)
        const b = paddedEdges(lower, padding)
        const minX = Math.max(a.minX, b.minX)
        const maxX = Math.min(a.maxX, b.maxX)
        const join = upper.band.max
        const top = Math.max(upper.band.min, join - radius)
        const bottom = Math.min(lower.band.max, join + radius)
        return [
          { x: maxX, y: top },
          { x: maxX, y: bottom },
          { x: minX, y: bottom },
          { x: minX, y: top },
        ]
      })
  })
}

// An inside corner's curve lies beside the narrower line, up to `radius` past its edge, so each
// line's outer ends reach that far; the outline itself trims the rest.
function dimmedArea(groups: readonly HighlightSpan[][], padding: number, radius: number) {
  const dimmed: Rect[] = []
  const undimmed: Rect[] = []
  for (const s of groups.flat()) {
    const edge = paddedEdges(s, padding)
    const left = edge.minX - radius
    const right = edge.maxX + radius
    const y = s.band.min
    const height = s.band.max - s.band.min
    let cursor = left
    for (const range of s.dimmed) {
      const start = range.min <= s.minX + TOLERANCE ? left : range.min
      const end = range.max >= s.maxX - TOLERANCE ? right : range.max
      if (start > cursor) undimmed.push({ x: cursor, y, width: start - cursor, height })
      dimmed.push({
        x: start - DIMMED_BLEED,
        y: y - DIMMED_BLEED,
        width: end - start + 2 * DIMMED_BLEED,
        height: height + 2 * DIMMED_BLEED,
      })
      cursor = end
    }
    if (cursor < right) undimmed.push({ x: cursor, y, width: right - cursor, height })
  }
  return { dimmed, undimmed: dimmed.length === 0 ? [] : undimmed }
}

export type RoundedCorner = {
  corner: Point
  /** Where the arc leaves the incoming edge and meets the outgoing one; equal to `corner` when sharp. */
  start: Point
  end: Point
  radius: number
  /** SVG sweep flag: 1 when the path turns clockwise at this corner. */
  sweep: 0 | 1
}

/** Each corner rounded by at most `radius`, limited to half the shorter edge beside it. */
export function roundedCorners(points: readonly Point[], radius: number): RoundedCorner[] {
  if (points.length < 3) return []
  return points.map((corner, i) => {
    const previous = points[(i + points.length - 1) % points.length] ?? corner
    const next = points[(i + 1) % points.length] ?? corner
    const r = Math.min(radius, distance(previous, corner) / 2, distance(corner, next) / 2)
    const cross =
      (corner.x - previous.x) * (next.y - corner.y) - (corner.y - previous.y) * (next.x - corner.x)
    if (r <= 0 || Math.abs(cross) < 1e-9) {
      return { corner, start: corner, end: corner, radius: 0, sweep: 0 }
    }
    // Tangent length for a corner of any angle; equals r at the right angles outlines use.
    const u = unit(previous, corner)
    const v = unit(next, corner)
    const half = Math.acos(Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y))) / 2
    const tangent = r / Math.tan(half)
    return {
      corner,
      start: { x: corner.x + u.x * tangent, y: corner.y + u.y * tangent },
      end: { x: corner.x + v.x * tangent, y: corner.y + v.y * tangent },
      radius: r,
      sweep: cross > 0 ? 1 : 0,
    }
  })
}

/** A closed SVG path through `points`, rounding each corner like CoreGraphics' `addArc(tangent1End:…)`. */
export function pathData(points: readonly Point[], radius: number): string {
  const rounded = roundedCorners(points, radius)
  const last = points.at(-1)
  const first = points[0]
  if (rounded.length === 0 || last === undefined || first === undefined) return ''
  let d = `M${num((last.x + first.x) / 2)} ${num((last.y + first.y) / 2)}`
  for (const c of rounded) {
    d += `L${num(c.start.x)} ${num(c.start.y)}`
    if (c.radius > 0) {
      d += `A${num(c.radius)} ${num(c.radius)} 0 0 ${c.sweep} ${num(c.end.x)} ${num(c.end.y)}`
    }
  }
  return `${d}Z`
}

/**
 * The rects as one path, all wound the same way, so a fill paints their union once:
 * separate translucent rects would darken where their bleed overlaps.
 */
export function rectsPath(rects: readonly Rect[]): string {
  return rects
    .map(
      ({ x, y, width, height }) =>
        `M${num(x)} ${num(y)}h${num(width)}v${num(height)}h${num(-width)}Z`,
    )
    .join('')
}

function mergedSpans(
  runs: readonly HighlightRun[],
  band: Range,
): { style: string; span: HighlightSpan }[] {
  const merged: { style: string; span: HighlightSpan }[] = []
  for (const run of resolvingWhitespace(runs)) {
    const last = merged.at(-1)
    if (last !== undefined && last.style === run.style && run.minX <= last.span.maxX + TOLERANCE) {
      if (run.maxX >= last.span.maxX) {
        last.span.maxX = run.maxX
        last.span.trailingRoom = run.trailingRoom ?? Infinity
      }
      last.span.trailingFlush = last.span.trailingFlush || (run.trailingFlush ?? false)
      if (run.dimmed === true)
        last.span.dimmed = adding({ min: run.minX, max: run.maxX }, last.span.dimmed)
      continue
    }
    merged.push({
      style: run.style,
      span: span(run.minX, run.maxX, band, {
        leadingFlush: run.leadingFlush ?? false,
        trailingFlush: run.trailingFlush ?? false,
        leadingRoom: run.leadingRoom ?? Infinity,
        trailingRoom: run.trailingRoom ?? Infinity,
        dimmed: run.dimmed === true ? [{ min: run.minX, max: run.maxX }] : [],
      }),
    })
  }
  for (let i = 1; i < merged.length; i += 1) {
    const previous = merged[i - 1]
    const current = merged[i]
    if (
      previous !== undefined &&
      current !== undefined &&
      previous.style !== current.style &&
      current.span.minX - previous.span.maxX <= TOLERANCE
    ) {
      previous.span.trailingShared = true
      current.span.leadingShared = true
    }
  }
  return merged
}

// Whitespace is painted only between two highlighted runs; between two colours (or a dimmed
// and an undimmed run) it splits at its middle.
function resolvingWhitespace(runs: readonly HighlightRun[]): HighlightRun[] {
  const groups: HighlightRun[][] = []
  for (const run of [...runs].sort((a, b) => a.minX - b.minX)) {
    const group = groups.at(-1)
    const last = group?.at(-1)
    if (run.whitespace === true && last?.whitespace === true && run.minX <= last.maxX + TOLERANCE) {
      group?.push(run)
    } else {
      groups.push([run])
    }
  }
  const result: HighlightRun[] = []
  groups.forEach((group, index) => {
    const first = group[0]
    const last = group.at(-1)
    if (first === undefined || last === undefined || first.whitespace !== true) {
      result.push(...group)
      return
    }
    const { minX } = first
    const { maxX } = last
    const before = result.at(-1)
    const previous = before !== undefined && before.maxX >= minX - TOLERANCE ? before : undefined
    const after = groups[index + 1]?.[0]
    const next = after !== undefined && after.minX <= maxX + TOLERANCE ? after : undefined
    if (previous === undefined || next === undefined) return
    const previousDimmed = previous.dimmed ?? false
    const nextDimmed = next.dimmed ?? false
    if (previous.style === next.style && previousDimmed === nextDimmed) {
      result.push({ style: previous.style, minX, maxX, dimmed: previousDimmed })
      return
    }
    const middle = (minX + maxX) / 2
    result.push({ style: previous.style, minX, maxX: middle, dimmed: previousDimmed })
    result.push({ style: next.style, minX: middle, maxX, dimmed: nextDimmed })
  })
  return result
}

function adding(range: Range, ranges: readonly Range[]): Range[] {
  const last = ranges.at(-1)
  if (last === undefined || range.min > last.max + TOLERANCE) return [...ranges, range]
  return [...ranges.slice(0, -1), { min: last.min, max: Math.max(last.max, range.max) }]
}

function paddedEdges(s: HighlightSpan, padding: number) {
  return {
    minX: s.leadingShared ? s.minX : s.minX - Math.min(padding, s.leadingRoom),
    maxX: s.trailingShared ? s.maxX : s.maxX + Math.min(padding, s.trailingRoom),
  }
}

function overlaps(a: HighlightSpan, b: HighlightSpan, padding: number): boolean {
  const left = paddedEdges(a, padding)
  const right = paddedEdges(b, padding)
  return Math.min(left.maxX, right.maxX) - Math.max(left.minX, right.minX) > TOLERANCE
}

function touches(upper: HighlightSpan, lower: HighlightSpan, padding: number): boolean {
  return Math.abs(upper.band.max - lower.band.min) <= TOLERANCE && overlaps(upper, lower, padding)
}

// Manhattan, as Swift measures; outlines only have horizontal and vertical edges.
function distance(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

function unit(from: Point, to: Point): Point {
  const length = Math.hypot(from.x - to.x, from.y - to.y)
  return length === 0
    ? { x: 0, y: 0 }
    : { x: (from.x - to.x) / length, y: (from.y - to.y) / length }
}

function isCollinear(a: Point, b: Point, c: Point): boolean {
  return (
    (Math.abs(a.x - b.x) <= TOLERANCE && Math.abs(b.x - c.x) <= TOLERANCE) ||
    (Math.abs(a.y - b.y) <= TOLERANCE && Math.abs(b.y - c.y) <= TOLERANCE)
  )
}

function simplified(points: readonly Point[]): Point[] {
  const result = [...points]
  let changed = true
  while (changed && result.length >= 3) {
    changed = false
    for (let i = 0; i < result.length; i += 1) {
      const count = result.length
      const previous = result[(i + count - 1) % count]
      const next = result[(i + 1) % count]
      const point = result[i]
      if (previous === undefined || next === undefined || point === undefined) continue
      if (distance(previous, point) <= TOLERANCE || isCollinear(previous, point, next)) {
        result.splice(i, 1)
        changed = true
        break
      }
    }
  }
  return result
}

function num(value: number): string {
  return String(Math.round(value * 100) / 100)
}
