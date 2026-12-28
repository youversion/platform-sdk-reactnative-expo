import { isSpacer, parseNoteHtml, parsePassage, visibleBlocks, type Block } from '../parse-passage'
import { blocksInSpan } from '../reference-passage'
import { resolveBlock, resolveChars } from '../styles'

function lineTexts(block: Block): string[] {
  return block.segments.flatMap((segment) =>
    segment.inlines.flatMap((inline) => (inline.kind === 'text' ? [inline.text] : [])),
  )
}

/** A line's words, the edge it sits on, and the verses it belongs to. */
function lineSummary(block: Block): [string, string, readonly number[]] {
  return [lineTexts(block).join('').trim(), resolveBlock(block.classes, 16).align, block.verses]
}

function lineKinds(block: Block): string[] {
  return block.segments.flatMap((segment) => segment.inlines.map((inline) => inline.kind))
}

function words(blocks: readonly Block[]): string {
  return blocks
    .flatMap((block) => block.segments.flatMap((segment) => segment.inlines))
    .map((inline) =>
      inline.kind === 'text' ? inline.text : inline.kind === 'label' ? `[${inline.text}]` : '*',
    )
    .join('')
}

describe('visibleBlocks', () => {
  const { blocks } = parsePassage(
    '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
      'Let Israel<span class="yv-n f"><span class="ft">Or now</span></span>say, ' +
      '<span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>His love</div></div>',
  )

  it('returns the same blocks when verse numbers and notes both show', () => {
    expect(visibleBlocks(blocks, { verseNumbers: true, notes: true })).toBe(blocks)
  })

  it('drops verse numbers and keeps the footnote', () => {
    expect(words(visibleBlocks(blocks, { verseNumbers: false, notes: true }))).toBe(
      'Let Israel* say, His love',
    )
  })

  it('drops footnotes and keeps the gap between the words', () => {
    expect(words(visibleBlocks(blocks, { verseNumbers: true, notes: false }))).toBe(
      '[1]Let Israel say, [2]His love',
    )
  })

  it('drops both', () => {
    expect(words(visibleBlocks(blocks, { verseNumbers: false, notes: false }))).toBe(
      'Let Israel say, His love',
    )
  })
})

