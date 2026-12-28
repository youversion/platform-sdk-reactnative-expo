import {
  bands,
  blockBands,
  chains,
  corners,
  flushAligned,
  highlightFills,
  highlightRegions,
  MAX_TILE_PIXELS,
  MAX_TILE_SIDE,
  pathData,
  rectsPath,
  roundedCorners,
  span,
  spansByStyle,
  type HighlightLine,
  type HighlightRun,
  type Point,
  type Rect,
} from '../highlight-outline'

const band = (min: number, max: number) => ({ min, max })

function line(top: number, runs: HighlightRun[], height = 20): HighlightLine {
  return { top, bottom: top + height, runs }
}

const yellow = (minX: number, maxX: number, extra: Partial<HighlightRun> = {}): HighlightRun => ({
  style: 'yellow',
  minX,
  maxX,
  ...extra,
})

// Flattens a rounded outline (arcs sampled) so tests can probe points like Swift's `Path.contains`.
function polygon(points: readonly Point[], radius: number): Point[] {
  return roundedCorners(points, radius).flatMap((c) => {
    if (c.radius === 0) return [c.corner]
    const center = {
      x: c.start.x + (c.end.x - c.corner.x),
      y: c.start.y + (c.end.y - c.corner.y),
    }
    const from = Math.atan2(c.start.y - center.y, c.start.x - center.x)
    let delta = Math.atan2(c.end.y - center.y, c.end.x - center.x) - from
    if (c.sweep === 1 && delta < 0) delta += 2 * Math.PI
    if (c.sweep === 0 && delta > 0) delta -= 2 * Math.PI
    return Array.from({ length: 9 }, (_, i) => ({
      x: center.x + c.radius * Math.cos(from + (delta * i) / 8),
      y: center.y + c.radius * Math.sin(from + (delta * i) / 8),
    }))
  })
}

