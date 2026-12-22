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

describe('probeBoundaries', () => {
  it('measures both ends of each highlight, but not the block ends', () => {
    expect(probeBoundaries([plain, yellow, plain, yellow])).toEqual([1, 2, 3])
    expect(probeBoundaries([yellow])).toEqual([])
  })
})

describe('lineSpan', () => {
  it('drops trailing spaces on the side each platform reports them', () => {
    const line = textLine('of the ', 20, 44)
    expect(lineSpan(line, { ...frame, rtl: true })).toEqual({ x: 24, width: 40 })
    expect(lineSpan(line, { ...frame, rtl: true, spacesLeftInRtl: false })).toEqual({
      x: 20,
      width: 40,
    })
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
    const result = blockHighlightLines(lines, probes, [yellow, yellow, yellow], frame)
    expect(result?.[0]?.runs.filter((run) => run.whitespace).map((run) => run.minX)).toEqual([
      12, 28,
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

  it('waits for every probe', () => {
    const lines = [textLine('One two', 0, 28)]
    expect(blockHighlightLines(lines, new Map(), [plain, yellow], frame)).toBeNull()
  })
})