describe('parsePassage', () => {
  it('drops the chapter label block', () => {
    const html =
      '<div><div class="cl">Psalm 119</div>' +
      '<div class="q1"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>Blessed are those</div></div>'
    const { blocks } = parsePassage(html)
    expect(blocks.map((block) => block.classes)).toEqual([['q1']])
  })

  it('keeps empty and whitespace-only b blocks as unlinked no-break-space lines', () => {
    const html =
      '<div><div class="b"></div>' +
      '<div class="q1"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>Blessed is the one</div>' +
      '<div class="b"> \n </div>' +
      '<div class="q1"><span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>but whose delight</div>' +
      '<div class="p"></div></div>'
    const { blocks, verses } = parsePassage(html)
    expect(blocks.map((block) => block.classes)).toEqual([['b'], ['q1'], ['b'], ['q1']])
    for (const spacer of [blocks[0], blocks[2]]) {
      expect(spacer && lineTexts(spacer)).toEqual([' '])
      expect(spacer?.verses).toEqual([])
      expect(spacer?.segments.every((segment) => segment.verse === null)).toBe(true)
    }
    expect(verses.get(1)?.html).toBe('Blessed is the one')
  })

  it('keeps the text of a b that carries words', () => {
    const html =
      '<div><div class="q1"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>Blessed is the one</div>' +
      '<div class="b"><span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>but whose delight</div></div>'
    const { blocks, verses } = parsePassage(html)
    expect(blocks.map((block) => block.classes)).toEqual([['q1'], ['b']])
    expect(blocks[1] && lineTexts(blocks[1])).toEqual(['but whose delight'])
    expect(blocks[1]?.verses).toEqual([2])
    expect(verses.get(2)?.text).toBe('but whose delight')
  })

  it('keeps empty and whitespace-only ib blocks as unlinked no-break-space lines', () => {
    const html =
      '<div><div class="ib"></div>' +
      '<div class="ip">Intro prose.</div>' +
      '<div class="ib"> \n </div>' +
      '<div class="ib"></div>' +
      '<div class="ip">More intro.</div>' +
      '<div class="p"></div></div>'
    const { blocks } = parsePassage(html)
    expect(blocks.map((block) => block.classes)).toEqual([['ib'], ['ip'], ['ib'], ['ib'], ['ip']])
    for (const spacer of [blocks[0], blocks[2], blocks[3]]) {
      expect(spacer && lineTexts(spacer)).toEqual([' '])
      expect(spacer?.verses).toEqual([])
      expect(spacer?.segments.every((segment) => segment.verse === null)).toBe(true)
    }
  })

  it('keeps the text of an ib that carries words', () => {
    const html =
      '<div><div class="ib">A wrapped intro line that stays in normal flow.</div>' +
      '<div class="ip">Following intro prose.</div></div>'
    const { blocks } = parsePassage(html)
    expect(blocks.map((block) => block.classes)).toEqual([['ib'], ['ip']])
    expect(blocks[0] && lineTexts(blocks[0])).toEqual([
      'A wrapped intro line that stays in normal flow.',
    ])
    expect(blocks[0] && isSpacer(blocks[0])).toBe(false)
  })

  it('keeps text-bearing ie labels in order with surrounding iex prose', () => {
    const html =
      '<div><div class="ie">Author:</div>' +
      '<div class="iex">Moses wrote this.</div>' +
      '<div class="ie">Date:</div>' +
      '<div class="iex">Around 1400 BC.</div></div>'
    const { blocks } = parsePassage(html)
    expect(blocks.map((block) => [block.classes[0], lineTexts(block).join('')])).toEqual([
      ['ie', 'Author:'],
      ['iex', 'Moses wrote this.'],
      ['ie', 'Date:'],
      ['iex', 'Around 1400 BC.'],
    ])
  })

  it('drops empty and whitespace-only ie markers', () => {
    const html =
      '<div><div class="ie"></div>' +
      '<div class="iex">Visible intro.</div>' +
      '<div class="ie"> \n </div>' +
      '<div class="ip">More intro.</div></div>'
    const { blocks } = parsePassage(html)
    expect(blocks.map((block) => block.classes)).toEqual([['iex'], ['ip']])
  })

  it('keeps an intro ending title visible with nested emphasis', () => {
    const html =
      '<div><div class="imte">The <span class="it">Ending</span> <span class="bd">Title</span> ' +
      '<span class="pn">Lord</span></div>' +
      '<div class="p">Following prose.</div></div>'
    const { blocks } = parsePassage(html)
    expect(blocks.map((block) => block.classes)).toEqual([['imte'], ['p']])
    const title = blocks[0]
    if (title === undefined) {
      throw new Error('expected the intro ending title')
    }
    expect(lineTexts(title)).toEqual(['The ', 'Ending', ' ', 'Title', ' ', 'Lord'])
    expect(title.heading).toBe(false)
  })

  it('keeps an sr section reference out of the previous verse', () => {
    const html =
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>In the beginning</div>' +
      '<div class="sr">(Mark 1.1-8)</div>' +
      '<div class="p"><span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>And the earth</div></div>'
    const { blocks, verses } = parsePassage(html)
    const sectionRef = blocks.find((block) => block.classes.includes('sr'))
    if (sectionRef === undefined) {
      throw new Error('expected the sr block')
    }
    expect(sectionRef.heading).toBe(true)
    expect(lineTexts(sectionRef)).toEqual(['(Mark 1.1-8)'])
    expect(verses.get(1)?.text).toBe('In the beginning')
    expect(verses.get(2)?.text).toBe('And the earth')
  })

  it('gives words core leaves outside a verse span to the verse opened last', () => {
    // Core stops wrapping verse 1 at the span that holds the verse 2 marker.
    const html =
      '<div><div class="p"><span class="yv-v" v="1"></span>One ' +
      '<span class="wj">two <span class="yv-v" v="2"></span>three</span> four</div>' +
      '<div class="q2">five</div></div>'
    const { blocks, verses } = parsePassage(html)
    expect(blocks.map((block) => block.segments.map((segment) => segment.verse))).toEqual([
      [1, 2],
      [2],
    ])
    expect(verses.get(1)?.text).toBe('One two')
    expect(verses.get(2)?.text).toBe('three four five')
  })

  it('sets a footnote against the word before it', () => {
    const html =
      '<div><div class="q1"><span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>' +
      'Let Israel<span class="yv-n f"><span class="ft">Or Let Israel now</span></span>say,</div></div>'
    const { blocks } = parsePassage(html)
    const inlines = blocks[0]?.segments.flatMap((segment) => segment.inlines) ?? []
    const texts = inlines.flatMap((inline) => (inline.kind === 'text' ? [inline.text] : []))
    expect(texts).toEqual(['Let Israel', ' say,'])
    expect(inlines.map((inline) => inline.kind)).toEqual(['label', 'text', 'note', 'text'])
  })

  it('keeps the space between a verse-final footnote and the next verse label', () => {
    const html =
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>' +
      'In the beginning. <span class="yv-n f"><span class="ft">Or At first</span></span>' +
      '<span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>He was</div></div>'
    const { blocks } = parsePassage(html)
    const [first, second] = blocks[0]?.segments ?? []
    expect(first?.inlines.map((inline) => inline.kind)).toEqual(['label', 'text', 'note', 'text'])
    expect(first?.inlines.at(-1)).toMatchObject({ kind: 'text', text: ' ' })
    expect(second?.inlines.map((inline) => inline.kind)).toEqual(['label', 'text'])
  })

  it('reads an English passage that opens with a Hebrew acrostic line as LTR', () => {
    // ASV Psalm 119: the acrostic letter sits in a `qc` line, not a heading.
    const html =
      '<div><div class="qc">א ALEPH.</div>' +
      '<div class="q1"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>Blessed are they that are perfect in the way,</div>' +
      '<div class="q2">Who walk in the law of Jehovah.</div></div>'
    expect(parsePassage(html).rtl).toBe(false)
  })

  it('reads a Hebrew passage as RTL', () => {
    const html =
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם וְאֵת הָאָרֶץ</div></div>'
    expect(parsePassage(html).rtl).toBe(true)
  })

  it('reads an Arabic passage with a Latin note as RTL', () => {
    const html =
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>(LXX) فِي الْبَدْءِ خَلَقَ اللهُ السَّمَاوَاتِ وَالأَرْضَ</div></div>'
    expect(parsePassage(html).rtl).toBe(true)
  })

  it('puts a qs pause inside q on its own end-aligned line with the following period', () => {
    const html =
      '<div><div class="q"><span class="yv-v" v="3"></span><span class="yv-vlbl">3</span>' +
      'the Holy One from the mountain. <span class="qs">Selah</span>.</div></div>'
    const { blocks, verses } = parsePassage(html)
    expect(blocks).toHaveLength(2)
    const poetry = blocks[0]
    const pause = blocks[1]
    if (poetry === undefined || pause === undefined) {
      throw new Error('expected the poetry and the pause')
    }
    expect(lineTexts(poetry)).toEqual(['the Holy One from the mountain. '])
    expect(resolveBlock(poetry.classes, 16).align).toBe('left')
    expect(lineTexts(pause)).toEqual(['Selah', '.'])
    expect(lineKinds(pause)).toEqual(['text', 'text'])
    const pauseRun = pause.segments[0]?.inlines[0]
    expect(pauseRun).toMatchObject({ kind: 'text', text: 'Selah' })
    if (pauseRun?.kind === 'text') {
      expect(pauseRun.classes).toContain('qs')
    }
    expect(resolveBlock(pause.classes, 16).align).toBe('end')
    expect(verses.get(3)?.text).toBe('the Holy One from the mountain. Selah.')
    expect(verses.get(3)?.html).toBe(
      'the Holy One from the mountain. <span class="qs">Selah</span>.',
    )
  })

  it('drops the blank run between a final note and a qs pause', () => {
    const html =
      '<div><div class="q"><span class="yv-v" v="3"></span>the mountain.' +
      '<span class="yv-n f"><span class="ft">A note</span></span> ' +
      '<span class="qs">Selah</span></div></div>'
    const [poetry] = parsePassage(html).blocks
    if (poetry === undefined) {
      throw new Error('expected the poetry')
    }
    expect(lineKinds(poetry)).toEqual(['text', 'note'])
  })

  it('moves a period in the same text node as the following words onto the Selah pause line', () => {
    const html =
      '<div><div class="q"><span class="yv-v" v="3"></span><span class="yv-vlbl">3</span>' +
      '<span class="qs">Selah</span>. God shall send forth his lovingkindness and his truth.</div></div>'
    const { blocks, verses } = parsePassage(html)
    const pause = blocks.find((block) => block.classes.includes('qs'))
    const prose = blocks.find(
      (block) =>
        !block.classes.includes('qs') &&
        lineTexts(block).some((text) => text.startsWith('God shall')),
    )
    if (pause === undefined || prose === undefined) {
      throw new Error('expected the pause and the prose')
    }
    expect(lineTexts(pause)).toEqual(['Selah', '.'])
    expect(lineTexts(prose)).toEqual(['God shall send forth his lovingkindness and his truth.'])
    expect(verses.get(3)?.text).toBe(
      'Selah. God shall send forth his lovingkindness and his truth.',
    )
    expect(verses.get(3)?.html).toBe(
      '<span class="qs">Selah</span>. God shall send forth his lovingkindness and his truth.',
    )
  })

  it('draws Selah and a following period on the end-aligned pause line', () => {
    const html =
      '<div><div class="q"><span class="yv-v" v="3"></span><span class="qs">Selah</span>.</div></div>'
    const { blocks, verses } = parsePassage(html)
    const line = blocks[0]
    if (line === undefined) {
      throw new Error('expected the pause line')
    }
    expect(blocks).toHaveLength(1)
    expect(lineTexts(line)).toEqual(['Selah', '.'])
    expect(lineKinds(line)).toEqual(['text', 'text'])
    expect(resolveBlock(line.classes, 16).align).toBe('end')
    expect(verses.get(3)?.text).toBe('Selah.')
    expect(verses.get(3)?.html).toBe('<span class="qs">Selah</span>.')
  })

  it('draws Selah, the footnote marker, then the period on the pause line', () => {
    const html =
      '<div><div class="q"><span class="yv-v" v="3"></span><span class="qs">Selah</span>' +
      '<span class="yv-n f"><span class="ft">Hebrew Selah</span></span>.</div></div>'
    const { blocks, verses } = parsePassage(html)
    const line = blocks[0]
    if (line === undefined) {
      throw new Error('expected the pause line')
    }
    expect(blocks).toHaveLength(1)
    expect(lineKinds(line)).toEqual(['text', 'note', 'text'])
    expect(lineTexts(line)).toEqual(['Selah', '.'])
    expect(resolveBlock(line.classes, 16).align).toBe('end')
    const notesOff = {
      ...line,
      segments: line.segments.map((segment) => ({
        ...segment,
        inlines: segment.inlines.filter((inline) => inline.kind !== 'note'),
      })),
    }
    expect(lineKinds(notesOff)).toEqual(['text', 'text'])
    expect(lineTexts(notesOff)).toEqual(['Selah', '.'])
    expect(verses.get(3)?.text).toBe('Selah.')
    expect(verses.get(3)?.html).toBe(
      '<span class="qs">Selah</span><sup class="yv:text-muted-foreground">a</sup>.',
    )
  })

  it('draws an exclamation mark on the Selah pause line', () => {
    const html =
      '<div><div class="q"><span class="yv-v" v="3"></span><span class="qs">Selah</span>!</div></div>'
    const { blocks, verses } = parsePassage(html)
    const line = blocks[0]
    if (line === undefined) {
      throw new Error('expected the pause line')
    }
    expect(blocks).toHaveLength(1)
    expect(lineTexts(line)).toEqual(['Selah', '!'])
    expect(resolveBlock(line.classes, 16).align).toBe('end')
    expect(verses.get(3)?.text).toBe('Selah!')
    expect(verses.get(3)?.html).toBe('<span class="qs">Selah</span>!')
  })

  it('keeps an exclamation mark against a qs pause in the shared text', () => {
    const html =
      '<div><div class="q"><span class="yv-v" v="3"></span><span class="qs">Selah</span>!</div></div>'
    const { blocks, verses } = parsePassage(html)
    const verse = verses.get(3)
    expect(blocks.map(lineTexts)).toEqual([['Selah', '!']])
    expect(verse?.text).toBe('Selah!')
    expect(verse?.html).toBe('<span class="qs">Selah</span>!')
  })

  it('keeps a semicolon against a qs pause in the shared text', () => {
    const html =
      '<div><div class="q"><span class="yv-v" v="3"></span><span class="qs">Selah</span>;</div></div>'
    const { blocks, verses } = parsePassage(html)
    const verse = verses.get(3)
    expect(blocks.map(lineTexts)).toEqual([['Selah', ';']])
    expect(verse?.text).toBe('Selah;')
    expect(verse?.html).toBe('<span class="qs">Selah</span>;')
  })

  it.each([
    [',', ['Selah', ',']],
    [':', ['Selah', ':']],
    [')', ['Selah', ')']],
    ['”', ['Selah', '”']],
    ['.”', ['Selah', '.”']],
    ['.&#8221;', ['Selah', '.', '”']],
    ['<span class="add">.</span>”', ['Selah', '.', '”']],
  ])('keeps %s after a qs pause on the pause line', (tail, expected) => {
    const html = `<div><div class="q"><span class="yv-v" v="3"></span><span class="qs">Selah</span>${tail}</div></div>`
    const { blocks, verses } = parsePassage(html)
    expect(blocks.map(lineTexts)).toEqual([expected])
    expect(verses.get(3)?.text).toBe(expected.join(''))
  })

  it('keeps a split closing quote after the footnote marker on the pause line', () => {
    const html =
      '<div><div class="q"><span class="yv-v" v="3"></span><span class="qs">Selah</span>' +
      '<span class="yv-n f"><span class="ft">Hebrew Selah</span></span>.&#8221;</div></div>'
    const { blocks } = parsePassage(html)
    const line = blocks[0]
    if (line === undefined) {
      throw new Error('expected the pause line')
    }
    expect(blocks).toHaveLength(1)
    expect(lineKinds(line)).toEqual(['text', 'note', 'text', 'text'])
    expect(lineTexts(line)).toEqual(['Selah', '.', '”'])
  })

  it('leaves an opening quote with the words that follow a qs pause', () => {
    const html =
      '<div><div class="q"><span class="yv-v" v="3"></span><span class="qs">Selah</span>' +
      ' “<span class="add">Next</span></div></div>'
    const { blocks } = parsePassage(html)
    expect(blocks.map(lineTexts)).toEqual([['Selah'], [' “', 'Next']])
  })

  it.each([
    [' "<span class="add">Next</span>', ' "Next'],
    [' &quot;<span class="add">Next</span>', ' "Next'],
    [` '<span class="add">Next</span>`, ` 'Next`],
  ])('leaves the straight quote in %s with the words after a qs pause', (tail, nextLine) => {
    const html = `<div><div class="q"><span class="yv-v" v="3"></span><span class="qs">Selah</span>${tail}</div></div>`
    const { blocks } = parsePassage(html)
    expect(blocks.map((block) => lineTexts(block).join(''))).toEqual(['Selah', nextLine])
  })

  it.each([
    [' "Next words"', ' "Next words"'],
    [' &quot;Next words&quot;', ' "Next words"'],
    [` 'Next words'`, ` 'Next words'`],
  ])(
    'leaves a shared-node opening quote in %s with the words after a qs pause',
    (tail, nextLine) => {
      const html = `<div><div class="q"><span class="yv-v" v="3"></span><span class="qs">Selah</span>${tail}</div></div>`
      const { blocks } = parsePassage(html)
      expect(blocks.map((block) => lineTexts(block).join(''))).toEqual(['Selah', nextLine])
    },
  )

  it.each([
    ['. "Next words"', 'Selah.', ' "Next words"'],
    // linkedom splits on &quot;, so the opening quote is its own run after `. `.
    ['. &quot;Next words&quot;', 'Selah.', '"Next words"'],
    [`. 'Next words'`, 'Selah.', ` 'Next words'`],
  ])(
    'keeps the period on the pause and leaves the opening quote in %s with the following words',
    (tail, pauseLine, nextLine) => {
      const html = `<div><div class="q"><span class="yv-v" v="3"></span><span class="qs">Selah</span>${tail}</div></div>`
      const { blocks } = parsePassage(html)
      expect(blocks.map((block) => lineTexts(block).join(''))).toEqual([pauseLine, nextLine])
    },
  )

  it.each([
    ['"', ['Selah', '"']],
    ['."', ['Selah', '."']],
    ['.&quot;', ['Selah', '.', '"']],
    ['"<span class="add">Next</span>', ['Selah', '"']],
  ])('keeps the closing straight quote in %s on the pause line', (tail, expected) => {
    const html = `<div><div class="q"><span class="yv-v" v="3"></span><span class="qs">Selah</span>${tail}</div></div>`
    const { blocks } = parsePassage(html)
    expect(blocks[0] && lineTexts(blocks[0])).toEqual(expected)
  })

  it('leaves punctuation joined to words on the line after a qs pause', () => {
    const html =
      '<div><div class="q"><span class="yv-v" v="3"></span><span class="qs">Selah</span>; and more</div></div>'
    const { blocks } = parsePassage(html)
    expect(blocks.map(lineTexts)).toEqual([['Selah'], ['; and more']])
  })

  it('keeps a span-wrapped period against a qs pause in the footnote html', () => {
    const html =
      '<div><div class="q"><span class="yv-v" v="3"></span><span class="qs">Selah</span>' +
      '<span class="add">.</span></div></div>'
    const { blocks, verses } = parsePassage(html)
    const verse = verses.get(3)
    expect(blocks.map(lineTexts)).toEqual([['Selah', '.']])
    expect(verse?.text).toBe('Selah.')
    expect(verse?.html).toBe('<span class="qs">Selah</span><span class="add">.</span>')
  })

  it('keeps a period that is inside the qs span on the pause line', () => {
    const html =
      '<div><div class="q"><span class="yv-v" v="9"></span><span class="qs">Selah.</span></div></div>'
    const { blocks } = parsePassage(html)
    const line = blocks[0]
    if (line === undefined) {
      throw new Error('expected the pause line')
    }
    expect(blocks).toHaveLength(1)
    expect(lineTexts(line)).toEqual(['Selah.'])
    expect(resolveBlock(line.classes, 16).align).toBe('end')
  })

  it('puts a qs pause inside q4 on its own end-aligned line', () => {
    const html =
      '<div><div class="q4"><span class="yv-v" v="3"></span> <span class="qs">Pausa</span></div></div>'
    const { blocks } = parsePassage(html)
    const line = blocks[0]
    if (line === undefined) {
      throw new Error('expected the pause line')
    }
    expect(blocks).toHaveLength(1)
    expect(lineTexts(line)).toEqual(['Pausa'])
    expect(line.classes).toContain('q4')
    expect(resolveBlock(line.classes, 16).align).toBe('end')
  })

  it('splits sibling qs spans inside qr onto separate right-aligned lines', () => {
    const html =
      '<div><div class="qr"><span class="yv-v" v="16"></span>' +
      '<span class="qs">Higgaion</span><span class="qs">Selah</span></div></div>'
    const { blocks } = parsePassage(html)
    expect(blocks.map(lineSummary)).toEqual([
      ['Higgaion', 'right', [16]],
      ['Selah', 'right', [16]],
    ])
    expect(blocks.map((block) => block.classes)).toEqual([['qr'], ['qr']])
  })

  it.each([
    ['one pause', '<span class="qs">Selah</span>', ['[16]Selah']],
    [
      'sibling pauses',
      '<span class="qs">Higgaion</span><span class="qs">Selah</span>',
      ['[16]Higgaion', 'Selah'],
    ],
    ['words first', 'Words. <span class="qs">Selah</span>', ['[16]Words. ', 'Selah']],
  ])('keeps the verse number beside what it opens inside qr: %s', (_name, body, expected) => {
    const html =
      '<div><div class="qr"><span class="yv-v" v="16"></span>' +
      `<span class="yv-vlbl">16</span>${body}</div></div>`
    const { blocks } = parsePassage(html)
    expect(blocks.map((block) => words([block]))).toEqual(expected)
    expect(blocks.map((block) => block.classes)).toEqual(expected.map(() => ['qr']))
  })

  it('leaves a qs pause inside qr on that right-aligned line', () => {
    const html =
      '<div><div class="qr"><span class="qs">Pause in his presence</span>' +
      '<span class="yv-n f"><span class="ft">Or Selah</span></span></div></div>'
    const { blocks } = parsePassage(html)
    const line = blocks[0]
    if (line === undefined) {
      throw new Error('expected the reference line')
    }
    expect(blocks).toHaveLength(1)
    expect(line.classes).toEqual(['qr'])
    expect(lineTexts(line)).toEqual(['Pause in his presence'])
    expect(lineKinds(line)).toEqual(['text', 'note'])
    expect(resolveBlock(line.classes, 16).align).toBe('right')
  })

  it('keeps a footnote marker on the same line as the qs pause', () => {
    const html =
      '<div><div class="q4"><span class="yv-v" v="3"></span><span class="qs">Pausa</span>' +
      '<span class="yv-n f"><span class="ft">Musical pause</span></span></div></div>'
    const { blocks } = parsePassage(html)
    const line = blocks[0]
    if (line === undefined) {
      throw new Error('expected the pause line')
    }
    expect(blocks).toHaveLength(1)
    expect(lineTexts(line)).toEqual(['Pausa'])
    expect(lineKinds(line)).toEqual(['text', 'note'])
    expect(resolveBlock(line.classes, 16).align).toBe('end')
  })

  it('draws a standalone qs on its own italic trailing line', () => {
    const html =
      '<div><div class="q1"><span class="yv-v" v="3"></span>from the mountain. ' +
      '<span class="qs">Selah</span></div></div>'
    const { blocks } = parsePassage(html)
    expect(blocks.map((block) => lineTexts(block).join(''))).toEqual([
      'from the mountain. ',
      'Selah',
    ])
    const pause = blocks[1]
    if (pause === undefined) {
      throw new Error('expected the standalone pause')
    }
    expect(pause.classes).toEqual(['q1', 'qs'])
    expect(resolveBlock(pause.classes, 16).align).toBe('end')
    expect(pause.verses).toEqual([3])
    for (const inline of pause.segments.flatMap((segment) => segment.inlines)) {
      if (inline.kind === 'text') {
        expect(resolveChars(inline.classes).italic).toBe(true)
      }
    }
  })

  it('keeps punctuation that opens a sibling qs on that pause line', () => {
    const html =
      '<div><div class="q1"><span class="yv-v" v="16"></span>' +
      '<span class="qs">Higgaion</span><span class="qs">—Selah</span></div></div>'
    const { blocks } = parsePassage(html)
    expect(blocks.map(lineSummary)).toEqual([
      ['Higgaion', 'end', [16]],
      ['—Selah', 'end', [16]],
    ])
  })

  it('keeps adjacent sibling qs spans on separate lines', () => {
    const html =
      '<div><div class="q1"><span class="yv-v" v="16"></span>Verse text. ' +
      '<span class="qs">Higgaion</span> <span class="qs">Selah</span> Continuation.</div></div>'
    const { blocks, verses } = parsePassage(html)
    expect(blocks.map((block) => lineTexts(block).join('').trim())).toEqual([
      'Verse text.',
      'Higgaion',
      'Selah',
      'Continuation.',
    ])
    expect(blocks.filter((block) => block.classes.includes('qs'))).toHaveLength(2)
    for (const pause of blocks.filter((block) => block.classes.includes('qs'))) {
      expect(resolveBlock(pause.classes, 16).align).toBe('end')
      expect(pause.classes).toContain('q1')
      expect(pause.verses).toEqual([16])
    }
    expect(verses.get(16)?.text).toBe('Verse text. Higgaion Selah Continuation.')
  })

  it('keeps nested markup and entities inside one qs on the same line', () => {
    const nested = parsePassage(
      '<div><div class="q1"><span class="yv-v" v="1"></span>' +
        '<span class="qs">Hig<span class="it">gaion</span></span></div></div>',
    ).blocks
    expect(nested.map((block) => lineTexts(block).join(''))).toEqual(['Higgaion'])
    const entity = parsePassage(
      '<div><div class="q1"><span class="yv-v" v="1"></span>' +
        '<span class="qs">Hig&#8209;gaion</span></div></div>',
    ).blocks
    expect(entity.map((block) => lineTexts(block).join(''))).toEqual(['Hig\u2011gaion'])
  })

  it('keeps a preceding note with the prose and an attached note on the qs line', () => {
    const html =
      '<div><div class="q1"><span class="yv-v" v="16"></span>Verse text.' +
      '<span class="yv-n f"><span class="ft">Before</span></span>' +
      '<span class="qs">Higgaion</span><span class="yv-n f"><span class="ft">On Higgaion</span></span>' +
      '<span class="qs">Selah</span></div></div>'
    const { blocks } = parsePassage(html)
    expect(blocks.map(lineKinds)).toEqual([['text', 'note'], ['text', 'note'], ['text']])
    expect(blocks.map((block) => lineTexts(block).join('').trim())).toEqual([
      'Verse text.',
      'Higgaion',
      'Selah',
    ])
    const shown = visibleBlocks(blocks, { verseNumbers: true, notes: true })
    const hidden = visibleBlocks(blocks, { verseNumbers: true, notes: false })
    expect(shown.map(lineKinds)).toEqual([['text', 'note'], ['text', 'note'], ['text']])
    expect(hidden.map(lineKinds)).toEqual([['text'], ['text'], ['text']])
    expect(hidden.map((block) => lineTexts(block).join('').trim())).toEqual([
      'Verse text.',
      'Higgaion',
      'Selah',
    ])
  })

  it('skips empty qs spans and keeps selected text across a verse boundary', () => {
    const html =
      '<div><div class="q1"><span class="yv-v" v="1"></span>First verse.' +
      '<span class="qs"></span><span class="qs">Higgaion</span></div>' +
      '<div class="q1"><span class="yv-v" v="2"></span>Second verse.' +
      '<span class="qs">Selah</span></div></div>'
    const { blocks } = parsePassage(html)
    expect(blocks.map((block) => [lineTexts(block).join('').trim(), block.verses])).toEqual([
      ['First verse.', [1]],
      ['Higgaion', [1]],
      ['Second verse.', [2]],
      ['Selah', [2]],
    ])
    const selected = blocksInSpan(
      blocks,
      { book: 'PSA', chapter: '9', verses: { start: 2, end: 2 } },
      true,
    )
    expect(selected.map((block) => lineTexts(block).join('').trim())).toEqual([
      'Second verse.',
      'Selah',
    ])
  })

  // Swift's fixtures: the two directions touch, or only a note sits between them.
  it.each([
    ['nothing', '', 0],
    ['a hidden cross-reference', '<span class="yv-n x">Ignored cross-reference</span>', 0],
    ['a footnote', '<span class="yv-n f"><span class="ft">Musical direction</span></span>', 1],
  ])('keeps sibling qs spans with %s between them on separate lines', (_name, separator, notes) => {
    const html =
      '<div><div class="q1"><span class="yv-v" v="16"></span>Verse text.' +
      `<span class="qs">Higgaion</span>${separator}<span class="qs">Selah</span>` +
      'Continuation.</div></div>'
    const { blocks } = parsePassage(html)
    for (const showNotes of [true, false]) {
      const shown = visibleBlocks(blocks, { verseNumbers: true, notes: showNotes })
      expect(shown.map(lineSummary)).toEqual([
        ['Verse text.', 'left', [16]],
        ['Higgaion', 'end', [16]],
        ['Selah', 'end', [16]],
        ['Continuation.', 'left', [16]],
      ])
      const noteCount = shown.flatMap(lineKinds).filter((kind) => kind === 'note').length
      expect(noteCount).toBe(showNotes ? notes : 0)
    }
    const pauses = blocks.filter((block) => block.classes.includes('qs'))
    expect(pauses.map((pause) => pause.classes)).toEqual([
      ['q1', 'qs'],
      ['q1', 'qs'],
    ])
    const poetry = resolveBlock(['q1'], 16)
    for (const pause of pauses) {
      expect(resolveBlock(pause.classes, 16)).toMatchObject({
        headIndent: poetry.headIndent,
        firstIndent: poetry.firstIndent,
        top: poetry.top,
        bottom: poetry.bottom,
      })
      for (const inline of pause.segments.flatMap((segment) => segment.inlines)) {
        if (inline.kind === 'text') {
          expect(resolveChars(inline.classes).italic).toBe(true)
        }
      }
    }
    expect(words(blocks)).not.toContain('Ignored cross-reference')
  })

  it.each([
    ['q1', ['q1', 'qs'], 'end'],
    ['qr', ['qr'], 'right'],
  ])(
    'keeps a qs alone in a %s paragraph on a trailing line with the verse before it',
    (name, classes, align) => {
      const html =
        '<div><div class="q1"><span class="yv-v" v="17"></span>Verse text.</div>' +
        `<div class="${name}"><span class="qs">higgajon, sela</span></div></div>`
      const { blocks, verses } = parsePassage(html)
      expect(blocks.map(lineSummary)).toEqual([
        ['Verse text.', 'left', [17]],
        ['higgajon, sela', align, [17]],
      ])
      expect(blocks[1]?.classes).toEqual(classes)
      expect(verses.get(17)?.text).toBe('Verse text. higgajon, sela')
    },
  )

  it.each(['', 'Verse text.'])(
    'keeps each verse of a qs that runs over a verse boundary after "%s"',
    (prefix) => {
      const html =
        `<div><div class="q1"><span class="yv-v" v="1"></span>${prefix}` +
        '<span class="qs">First direction<span class="yv-v" v="2"></span>Second direction</span>' +
        'Following verse two.</div></div>'
      const { blocks } = parsePassage(html)
      const opening = prefix === '' ? [] : [[prefix, 'left', [1]]]
      expect(blocks.map(lineSummary)).toEqual([
        ...opening,
        ['First directionSecond direction', 'end', [1, 2]],
        ['Following verse two.', 'left', [2]],
      ])
      const only = (verse: number): readonly Block[] =>
        blocksInSpan(
          blocks,
          { book: 'PSA', chapter: '9', verses: { start: verse, end: verse } },
          true,
        )
      expect(only(1).map(lineSummary)).toEqual([...opening, ['First direction', 'end', [1]]])
      expect(only(2).map(lineSummary)).toEqual([
        ['Second direction', 'end', [2]],
        ['Following verse two.', 'left', [2]],
      ])
    },
  )

  it.each([true, false])(
    'keeps a note-only qs off the following prose with notes %s',
    (notes) => {
      const html =
        '<div><div class="q1"><span class="yv-v" v="1"></span>' +
        '<span class="qs"><span class="yv-n f"><span class="ft">Only note</span></span></span>' +
        'Following prose</div></div>'
      const { blocks } = parsePassage(html)
      const shown = visibleBlocks(blocks, { verseNumbers: true, notes })
      const prose = shown.at(-1)
      if (prose === undefined) {
        throw new Error('expected the following prose')
      }
      expect(lineTexts(prose).join('')).toBe('Following prose')
      expect(resolveBlock(prose.classes, 16).align).toBe('left')
      expect(lineKinds(prose)).toEqual(['text'])
      if (notes) {
        expect(shown).toHaveLength(2)
        const direction = shown[0]
        if (direction === undefined) {
          throw new Error('expected the note-only pause')
        }
        expect(resolveBlock(direction.classes, 16).align).toBe('end')
        expect(lineKinds(direction)).toEqual(['note'])
        expect(direction.classes).toContain('qs')
      } else {
        expect(shown).toHaveLength(1)
        expect(shown.flatMap(lineKinds)).toEqual(['text'])
      }
    },
  )

  it('drops an out-of-range qs and keeps the selected prose, its note, and the selected qs', () => {
    const html =
      '<div><div class="q1"><span class="yv-v" v="1"></span>Selected prose' +
      '<span class="yv-n f"><span class="ft">Selected note</span></span>' +
      '<span class="yv-v" v="2"></span><span class="qs">Excluded direction</span>' +
      '<span class="yv-v" v="1"></span><span class="qs">Selected direction</span></div></div>'
    const selected = blocksInSpan(
      parsePassage(html).blocks,
      { book: 'PSA', chapter: '9', verses: { start: 1, end: 1 } },
      true,
    )
    expect(selected.map(lineSummary)).toEqual([
      ['Selected prose', 'left', [1]],
      ['Selected direction', 'end', [1]],
    ])
    expect(selected.map(lineKinds)).toEqual([['text', 'note'], ['text']])
    const hidden = visibleBlocks(selected, { verseNumbers: true, notes: false })
    expect(hidden.map(lineKinds)).toEqual([['text'], ['text']])
  })
})