function inside(fill: readonly Point[], p: Point): boolean {
  let hit = false
  for (let i = 0, j = fill.length - 1; i < fill.length; j = i, i += 1) {
    // SAFETY: i and j stay inside the polygon's indices.
    const a = fill[i] as Point
    // SAFETY: as above.
    const b = fill[j] as Point
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}

function inRects(rects: readonly Rect[], p: Point): boolean {
  return rects.some(
    (r) => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height,
  )
}

describe('bands', () => {
  it('pads a single line by the outer padding', () => {
    expect(bands([{ top: 10, bottom: 30 }], 4)).toEqual([band(6, 34)])
  })

  it('meets neighbouring lines at the midpoint of their gap', () => {
    expect(
      bands(
        [
          { top: 0, bottom: 20 },
          { top: 28, bottom: 48 },
          { top: 56, bottom: 76 },
        ],
        4,
      ),
    ).toEqual([band(-4, 24), band(24, 52), band(52, 80)])
  })

  it('never inverts a band when lines overlap', () => {
    const result = bands(
      [
        { top: 0, bottom: 20 },
        { top: 16, bottom: 18 },
      ],
      0,
    )
    expect(result.every((b) => b.min <= b.max)).toBe(true)
  })
})

describe('blockBands', () => {
  it('fills the gap between blocks when both edge lines are highlighted', () => {
    expect(blockBands([[line(0, [yellow(0, 10)])], [line(40, [yellow(0, 10)])]], 4)).toEqual([
      [band(-4, 30)],
      [band(30, 64)],
    ])
  })

  it('keeps the gap when an edge line is not highlighted', () => {
    expect(blockBands([[line(0, [yellow(0, 10)])], [line(40, [])]], 4)).toEqual([
      [band(-4, 24)],
      [band(36, 64)],
    ])
  })

  it('does not join blocks that overlap vertically', () => {
    expect(blockBands([[line(0, [yellow(0, 10)])], [line(10, [yellow(0, 10)])]], 4)).toEqual([
      [band(-4, 24)],
      [band(6, 34)],
    ])
  })
})

describe('spansByStyle', () => {
  it('merges touching runs of one colour', () => {
    const groups = spansByStyle([[yellow(40, 80), yellow(0, 40)]], [band(0, 20)])
    expect(groups).toEqual([{ style: 'yellow', lines: [[span(0, 80, band(0, 20))]] }])
  })

  it('shares the meeting edge of two colours', () => {
    const groups = spansByStyle(
      [[yellow(0, 40), { style: 'green', minX: 40, maxX: 80 }]],
      [band(0, 20)],
    )
    const [y, g] = groups.map((group) => group.lines[0]?.[0])
    expect(y?.trailingShared).toBe(true)
    expect(y?.leadingShared).toBe(false)
    expect(g?.leadingShared).toBe(true)
    expect(g?.trailingShared).toBe(false)
  })

  it('drops trailing whitespace before an unhighlighted run', () => {
    const groups = spansByStyle(
      [[yellow(0, 40), yellow(40, 45, { whitespace: true })]],
      [band(0, 20)],
    )
    expect(groups[0]?.lines).toEqual([[span(0, 40, band(0, 20))]])
  })

  it('paints whitespace between runs of one colour', () => {
    const groups = spansByStyle(
      [[yellow(0, 40), yellow(40, 45, { whitespace: true }), yellow(45, 80)]],
      [band(0, 20)],
    )
    expect(groups[0]?.lines).toEqual([[span(0, 80, band(0, 20))]])
  })

  it('splits whitespace between two colours at its middle', () => {
    const groups = spansByStyle(
      [
        [
          yellow(0, 40),
          yellow(40, 46, { whitespace: true }),
          { style: 'green', minX: 46, maxX: 80 },
        ],
      ],
      [band(0, 20)],
    )
    const [y, g] = groups.map((group) => group.lines[0]?.[0])
    expect(y?.maxX).toBe(43)
    expect(y?.trailingShared).toBe(true)
    expect(g?.minX).toBe(43)
    expect(g?.leadingShared).toBe(true)
  })

  it('keeps a dimmed run touching an undimmed one in the same span', () => {
    const groups = spansByStyle([[yellow(0, 40), yellow(40, 80, { dimmed: true })]], [band(0, 20)])
    expect(groups[0]?.lines).toEqual([[span(0, 80, band(0, 20), { dimmed: [band(40, 80)] })]])
  })

  it('splits whitespace between dimmed and undimmed runs at its middle', () => {
    const groups = spansByStyle(
      [[yellow(0, 40), yellow(40, 46, { whitespace: true }), yellow(46, 80, { dimmed: true })]],
      [band(0, 20)],
    )
    expect(groups[0]?.lines).toEqual([[span(0, 80, band(0, 20), { dimmed: [band(43, 80)] })]])
  })

  it('keeps whitespace between two dimmed runs dimmed', () => {
    const groups = spansByStyle(
      [
        [
          yellow(0, 40, { dimmed: true }),
          yellow(40, 46, { whitespace: true }),
          yellow(46, 80, { dimmed: true }),
        ],
      ],
      [band(0, 20)],
    )
    expect(groups[0]?.lines).toEqual([[span(0, 80, band(0, 20), { dimmed: [band(0, 80)] })]])
  })

  it('marks a right-to-left line start as trailing flush', () => {
    const groups = spansByStyle(
      [[yellow(60, 80), yellow(80, 100, { trailingFlush: true })]],
      [band(0, 20)],
    )
    expect(groups[0]?.lines[0]?.[0]?.trailingFlush).toBe(true)
    expect(groups[0]?.lines[0]?.[0]?.leadingFlush).toBe(false)
  })
})

describe('chains', () => {
  it('chains spans that overlap on consecutive lines', () => {
    const first = span(50, 100, band(0, 20))
    const second = span(0, 100, band(20, 40))
    const third = span(0, 30, band(40, 60))
    expect(chains([[first], [second], [third]])).toEqual([[first, second, third]])
  })

  it('separates spans that do not overlap', () => {
    expect(chains([[span(60, 100, band(0, 20))], [span(0, 40, band(20, 40))]])).toHaveLength(2)
  })

  it('chains spans that touch once padded', () => {
    const first = span(42, 100, band(0, 20))
    const second = span(0, 40, band(20, 40))
    expect(chains([[first], [second]], 2)).toEqual([[first, second]])
  })
})

describe('flushAligned', () => {
  it('moves leading flush edges to the leftmost', () => {
    const chain = flushAligned([
      span(30, 100, band(0, 20)),
      span(16, 100, band(20, 40), { leadingFlush: true }),
      span(32, 100, band(40, 60), { leadingFlush: true }),
    ])
    expect(chain.map((s) => s.minX)).toEqual([30, 16, 16])
  })

  it('moves trailing flush edges to the rightmost', () => {
    const chain = flushAligned([
      span(0, 70, band(0, 20)),
      span(0, 84, band(20, 40), { trailingFlush: true }),
      span(40, 68, band(40, 60), { trailingFlush: true }),
    ])
    expect(chain.map((s) => s.maxX)).toEqual([70, 84, 84])
  })

  it('carries a dimmed range that touches the moved edge', () => {
    const chain = flushAligned([
      span(16, 100, band(0, 20), { leadingFlush: true }),
      span(32, 100, band(20, 40), { leadingFlush: true, dimmed: [band(32, 60)] }),
    ])
    expect(chain.at(-1)?.dimmed).toEqual([band(16, 60)])
  })
})

describe('corners', () => {
  it('outlines a single span as its padded rectangle', () => {
    expect(corners([span(10, 50, band(0, 20))], 2)).toEqual([
      { x: 52, y: 0 },
      { x: 52, y: 20 },
      { x: 8, y: 20 },
      { x: 8, y: 0 },
    ])
  })

  it('collapses aligned edges into one side', () => {
    expect(corners([span(50, 100, band(0, 20)), span(0, 100, band(20, 40))], 0)).toEqual([
      { x: 100, y: 0 },
      { x: 100, y: 40 },
      { x: 0, y: 40 },
      { x: 0, y: 20 },
      { x: 50, y: 20 },
      { x: 50, y: 0 },
    ])
  })

  it('does not pad a shared edge', () => {
    expect(corners([span(10, 50, band(0, 20), { trailingShared: true })], 2)).toEqual([
      { x: 50, y: 0 },
      { x: 50, y: 20 },
      { x: 8, y: 20 },
      { x: 8, y: 0 },
    ])
  })
})

describe('pathData', () => {
  it('rounds every corner, including inside steps', () => {
    const outline = corners([span(0, 100, band(0, 20)), span(0, 70, band(20, 40))], 0)
    const fill = polygon(outline, 4)
    expect(inside(fill, { x: 0.5, y: 20 })).toBe(true)
    expect(inside(fill, { x: 69.5, y: 20.5 })).toBe(true)
    expect(inside(fill, { x: 90, y: 19.5 })).toBe(true)
    // Outer corner cut away; the inside step at (70, 20) is filled in.
    expect(inside(fill, { x: 0.3, y: 0.3 })).toBe(false)
    expect(inside(fill, { x: 70.5, y: 20.5 })).toBe(true)
  })

  it('keeps rounded corners on a shared edge', () => {
    const fill = polygon(corners([span(0, 50, band(0, 20), { trailingShared: true })], 0), 4)
    expect(inside(fill, { x: 49.5, y: 0.5 })).toBe(false)
    expect(inside(fill, { x: 49.5, y: 10 })).toBe(true)
  })

  it('limits the radius to half the shorter edge', () => {
    const [first] = roundedCorners(
      [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 4, y: 20 },
        { x: 0, y: 20 },
      ],
      10,
    )
    expect(first?.radius).toBe(2)
  })

  it('writes arcs that turn with the outline', () => {
    expect(
      pathData(
        [
          { x: 10, y: 0 },
          { x: 10, y: 10 },
          { x: 0, y: 10 },
          { x: 0, y: 0 },
        ],
        2,
      ),
    ).toBe('M5 0L8 0A2 2 0 0 1 10 2L10 8A2 2 0 0 1 8 10L2 10A2 2 0 0 1 0 8L0 2A2 2 0 0 1 2 0Z')
  })

  it('is empty for fewer than three corners', () => {
    expect(pathData([{ x: 0, y: 0 }], 4)).toBe('')
  })
})

