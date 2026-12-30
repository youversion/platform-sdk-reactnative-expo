import { parsePassage } from '../parse-passage'
import { focusLineBox, focusScrollOffset, verseLineBoxes } from '../verse-line'

const TWO_VERSES =
  '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
  'In the beginning <span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>He was with God</div></div>'

function blockOf(html: string) {
  const block = parsePassage(html).blocks[0]
  if (block === undefined) {
    throw new Error('expected a block')
  }
  return block
}

const STYLED_AFTER_LABEL =
  '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
  'And he said, <span class="wj">Follow me and you will see.</span>' +
  '<span class="yv-v" v="2"></span><span class="yv-vlbl">2</span> ' +
  '<span class="add">Then</span> he left.</div></div>'

describe('verseLineBoxes', () => {
  it('uses the later verse line when the paragraph wraps', () => {
    const block = blockOf(TWO_VERSES)
    const boxes = verseLineBoxes(
      [
        { text: 'In the beginning ', y: 0, height: 32 },
        { text: 'He was with God', y: 480, height: 32 },
      ],
      block,
      false,
    )

    expect(boxes?.get(2)).toEqual({ y: 480, height: 32 })
  })

  it('covers every line a verse wraps across', () => {
    const block = blockOf(
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>In the beginning God created</div></div>',
    )
    const boxes = verseLineBoxes(
      [
        { text: 'In the beginning ', y: 10, height: 20 },
        { text: 'God created', y: 30, height: 20 },
      ],
      block,
      false,
    )

    expect(boxes?.get(1)).toEqual({ y: 10, height: 40 })
  })

  it('leaves the next verse label out when that verse starts a line', () => {
    const boxes = verseLineBoxes(
      [
        { text: '\uFFFC\u2060In the beginning ', y: 0, height: 32 },
        { text: '\uFFFC\u2060He was with God', y: 32, height: 32 },
      ],
      blockOf(TWO_VERSES),
      false,
    )

    expect(boxes?.get(1)).toEqual({ y: 0, height: 32 })
    expect(boxes?.get(2)).toEqual({ y: 32, height: 32 })
  })

  it('finds a small-caps verse by the capitals on the line', () => {
    const block = blockOf(
      '<div><div class="pc"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>Lord</div></div>',
    )
    const boxes = verseLineBoxes([{ text: 'LORD', y: 4, height: 18 }], block, true)

    expect(boxes?.get(1)).toEqual({ y: 4, height: 18 })
  })

  it('keeps a footnote from hiding the verse that follows it', () => {
    const block = blockOf(
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
        'Let Israel<span class="yv-n f"><span class="ft">Or now</span></span> say,' +
        '<span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>He was</div></div>',
    )
    const boxes = verseLineBoxes(
      [
        { text: 'Let Israel\uFFFC say,', y: 0, height: 24 },
        { text: 'He was', y: 200, height: 24 },
      ],
      block,
      false,
    )

    expect(boxes?.get(2)).toEqual({ y: 200, height: 24 })
  })

  it('keeps a verse that starts with a styled span on its own line', () => {
    const block = blockOf(STYLED_AFTER_LABEL)
    const boxes = verseLineBoxes(
      [
        { text: 'And he said, Follow me and you will see. ', y: 0, height: 20 },
        { text: 'Then he left.', y: 20, height: 20 },
      ],
      block,
      false,
    )

    expect(boxes?.get(1)).toEqual({ y: 0, height: 20 })
    expect(boxes?.get(2)).toEqual({ y: 20, height: 20 })
  })

  it('trims a leading space on the first styled run before searching', () => {
    const block = blockOf(
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
        'And he said, <span class="wj">Follow me and you will see.</span>' +
        '<span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>' +
        '<span class="add"> Then</span> he left.</div></div>',
    )
    const boxes = verseLineBoxes(
      [
        { text: 'And he said, Follow me and you will see.', y: 0, height: 20 },
        { text: 'Then he left.', y: 20, height: 20 },
      ],
      block,
      false,
    )

    expect(boxes?.get(2)).toEqual({ y: 20, height: 20 })
  })

  it('uses the opening words when a later repeat still has the leading space', () => {
    const block = blockOf(
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
        'And he said, <span class="wj">Follow me and you will see.</span>' +
        '<span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>' +
        '<span class="add"> Then</span> he said, Then he left.</div></div>',
    )
    const boxes = verseLineBoxes(
      [
        { text: 'And he said, Follow me and you will see.', y: 0, height: 20 },
        { text: 'Then he said, Then he left.', y: 20, height: 20 },
      ],
      block,
      false,
    )

    expect(boxes?.get(1)).toEqual({ y: 0, height: 20 })
    expect(boxes?.get(2)).toEqual({ y: 20, height: 20 })
  })

  it('keeps a leading space so a short word does not match the end of an earlier word', () => {
    const block = blockOf(
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
        'And <span class="wj">she answered. Follow me and you will see.</span>' +
        '<span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>' +
        '<span class="add"> he </span>left.</div></div>',
    )
    const boxes = verseLineBoxes(
      [
        { text: 'And she answered. Follow me and you will see. ', y: 0, height: 20 },
        { text: 'he left.', y: 20, height: 20 },
      ],
      block,
      false,
    )

    expect(boxes?.get(1)).toEqual({ y: 0, height: 20 })
    expect(boxes?.get(2)).toEqual({ y: 20, height: 20 })

    const leadingOnNextLine = verseLineBoxes(
      [
        { text: 'And she answered. Follow me and you will see.', y: 0, height: 20 },
        { text: ' he left.', y: 20, height: 20 },
      ],
      block,
      false,
    )

    expect(leadingOnNextLine?.get(1)).toEqual({ y: 0, height: 20 })
    expect(leadingOnNextLine?.get(2)).toEqual({ y: 20, height: 20 })
  })

  it('keeps a later run after a footnote when layout drops its leading space', () => {
    const block = blockOf(
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
        'Let Israel<span class="yv-n f"><span class="ft">Or now</span></span> say,' +
        '<span class="yv-v" v="2"></span><span class="yv-vlbl">2</span> say, again.</div></div>',
    )
    const boxes = verseLineBoxes(
      [
        { text: 'Let Israel\uFFFC', y: 0, height: 20 },
        { text: 'say,', y: 20, height: 20 },
        { text: ' say, again.', y: 40, height: 20 },
      ],
      block,
      false,
    )

    expect(boxes?.get(1)).toEqual({ y: 0, height: 40 })
    expect(boxes?.get(2)).toEqual({ y: 40, height: 20 })
  })

  it('keeps a later run that follows a divine name on the same verse', () => {
    const block = blockOf(
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
        '起初，<span class="nd">神</span>创造天地。' +
        '<span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>创造天地。</div></div>',
    )
    const boxes = verseLineBoxes(
      [
        { text: '起初，神创造天地。', y: 0, height: 20 },
        { text: '创造天地。', y: 20, height: 20 },
      ],
      block,
      false,
    )

    expect(boxes?.get(1)).toEqual({ y: 0, height: 20 })
    expect(boxes?.get(2)).toEqual({ y: 20, height: 20 })
  })

  it('does not match a quoted word in the previous verse when the leading space is kept', () => {
    const block = blockOf(
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
        'And <span class="wj">he said, “Then follow me.”</span>' +
        '<span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>' +
        '<span class="add"> Then</span> he left.</div></div>',
    )
    const boxes = verseLineBoxes(
      [
        { text: 'And he said, “Then follow me.” ', y: 0, height: 20 },
        { text: 'Then he left.', y: 20, height: 20 },
      ],
      block,
      false,
    )

    expect(boxes?.get(1)).toEqual({ y: 0, height: 20 })
    expect(boxes?.get(2)).toEqual({ y: 20, height: 20 })

    const leadingOnNextLine = verseLineBoxes(
      [
        { text: 'And he said, “Then follow me.”', y: 0, height: 20 },
        { text: ' Then he left.', y: 20, height: 20 },
      ],
      block,
      false,
    )

    expect(leadingOnNextLine?.get(1)).toEqual({ y: 0, height: 20 })
    expect(leadingOnNextLine?.get(2)).toEqual({ y: 20, height: 20 })
  })

  it('keeps a trailing space so a short word does not match inside an earlier word', () => {
    const block = blockOf(
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
        'And <span class="wj">there was light.</span>' +
        '<span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>' +
        'he <span class="wj">answered.</span></div></div>',
    )
    const boxes = verseLineBoxes(
      [
        { text: 'And there was light. ', y: 0, height: 20 },
        { text: 'he answered.', y: 20, height: 20 },
      ],
      block,
      false,
    )

    expect(boxes?.get(1)).toEqual({ y: 0, height: 20 })
    expect(boxes?.get(2)).toEqual({ y: 20, height: 20 })
  })

  it('does not match an earlier verse when a verse is only whitespace or empty', () => {
    const whitespace = blockOf(
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
        'And he said, <span class="wj">Follow me and you will see.</span>' +
        '<span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>   ' +
        '<span class="yv-v" v="3"></span><span class="yv-vlbl">3</span>He left.</div></div>',
    )
    const boxes = verseLineBoxes(
      [
        { text: 'And he said, Follow me and you will see.', y: 0, height: 20 },
        { text: 'He left.', y: 40, height: 20 },
      ],
      whitespace,
      false,
    )

    expect(boxes?.get(1)).toEqual({ y: 0, height: 20 })
    expect(boxes?.get(2)).toBeUndefined()
    expect(boxes?.get(3)).toEqual({ y: 40, height: 20 })

    const empty = blockOf(
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
        'And he said, <span class="wj">Follow me.</span>' +
        '<span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>' +
        '<span class="yv-v" v="3"></span><span class="yv-vlbl">3</span>He left.</div></div>',
    )
    const emptyBoxes = verseLineBoxes(
      [
        { text: 'And he said, Follow me.', y: 0, height: 20 },
        { text: 'He left.', y: 40, height: 20 },
      ],
      empty,
      false,
    )

    expect(emptyBoxes?.get(1)).toEqual({ y: 0, height: 20 })
    expect(emptyBoxes?.get(2)).toBeUndefined()
    expect(emptyBoxes?.get(3)).toEqual({ y: 40, height: 20 })
  })

  it('returns null when the lines do not contain the verse', () => {
    const block = blockOf(TWO_VERSES)
    expect(verseLineBoxes([{ text: 'something else', y: 0, height: 20 }], block, false)).toBeNull()
  })

  it('joins a verse that continues later in the same paragraph', () => {
    const block = blockOf(
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>Blessed</div></div>',
    )
    const boxes = verseLineBoxes(
      [
        { text: 'Blessed', y: 0, height: 20 },
        { text: 'are those', y: 20, height: 20 },
      ],
      {
        ...block,
        segments: [
          ...block.segments,
          { verse: 1, inlines: [{ kind: 'text', text: 'are those', classes: [] }] },
        ],
      },
      false,
    )

    expect(boxes?.get(1)).toEqual({ y: 0, height: 40 })
  })
})

describe('focusLineBox', () => {
  it('spans from the first requested verse to the last one in the paragraph', () => {
    const box = focusLineBox(
      new Map([
        [1, { y: 0, height: 20 }],
        [2, { y: 40, height: 20 }],
        [3, { y: 80, height: 20 }],
      ]),
      [2, 3],
    )

    expect(box).toEqual({ y: 40, height: 60 })
  })
})

describe('focusScrollOffset', () => {
  it('centers a box that fits on screen', () => {
    expect(focusScrollOffset(416, 32, 200, 16)).toBe(416 + 16 - 100)
  })

  it('pins a box taller than the screen under the top padding', () => {
    expect(focusScrollOffset(16, 800, 200, 16)).toBe(0)
  })

  it('does not scroll above the chapter', () => {
    expect(focusScrollOffset(0, 20, 200, 16)).toBe(0)
  })
})