describe('parseNoteHtml', () => {
  it('keeps the USFM classes on each run, as the passage does', () => {
    expect(
      parseNoteHtml(
        '<span class="fr">1:16 </span><span class="ft">The Greek word for </span><span class="fqa">brothers and sisters</span>',
      ),
    ).toEqual([
      [
        { text: '1:16 ', classes: ['fr'] },
        { text: 'The Greek word for ', classes: ['ft'] },
        { text: 'brothers and sisters', classes: ['fqa'] },
      ],
    ])
  })

  it('starts a new paragraph at an fp span', () => {
    expect(
      parseNoteHtml(
        '<span class="ft">First paragraph.</span><span class="fp"><span class="fk">Keyword</span> text.</span>',
      ),
    ).toEqual([
      [{ text: 'First paragraph.', classes: ['ft'] }],
      [
        { text: 'Keyword', classes: ['fp', 'fk'] },
        { text: ' text.', classes: ['fp'] },
      ],
    ])
  })

  it('maps sup, b, and i tags onto their USFM classes and decodes entities', () => {
    expect(parseNoteHtml('&ldquo;Or&rdquo; <b>bold</b> <i>it</i><sup>a</sup>')).toEqual([
      [
        { text: '\u201COr\u201D ', classes: [] },
        { text: 'bold', classes: ['bd'] },
        { text: ' ', classes: [] },
        { text: 'it', classes: ['it'] },
        { text: 'a', classes: ['sup'] },
      ],
    ])
  })

  it('returns no paragraphs for empty html', () => {
    expect(parseNoteHtml('')).toEqual([])
    expect(parseNoteHtml('   ')).toEqual([])
  })
})

