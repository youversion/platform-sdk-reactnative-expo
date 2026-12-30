import { highlightFills } from '../highlight-outline'
import {
  blockHighlightLines,
  lineSpan,
  probeBoundaries,
  type BlockFrame,
  type LayoutLine,
  type SegmentPaint,
} from '../highlight-runs'

function textLine(text: string, x: number, width: number, y = 0): LayoutLine {
  return { text, x, y, width, height: 30, ascender: 20, descender: -6 }
}

const frame: BlockFrame = {
  rtl: false,
  paddingStart: 0,
  paddingEnd: 0,
  originX: 0,
  firstIndent: 0,
  space: 4,
  size: 20,
  spacesLeftInRtl: true,
}

const plain: SegmentPaint = { style: null, dimmed: false, trailing: 1 }
const yellow: SegmentPaint = { style: 'yellow', dimmed: false, trailing: 1 }
const blue: SegmentPaint = { ...yellow, style: 'blue' }
const dimmedBlue: SegmentPaint = { ...blue, dimmed: true }

describe('probeBoundaries', () => {
  it('measures both ends of each highlight, but not the block ends', () => {
    expect(probeBoundaries([plain, yellow, plain, yellow])).toEqual([1, 2, 3])
    expect(probeBoundaries([yellow])).toEqual([])
  })

  it('measures only where the colour or the dimming changes', () => {
    const uniform = Array.from({ length: 20 }, () => yellow)
    expect(probeBoundaries(uniform)).toEqual([])
    expect(probeBoundaries([plain, ...uniform, plain])).toEqual([1, 21])
    expect(probeBoundaries([yellow, yellow, blue, blue, dimmedBlue])).toEqual([2, 4])
  })
})

// Android's last RTL line reports its trailing spaces on the left, like iOS.
describe.each([
  ['ios', true, 24, 24],
  ['android', false, 20, 24],
] as const)('lineSpan on %s', (_os, spacesLeftInRtl, wrappedRtlX, lastRtlX) => {
  const ltr = { ...frame, spacesLeftInRtl }
  const rtl = { ...ltr, rtl: true }

  it('ends at the last word of a wrapped LTR line', () => {
    expect(lineSpan(textLine('of the  ', 0, 48), ltr, false)).toEqual({ x: 0, width: 40 })
  })

  it('ends at the last word of a wrapped RTL line', () => {
    const span = lineSpan(textLine('of the ', 20, 44), rtl, false)
    expect(span).toEqual({ x: wrappedRtlX, width: 40 })
  })

  it('keeps both edges of a final RTL line ending in a space', () => {
    const span = lineSpan(textLine('of the ', 20, 44), rtl, true)
    expect(span).toEqual({ x: lastRtlX, width: 40 })
  })

  it('keeps the full width of a line without trailing spaces', () => {
    expect(lineSpan(textLine('service:', 0, 40), ltr, true)).toEqual({ x: 0, width: 40 })
  })
})

describe('blockHighlightLines', () => {
  it('runs a mid-line verse from its start to its last word', () => {
    const lines = [textLine('In the beginning God created ', 0, 116)]
    // Verse 1 "In the beginning " ends at 64 once its space is dropped.
    const probes = new Map([[1, [textLine('In the beginning', 0, 64)]]])
    const result = blockHighlightLines(lines, probes, [plain, yellow], frame)
    expect(result?.[0]?.runs).toEqual([
      expect.objectContaining({ style: 'yellow', minX: 68, maxX: 112, leadingFlush: false }),
    ])
  })

  it('follows a verse across lines and marks line starts flush', () => {
    const lines = [
      textLine('In the beginning God ', 0, 84),
      textLine('created the heavens ', 0, 80, 30),
      textLine('and the earth.', 0, 56, 60),
    ]
    const probes = new Map([
      [1, [textLine('In the beginning', 0, 64)]],
      [2, [textLine('In the beginning God ', 0, 84), textLine('created the heavens', 0, 76, 30)]],
    ])
    const result = blockHighlightLines(lines, probes, [plain, yellow, plain], frame)
    expect(result?.map((line) => line.runs.map((run) => [run.minX, run.maxX]))).toEqual([
      [[68, 80]],
      [[0, 76]],
      [],
    ])
    expect(result?.[1]?.runs[0]?.leadingFlush).toBe(true)
    expect(result?.[1]?.top).toBeCloseTo(30 + 22 - 19.6)
  })

  it('starts on the next line when the verse before ends a line', () => {
    const lines = [textLine('In the beginning ', 0, 68), textLine('God created', 0, 44, 30)]
    const probes = new Map([[1, [textLine('In the beginning', 0, 64)]]])
    const result = blockHighlightLines(lines, probes, [plain, yellow], frame)
    expect(result?.[0]?.runs).toEqual([])
    expect(result?.[1]?.runs[0]).toEqual(
      expect.objectContaining({ minX: 0, maxX: 44, leadingFlush: true }),
    )
  })

  it('adds the space between verses as whitespace', () => {
    const lines = [textLine('One two three', 0, 52)]
    const probes = new Map([
      [1, [textLine('One', 0, 12)]],
      [2, [textLine('One two', 0, 28)]],
    ])
    const result = blockHighlightLines(lines, probes, [yellow, blue, yellow], frame)
    expect(result?.[0]?.runs.filter((run) => run.whitespace).map((run) => run.minX)).toEqual([
      12, 28,
    ])
  })

  it('runs neighbours of one colour together, spaces included, without a probe', () => {
    const lines = [textLine('One two ', 0, 32), textLine('three', 0, 20, 30)]
    const result = blockHighlightLines(lines, new Map(), [yellow, yellow, yellow], frame)
    expect(result?.map((line) => line.runs.map((run) => [run.minX, run.maxX]))).toEqual([
      [[0, 28]],
      [[0, 20]],
    ])
  })

  it('mirrors offsets from the right edge under RTL', () => {
    const lines = [textLine('אבג דהו', 40, 60)]
    const probes = new Map([[1, [textLine('אבג', 0, 24)]]])
    const result = blockHighlightLines(lines, probes, [plain, yellow], { ...frame, rtl: true })
    expect(result?.[0]?.runs[0]).toEqual(
      expect.objectContaining({ minX: 40, maxX: 72, trailingFlush: false }),
    )
  })

  // The highlighted word ends 60 from the line's start; the paint pads 4 unless text follows sooner.
  it.each([
    ['no space', 0, 60],
    ['a narrow space', 3, 63],
    ['a wide space', 5, 64],
  ])('stops the paint before the next number after %s', (_name, space, edge) => {
    const probes = new Map([[1, [textLine('created', 0, 60)]]])
    const pathXs = (rtl: boolean): number[] => {
      const lines = [textLine('created 2 the', 0, 200)]
      const segments = [{ ...yellow, trailing: space === 0 ? 0 : 1 }, plain]
      const result = blockHighlightLines(lines, probes, segments, { ...frame, space, rtl })
      const [fill] = highlightFills([result ?? []], 0, 4, 0)
      return [...(fill?.d ?? '').matchAll(/L(-?[\d.]+) /g)].map((match) => Number(match[1]))
    }
    expect(Math.max(...pathXs(false))).toBe(edge)
    expect(Math.min(...pathXs(true))).toBe(200 - edge)
  })

  it('waits for every probe', () => {
    const lines = [textLine('One two', 0, 28)]
    expect(blockHighlightLines(lines, new Map(), [plain, yellow], frame)).toBeNull()
  })
})