describe('rectsPath', () => {
  it('draws every rect in one path, wound the same way', () => {
    const rects = [
      { x: 0, y: -1, width: 50, height: 22 },
      { x: 0.333, y: 19, width: 30, height: 22 },
    ]
    expect(rectsPath(rects)).toBe('M0 -1h50v22h-50ZM0.33 19h30v22h-30Z')
  })
})

describe('highlightFills', () => {
  it('draws a highlight that spans blocks as one fill', () => {
    const fills = highlightFills(
      [[line(0, [yellow(0, 100)])], [line(40, [yellow(20, 100)])]],
      4,
      2,
      4,
    )
    expect(fills).toHaveLength(1)
    expect(fills[0]?.d.match(/M/g)).toHaveLength(1)
  })

  it('bridges a span that branches into two on the next line', () => {
    const fills = highlightFills(
      [[line(0, [yellow(0, 100)]), line(28, [yellow(0, 40), yellow(60, 100)])]],
      4,
      2,
      4,
    )
    // Three chains (the top line and each branch) plus a bridge per branch.
    expect(fills[0]?.d.match(/M/g)).toHaveLength(5)
  })

  it('keeps one fill per colour', () => {
    const fills = highlightFills(
      [[line(0, [yellow(0, 40), { style: 'green', minX: 40, maxX: 80 }])]],
      4,
      2,
      4,
    )
    expect(fills.map((s) => s.style)).toEqual(['yellow', 'green'])
  })

  it('covers only the dimmed part of the fill', () => {
    const [fill] = highlightFills(
      [[line(0, [yellow(0, 50), yellow(50, 100, { dimmed: true })]), line(28, [yellow(0, 100)])]],
      4,
      2,
      4,
    )
    const dimmed = (p: Point): boolean =>
      inRects(fill?.dimmed ?? [], p) && !inRects(fill?.undimmed ?? [], p)
    expect(dimmed({ x: 75, y: 10 })).toBe(true)
    expect(dimmed({ x: 101, y: 10 })).toBe(true)
    expect(dimmed({ x: 75, y: -3.5 })).toBe(true)
    expect(dimmed({ x: 49, y: 10 })).toBe(false)
    expect(dimmed({ x: 75, y: 30 })).toBe(false)
  })

  it('covers the curve of an inside corner, dimmed or not', () => {
    // At 20pt: padding 4, radius 5. Both steps' curves reach past the narrower line's edge at 54.
    const [fill] = highlightFills(
      [
        [
          line(0, [yellow(0, 100, { dimmed: true })]),
          line(28, [yellow(0, 50, { dimmed: true })]),
          line(56, [yellow(0, 50)]),
          line(84, [yellow(0, 100)]),
        ],
      ],
      4,
      4,
      5,
    )
    // The bands meet at 24 and 80; each curve's middle is 5 * (1 - 1 / sqrt(2)) from both edges.
    const reach = 1.4
    const dimmedCurve = { x: 54 + reach, y: 24 + reach }
    const focusedCurve = { x: 54 + reach, y: 80 - reach }
    expect(inRects(fill?.dimmed ?? [], dimmedCurve)).toBe(true)
    expect(inRects(fill?.undimmed ?? [], dimmedCurve)).toBe(false)
    expect(inRects(fill?.undimmed ?? [], focusedCurve)).toBe(true)
  })

  it('has no dimmed area when nothing is dimmed', () => {
    const [fill] = highlightFills([[line(0, [yellow(0, 50)])]], 4, 2, 4)
    expect(fill?.dimmed).toEqual([])
    expect(fill?.undimmed).toEqual([])
  })
})