describe('collectVerses', () => {
  it('shares a Psalm title with the verse around it, and leaves section headings out', () => {
    const { verses } = parsePassage(
      '<div><div class="d">A psalm of David.</div>' +
        '<div class="s1 yv-h">Trust</div>' +
        '<div class="q1"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>LORD, how many</div>' +
        '<div class="q1"><span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>Many are saying</div>' +
        '<div class="d">For the director.</div></div>',
    )
    expect(verses.get(1)?.text).toBe('A psalm of David.\nLORD, how many')
    expect(verses.get(2)?.text).toBe('Many are saying\nFor the director.')
    expect(verses.get(1)?.html).toBe('LORD, how many')
  })

  it('gives a numbered Psalm title to its own verse, not the next one', () => {
    const { verses } = parsePassage(
      '<div><div class="d"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>A prayer of Habakkuk.</div>' +
        '<div class="q1"><span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>LORD, I have heard</div></div>',
    )
    expect(verses.get(1)?.text).toBe('A prayer of Habakkuk.')
    expect(verses.get(2)?.text).toBe('LORD, I have heard')
  })

  it('keeps the character classes in the footnote-sheet verse html', () => {
    const html =
      '<div><div class="p"><span class="yv-v" v="5"></span><span class="yv-vlbl">5</span>' +
      'He said, <span class="wj">Truly</span><span class="yv-n f"><span class="ft">Or</span></span></div></div>'
    const verse = parsePassage(html).verses.get(5)
    expect(verse?.html).toBe(
      'He said, <span class="wj">Truly</span><sup class="yv:text-muted-foreground">a</sup>',
    )
    expect(parseNoteHtml(verse?.html ?? '')).toEqual([
      [
        { text: 'He said, ', classes: [] },
        { text: 'Truly', classes: ['wj'] },
        { text: 'a', classes: ['yv:text-muted-foreground', 'sup'] },
      ],
    ])
  })
})