describe('highlightRegions', () => {
  const SCALE = 3
  const lines = (count: number, painted: (index: number) => boolean): HighlightLine[] =>
    Array.from({ length: count }, (_, i) => line(i * 30, painted(i) ? [yellow(0, 340)] : [], 22))

  it('draws distant highlights apart, with nothing over the blank space between', () => {
    const regions = highlightRegions([lines(300, (i) => i === 0 || i === 299)], 4, 4, 5, SCALE)
    const tiles = regions.flatMap((region) => region.tiles)
    expect(tiles).toHaveLength(2)
    expect(tiles.every((tile) => tile.height <= 32)).toBe(true)
    expect(tiles[1]?.y).toBeGreaterThan(8900)
  })

  it.each([
    ['whole points', 3, 1],
    ['whole pixels at a fractional density', 2.625, 2.625],
  ])('slices a long highlight into bounded tiles on %s', (_name, scale, grid) => {
    const [region, ...rest] = highlightRegions([lines(300, () => true)], 4, 4.3, 5, scale)
    expect(rest).toEqual([])
    const tiles = region?.tiles ?? []
    expect(tiles.length).toBeGreaterThan(1)
    tiles.forEach((tile, i) => {
      expect(tile.width * tile.height * scale * scale).toBeLessThanOrEqual(MAX_TILE_PIXELS)
      expect(tile.height * scale).toBeLessThanOrEqual(MAX_TILE_SIDE)
      for (const edge of [tile.x, tile.y, tile.width, tile.height]) {
        expect(edge * grid).toBeCloseTo(Math.round(edge * grid))
      }
      const next = tiles[i + 1]
      if (next !== undefined) expect(tile.y + tile.height).toBeCloseTo(next.y)
    })
    // The first line's band starts at -4; the last line's ends at 299 * 30 + 22 + 4.
    expect(tiles[0]?.y).toBeLessThanOrEqual(-4)
    const last = tiles.at(-1)
    expect((last?.y ?? 0) + (last?.height ?? 0)).toBeGreaterThanOrEqual(8996)
    // One outline runs through every tile, so a cut neither rounds nor breaks it.
    expect(region?.fills).toHaveLength(1)
    expect(region?.fills[0]?.d.match(/M/g)).toHaveLength(1)
  })

  it('keeps joined paragraphs in one region, however wide their margin', () => {
    const blocks = [[line(0, [yellow(0, 80)])], [line(100, [yellow(0, 90)])]]
    const [region, ...rest] = highlightRegions(blocks, 4, 4, 5, SCALE)
    expect(rest).toEqual([])
    expect(region?.tiles).toEqual([expect.objectContaining({ y: -4, height: 128 })])
  })

  it('has no regions without a highlight', () => {
    expect(highlightRegions([lines(3, () => false)], 4, 4, 5, SCALE)).toEqual([])
  })
})