describe('parsePassage tables', () => {
  // Shaped like NIV Ezra 2: a verse marker opens the first cell, the count cell has
  // none, a row is short, and a cell carries a footnote.
  const html =
    '<div><div class="p"><span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>The list:</div>' +
    '<table><tr><td><span class="yv-v" v="3"></span><span class="yv-vlbl">3</span>the descendants of Parosh </td><td>2,172</td></tr>' +
    '<tr><td><span class="yv-v" v="4"></span><span class="yv-vlbl">4</span>of Shephatiah</td></tr>' +
    '<tr><td><span class="yv-v" v="5"></span><span class="yv-vlbl">5</span>of Arah<span class="yv-n f"><span class="ft">Or Arab</span></span></td><td>775</td></tr></table>' +
    '<div class="p"><span class="yv-v" v="6"></span><span class="yv-vlbl">6</span>After</div></div>'
  const { blocks } = parsePassage(html)

  it('makes each cell a block with its row and column', () => {
    expect(blocks.map((block) => block.table ?? null)).toEqual([
      null,
      { id: 0, row: 0, col: 0, columns: 2 },
      { id: 0, row: 0, col: 1, columns: 2 },
      { id: 0, row: 1, col: 0, columns: 2 },
      { id: 0, row: 2, col: 0, columns: 2 },
      { id: 0, row: 2, col: 1, columns: 2 },
      null,
    ])
  })

  it('keeps verse labels and trims cell edges', () => {
    expect(words(blocks.slice(1, 3))).toBe('[3]the descendants of Parosh2,172')
    // A count cell has no marker of its own; it carries the row's verse.
    expect(blocks[2]?.verses).toEqual([3])
  })

  it('parses a footnote inside a cell', () => {
    expect(blocks[4] && lineKinds(blocks[4])).toEqual(['label', 'text', 'note'])
    expect(blocks[4]?.verses).toEqual([5])
    expect(blocks[5]?.verses).toEqual([5])
    expect(blocks[6]?.verses).toEqual([6])
  })

  it('keeps a mid-cell footnote against its word, with the text after it', () => {
    // NIV Ezra 2:25.
    const cell = parsePassage(
      '<div><table><tr><td><span class="yv-v" v="25"></span><span class="yv-vlbl">25</span>of Kiriath Jearim,' +
        '<span class="yv-n f"><span class="fr">2:25 </span><span class="ft">Hebrew </span></span> Kephirah</td>' +
        '<td>743</td></tr></table></div>',
    ).blocks
    expect(cell[0] && lineKinds(cell[0])).toEqual(['label', 'text', 'note', 'text'])
    expect(words(cell.slice(0, 1))).toBe('[25]of Kiriath Jearim,* Kephirah')
  })

  it('drops a cross-reference in a middle cell, as Swift does', () => {
    // TSI Numbers 2: the leader column carries the xref.
    const row = parsePassage(
      '<div><table><tr><td>Gad</td><td>Eliasaf anak Rehuel<span class="yv-n x">' +
        '<span class="ref" usfm="NUM.1.14">Bil 1:14</span> CK</span></td><td>45.650</td></tr></table></div>',
    ).blocks
    expect(row.map((block) => block.table?.col)).toEqual([0, 1, 2])
    expect(words(row.slice(1, 2))).toBe('Eliasaf anak Rehuel')
  })

  it('keeps the blank b lines NIV puts around a table as spacers, and keeps an empty cell', () => {
    const wrapped = parsePassage(
      '<div><div class="p">Before</div><div class="b"></div><div class="mi">The priests:</div>' +
        '<div class="b"></div><table><tr><td>a</td><td></td></tr></table><div class="b"></div></div>',
    ).blocks
    expect(wrapped.map((block) => [words([block]), block.table?.col ?? null])).toEqual([
      ['Before', null],
      [' ', null],
      ['The priests:', null],
      [' ', null],
      ['a', 0],
      ['', 1],
      [' ', null],
    ])
  })

  it('splits a paragraph around a nested table', () => {
    const nested = parsePassage(
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>Before' +
        '<table><tr><td>a</td><td>b</td></tr></table>after</div></div>',
    ).blocks
    expect(nested.map((block) => [words([block]), block.table?.col ?? null])).toEqual([
      ['[1]Before', null],
      ['a', 0],
      ['b', 1],
      ['after', null],
    ])
    expect(nested[3]?.verses).toEqual([1])
  })

  it('splits a paragraph around a nested heading', () => {
    const nested = parsePassage(
      '<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>Before' +
        '<div class="s1 yv-h">Mid</div><span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>after</div></div>',
    ).blocks
    expect(nested.map((block) => [words([block]), block.heading])).toEqual([
      ['[1]Before', false],
      ['Mid', true],
      ['[2]after', false],
    ])
  })

  it('splits a verse around a nested paragraph and keeps the verse on each part', () => {
    const nested = parsePassage(
      '<div><div class="p"><span class="yv-v" v="1">Before<div class="q1">inner</div>after</span></div></div>',
    ).blocks
    expect(nested.map((block) => [words([block]), block.classes[0], block.verses])).toEqual([
      ['Before', 'p', [1]],
      ['inner', 'q1', [1]],
      ['after', 'p', [1]],
    ])
  })
})
