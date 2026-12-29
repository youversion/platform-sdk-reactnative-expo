import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Children, isValidElement, type ReactElement } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Svg, { Mask, Path } from 'react-native-svg'
import type { ReactTestInstance } from 'react-test-renderer'

import { LocaleProvider } from '../../../i18n/locale-context'
import { parsePassage, visibleBlocks, type Block } from '../parse-passage'
import {
  highlightEndRoom,
  Passage,
  sampleTop,
  smallCaps,
  tableColumnWidths,
  type PassageLook,
} from '../passage'
import { resolveBlock } from '../styles'

type RunProps = { style: { fontSize: number; letterSpacing: number }; children: string }

describe('smallCaps', () => {
  it('uppercases lowercase runs into smaller, tracked nested text', () => {
    const [lead, run] = smallCaps('Lord', 20)
    expect(lead).toBe('L')
    if (!isValidElement<RunProps>(run)) throw new Error('expected a nested small-cap run')
    expect(run.props.children).toBe('ORD')
    expect(run.props.style.fontSize).toBeCloseTo(17)
    expect(run.props.style.letterSpacing).toBeCloseTo(1.1)
    expect(run.props.style).not.toHaveProperty('lineHeight')
  })

  it('leaves capitals, spaces, and punctuation at full size', () => {
    const runs = smallCaps('the LORD, God', 20)
    expect(runs.filter((run) => !isValidElement(run))).toEqual([' LORD, G'])
  })
})

describe('sampleTop', () => {
  it('uses the natural top when the band stays inside the line box', () => {
    expect(sampleTop({ y: 10, height: 20 }, 12, 8)).toBe(12)
  })

  it('does not use the natural top when the band extends past the line box', () => {
    expect(sampleTop({ y: 10, height: 10 }, 8, 16)).toBe(7)
  })
})

const LINE = {
  x: 0,
  width: 200,
  height: 30,
  descender: 8,
  capHeight: 12,
  ascender: 21,
  xHeight: 8,
}

const WORDS = 'In the beginning God created the heavens and the earth'

function fireWrappedLines(
  lines: { text: string; y: number; height?: number }[],
): ReactTestInstance {
  const [real] = screen.root.findAll((node) => node.props.onTextLayout !== undefined)
  if (real === undefined) throw new Error('expected the measured paragraph')
  fireEvent(real, 'textLayout', {
    nativeEvent: {
      lines: lines.map((line) => ({
        ...LINE,
        ...line,
        height: line.height ?? LINE.height,
      })),
    },
  })
  const frame = { nativeEvent: { layout: { x: 0, y: 0, width: 240, height: 80 } } }
  fireEvent(real, 'layout', frame)
  for (const node of screen.root.findAll((candidate) => candidate.props.onLayout !== undefined)) {
    fireEvent(node, 'layout', frame)
  }
  return real
}

function hiddenCopies(sentence: string): number {
  return screen.getAllByText(sentence, { includeHiddenElements: true }).length
}

function underlineMaskStrips(): number {
  const tops = screen.root
    .findAll((node) => {
      const style = StyleSheet.flatten(node.props.style)
      return (
        style?.height === 1 && style.position === 'absolute' && style.backgroundColor === '#ffffff'
      )
    })
    .map((node) => StyleSheet.flatten(node.props.style).top)
  return new Set(tops).size
}

describe('paragraph copies', () => {
  const html =
    `<div><div class="p"><span class="yv-v" v="8"></span><span class="yv-vlbl">8</span>` +
    `${WORDS}</div></div>`

  function renderGhosts(options: { rtl?: boolean; fontSize?: number; paint?: boolean } = {}): void {
    const { blocks } = parsePassage(html)
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={blocks}
          look={{ ...LOOK, rtl: options.rtl ?? false, fontSize: options.fontSize ?? LOOK.fontSize }}
          selected={new Set([8])}
          paint={
            options.paint === false
              ? new Map()
              : new Map([[8, { background: '#ffff00', text: null }]])
          }
          focus={null}
          onVersePress={() => undefined}
          onNotePress={() => undefined}
        />
      </LocaleProvider>,
    )
  }

  it('mounts one underline ghost for a wrapped selected verse', () => {
    renderGhosts({ paint: false })
    fireWrappedLines([
      { text: '8 In the beginning ', y: 0 },
      { text: 'God created the heavens and the earth', y: 32 },
    ])

    // Real text plus one underline ghost for the block, not one ghost per line.
    expect(hiddenCopies(WORDS)).toBe(2)
    expect(underlineMaskStrips()).toBe(2)
  })

  it('does not paint page-colored covers over the selected words', () => {
    renderGhosts({ paint: false })
    fireWrappedLines([
      { text: '8 In the beginning ', y: 0 },
      { text: 'God created the heavens and the earth', y: 32 },
    ])

    const covers = screen.root.findAll((node) => {
      const style = StyleSheet.flatten(node.props.style)
      return style?.backgroundColor === LOOK.background && (style.height ?? 0) > 1
    })
    expect(covers).toHaveLength(0)
  })

  it('keeps underline strips under RTL and a large font', () => {
    renderGhosts({ rtl: true, fontSize: 48, paint: false })
    fireWrappedLines([
      { text: '8 In the beginning ', y: 0, height: 60 },
      { text: 'God created the heavens and the earth', y: 64, height: 60 },
    ])

    expect(hiddenCopies(WORDS)).toBe(2)
    expect(underlineMaskStrips()).toBe(2)
  })

  it('draws a highlight as one path without copying the paragraph', () => {
    renderGhosts()
    fireWrappedLines([
      { text: '8 In the beginning ', y: 0 },
      { text: 'God created the heavens and the earth', y: 32 },
    ])

    // Real text and one underline ghost; the fill is a path behind the text.
    expect(hiddenCopies(WORDS)).toBe(2)
    const fills = screen.UNSAFE_queryAllByType(Path).filter((node) => node.props.fill === '#ffff00')
    expect(fills).toHaveLength(1)
  })

  it('clips only a line whose underline sample is not the strip top', () => {
    renderGhosts()
    fireWrappedLines([
      { text: '8 In the beginning ', y: 0, height: 30 },
      { text: 'God created the heavens and the earth', y: 32, height: 30 },
      { text: 'and the earth was without form', y: 64, height: 10 },
    ])

    // Real text, one shared underline ghost, and one clipped copy for the spilled line.
    expect(hiddenCopies(WORDS)).toBe(3)
  })
})

const LOOK: PassageLook = {
  fontSize: 20,
  lineMultiple: 1.64,
  rtl: false,
  face: () => ({}),
  labelFace: {},
  ink: '#000000',
  label: '#636161',
  wj: '#ff0000',
  underline: '#cccccc',
  background: '#ffffff',
}

function block(classes: string[], text: string): Block {
  return {
    classes,
    heading: false,
    verses: [],
    segments: [{ verse: null, inlines: [{ kind: 'text', text, classes: [] }] }],
  }
}

function textAligns(sentence: string): string[] {
  return screen.getAllByText(sentence).map((node) => {
    let current: ReactTestInstance | null = node
    while (current !== null) {
      const align = StyleSheet.flatten(current.props.style)?.textAlign
      if (align !== undefined) {
        return align
      }
      current = current.parent
    }
    throw new Error(`no textAlign for ${sentence}`)
  })
}

function runFontSize(sentence: string): number {
  let current: ReactTestInstance | null = screen.getByText(sentence)
  while (current !== null) {
    const size = StyleSheet.flatten(current.props.style)?.fontSize
    if (size !== undefined) {
      return size
    }
    current = current.parent
  }
  throw new Error(`no fontSize for ${sentence}`)
}

/** The weight and slant a run draws in, from its own style or the paragraph's. */
function runFace(sentence: string) {
  let current: ReactTestInstance | null = screen.getByText(sentence)
  while (current !== null) {
    const style = StyleSheet.flatten(current.props.style)
    if (style?.fontStyle !== undefined) {
      return { fontWeight: style.fontWeight, fontStyle: style.fontStyle }
    }
    current = current.parent
  }
  throw new Error(`no face for ${sentence}`)
}

function blockMargins(sentence: string) {
  let current: ReactTestInstance | null = screen.getByText(sentence)
  while (current !== null) {
    const style = StyleSheet.flatten(current.props.style)
    if (style?.marginBottom !== undefined) {
      return { marginTop: style.marginTop, marginBottom: style.marginBottom }
    }
    current = current.parent
  }
  throw new Error(`no block margins for ${sentence}`)
}

/** End-aligned Selah sits in a full-width row pinned with flex-end (passage direction). */
function endEdgeJustifies(sentence: string): string[] {
  return screen.getAllByText(sentence).map((node) => {
    let current: ReactTestInstance | null = node
    while (current !== null) {
      const style = StyleSheet.flatten(current.props.style)
      if (style?.justifyContent !== undefined) {
        return String(style.justifyContent)
      }
      current = current.parent
    }
    throw new Error(`no justifyContent for ${sentence}`)
  })
}

/** Long pauses must shrink/wrap inside the reader column. */
function endEdgeShrinks(sentence: string): { flexShrink: number; maxWidth: string }[] {
  return screen.getAllByText(sentence).map((node) => {
    let current: ReactTestInstance | null = node
    while (current !== null) {
      const style = StyleSheet.flatten(current.props.style)
      if (style?.flexShrink === 1 && style.maxWidth !== undefined) {
        return { flexShrink: 1, maxWidth: String(style.maxWidth) }
      }
      current = current.parent
    }
    throw new Error(`no flexShrink/maxWidth for ${sentence}`)
  })
}

function renderBlock(classes: string[], text: string, rtl: boolean): void {
  render(
    <LocaleProvider locale="en">
      <Passage
        blocks={[block(classes, text)]}
        look={{ ...LOOK, rtl }}
        selected={new Set()}
        paint={new Map()}
        focus={null}
        onVersePress={() => undefined}
        onNotePress={() => undefined}
        onBlockLayout={() => undefined}
        onBlockRef={() => undefined}
      />
    </LocaleProvider>,
  )
}

describe('paragraph alignment', () => {
  // textAlign is start-relative under RTL; see ADR 0023.
  it('starts an ordinary right-to-left paragraph at its start edge', () => {
    renderBlock(['p'], 'בראשית', true)
    expect(textAligns('בראשית')).toEqual(['left'])
  })

  it('starts right-to-left poetry at its start edge', () => {
    renderBlock(['q1'], 'בראשית', true)
    expect(textAligns('בראשית')).toEqual(['left'])
  })

  it('keeps an ordinary left-to-right paragraph on the left', () => {
    renderBlock(['p'], 'In the beginning', false)
    expect(textAligns('In the beginning')).toEqual(['left'])
  })

  it.each(['pi', 'pi1', 'ipi'])(
    'indents wrapping %s prose with no top margin and a 0.6em bottom',
    (name) => {
      const prose =
        'In the beginning God created the heavens and the earth, and the earth was without form'
      render(
        <LocaleProvider locale="en">
          <Passage
            blocks={[block(['q1'], 'A poetic line'), block([name], prose)]}
            look={LOOK}
            selected={new Set()}
            paint={new Map()}
            focus={null}
            onVersePress={() => undefined}
            onNotePress={() => undefined}
            onBlockLayout={() => undefined}
            onBlockRef={() => undefined}
          />
        </LocaleProvider>,
      )
      const node = screen.getByText(prose)
      let paragraph: ReactTestInstance | null = node
      while (
        paragraph !== null &&
        StyleSheet.flatten(paragraph.props.style)?.paddingStart === undefined
      ) {
        paragraph = paragraph.parent
      }
      if (paragraph === null) {
        throw new Error(`no paragraph style for ${name}`)
      }
      const rule = resolveBlock([name], LOOK.fontSize)
      expect(StyleSheet.flatten(paragraph.props.style)?.paddingStart).toBe(
        rule.headIndent + highlightEndRoom(LOOK.fontSize),
      )
      const indent = paragraph.findAll(
        (child) => StyleSheet.flatten(child.props.style)?.width === rule.firstIndent,
      )
      expect(indent.length).toBeGreaterThan(0)
      let blockNode: ReactTestInstance | null = paragraph
      while (
        blockNode !== null &&
        StyleSheet.flatten(blockNode.props.style)?.marginBottom === undefined
      ) {
        blockNode = blockNode.parent
      }
      if (blockNode === null) {
        throw new Error(`no block margins for ${name}`)
      }
      expect(StyleSheet.flatten(blockNode.props.style)).toMatchObject({
        marginTop: 0,
        marginBottom: 0.6 * LOOK.fontSize,
      })
    },
  )

  it('keeps a centred line centred in a right-to-left passage', () => {
    renderBlock(['qc'], 'סלה', true)
    expect(textAligns('סלה')).toEqual(['center'])
  })

  it('sends an explicit right line to its end edge in a right-to-left passage', () => {
    renderBlock(['qr'], 'סלה', true)
    expect(textAligns('סלה')).toEqual(['right'])
  })

  it('pins a qs pause and its period to the end edge in a left-to-right passage', () => {
    const html =
      '<div><div class="q"><span class="yv-v" v="3"></span>the Holy One from the mountain. ' +
      '<span class="qs">Selah</span>.</div></div>'
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={parsePassage(html).blocks}
          look={{
            ...LOOK,
            face: (_weight, italic) => (italic ? { fontStyle: 'italic' } : {}),
          }}
          selected={new Set()}
          paint={new Map()}
          focus={null}
          onVersePress={() => undefined}
          onNotePress={() => undefined}
          onBlockLayout={() => undefined}
          onBlockRef={() => undefined}
        />
      </LocaleProvider>,
    )
    // Layout places the pause on the trailing edge; textAlign keeps a wrapped pause there.
    expect(endEdgeJustifies('Selah')).toEqual(['flex-end'])
    expect(endEdgeJustifies('.')).toEqual(['flex-end'])
    expect(textAligns('Selah')).toEqual(['right'])
    expect(textAligns('.')).toEqual(['right'])
    expect(endEdgeShrinks('Selah')).toEqual([{ flexShrink: 1, maxWidth: '100%' }])
    const selah = screen.getByText('Selah')
    expect(StyleSheet.flatten(selah.props.style)?.fontStyle).toBe('italic')
  })

  it('pins a qs pause to the end edge in a right-to-left passage', () => {
    const html = '<div><div class="q"><span class="qs">סלה</span></div></div>'
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={parsePassage(html).blocks}
          look={{ ...LOOK, rtl: true }}
          selected={new Set()}
          paint={new Map()}
          focus={null}
          onVersePress={() => undefined}
          onNotePress={() => undefined}
          onBlockLayout={() => undefined}
          onBlockRef={() => undefined}
        />
      </LocaleProvider>,
    )
    // flex-end under passage direction:rtl and start-relative 'right' both land physically
    // left, so a wrapped pause stays on the trailing edge.
    expect(endEdgeJustifies('סלה')).toEqual(['flex-end'])
    expect(textAligns('סלה')).toEqual(['right'])
    expect(endEdgeShrinks('סלה')).toEqual([{ flexShrink: 1, maxWidth: '100%' }])
  })

  it.each([
    ['imte', 20],
    ['imte', 30],
    ['imte1', 20],
    ['imte1', 30],
    ['imte2', 20],
    ['imte2', 30],
  ])(
    'centers an %s title above body size at %s, keeps that size in nested emphasis, and restores body size after it',
    (name, fontSize) => {
      const subtitle = name === 'imte2'
      const scale = subtitle ? 1.3 : 1.6
      const weight = subtitle ? 400 : 700
      const html =
        '<div><div class="iex">Intro prose.</div>' +
        `<div class="${name}">The <span class="it">Ending</span> <span class="bd">Title</span> ` +
        '<span class="pn">Lord</span></div>' +
        '<div class="p">Following prose.</div></div>'
      render(
        <LocaleProvider locale="en">
          <Passage
            blocks={parsePassage(html).blocks}
            look={{
              ...LOOK,
              fontSize,
              face: (faceWeight, italic) => ({
                fontWeight: faceWeight,
                fontStyle: italic ? 'italic' : 'normal',
              }),
            }}
            selected={new Set()}
            paint={new Map()}
            focus={null}
            onVersePress={() => undefined}
            onNotePress={() => undefined}
            onBlockLayout={() => undefined}
            onBlockRef={() => undefined}
          />
        </LocaleProvider>,
      )
      for (const word of ['The ', 'Ending', 'Title', 'Lord']) {
        expect(runFontSize(word)).toBe(fontSize * scale)
      }
      expect(runFace('The ')).toEqual({
        fontWeight: weight,
        fontStyle: subtitle ? 'italic' : 'normal',
      })
      expect(runFace('Ending')).toEqual({ fontWeight: weight, fontStyle: 'italic' })
      expect(runFace('Title')).toEqual({
        fontWeight: 700,
        fontStyle: subtitle ? 'italic' : 'normal',
      })
      expect(runFace('Lord')).toEqual({ fontWeight: 400, fontStyle: 'normal' })
      expect(textAligns('The ')).toEqual(['center'])
      expect(blockMargins('The ')).toEqual({
        marginTop: (subtitle ? 0.5 : 1) * fontSize,
        marginBottom: (subtitle ? 0.15 : 0.25) * fontSize,
      })
      expect(runFontSize('Intro prose.')).toBe(fontSize)
      expect(runFontSize('Following prose.')).toBe(fontSize)
      expect(runFace('Following prose.')).toEqual({ fontWeight: 400, fontStyle: 'normal' })
    },
  )

  it.each([
    ['shown', true],
    ['hidden', false],
  ])(
    'draws sibling qs spans once each on their own italic trailing line with notes %s',
    (_name, notes) => {
      const html =
        '<div><div class="q1"><span class="yv-v" v="16"></span>Verse text.' +
        '<span class="yv-n f"><span class="ft">Before</span></span>' +
        '<span class="qs">Higgaion</span><span class="qs">Selah</span>' +
        '<span class="yv-n f"><span class="ft">On Selah</span></span>Continuation.</div></div>'
      render(
        <LocaleProvider locale="en">
          <Passage
            blocks={visibleBlocks(parsePassage(html).blocks, { verseNumbers: true, notes })}
            look={{
              ...LOOK,
              face: (faceWeight, italic) => ({
                fontWeight: faceWeight,
                fontStyle: italic ? 'italic' : 'normal',
              }),
            }}
            selected={new Set()}
            paint={new Map()}
            focus={null}
            onVersePress={() => undefined}
            onNotePress={() => undefined}
            onBlockLayout={() => undefined}
            onBlockRef={() => undefined}
          />
        </LocaleProvider>,
      )
      for (const pause of ['Higgaion', 'Selah']) {
        expect(endEdgeJustifies(pause)).toEqual(['flex-end'])
        expect(textAligns(pause)).toEqual(['right'])
        expect(runFace(pause).fontStyle).toBe('italic')
      }
      for (const prose of ['Verse text.', 'Continuation.']) {
        expect(textAligns(prose)).toEqual(['left'])
        expect(runFace(prose).fontStyle).toBe('normal')
      }
      expect(screen.queryAllByTestId(/^scripture-footnote-/)).toHaveLength(notes ? 2 : 0)
    },
  )

  it('keeps the named footnote button aligned after text reflows within the block', () => {
    const html = '<span>Or</span>'
    const onNotePress = jest.fn()
    const onBlockRef = jest.fn()
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={[
            {
              classes: ['p'],
              heading: false,
              verses: [1],
              segments: [{ verse: 1, inlines: [{ kind: 'note', html }] }],
            },
          ]}
          look={LOOK}
          selected={new Set()}
          paint={new Map()}
          focus={null}
          onVersePress={() => undefined}
          onNotePress={onNotePress}
          onBlockLayout={() => undefined}
          onBlockRef={onBlockRef}
        />
      </LocaleProvider>,
    )
    const views = screen.UNSAFE_getAllByType(View)
    const block = views.find((view) => view.props.onLayout !== undefined)
    const inline = views.find((view) => view.props.testID === 'scripture-footnote-0:0')
    if (block === undefined || inline === undefined) throw new Error('expected the block and note')
    // SAFETY: The instance was retrieved by the React Native View component type.
    const measureLayout = jest.spyOn(inline.instance as View, 'measureLayout')
    measureLayout.mockImplementationOnce((_container, success) => success(30, 40, 16, 20))
    fireEvent(block, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 160, height: 100 } },
    })
    expect(measureLayout).toHaveBeenCalledWith(
      block.instance,
      expect.any(Function),
      expect.any(Function),
    )
    const button = screen.getByRole('button', { name: 'Footnote' })
    expect(StyleSheet.flatten(button.props.style)).toMatchObject({
      position: 'absolute',
      left: 30,
      top: 40,
      width: 16,
      height: 20,
    })
    expect(button.props.hitSlop).toBe(8)
    expect(button.props.accessibilityHint).toBe('1')
    expect(inline.props.accessible).toBe(false)
    expect(inline.props.accessibilityLabel).toBeUndefined()
    fireEvent.press(button)
    expect(onNotePress).toHaveBeenCalledWith(1, html)

    const paragraph = screen
      .UNSAFE_getAllByType(Text)
      .find((text) => text.props.onTextLayout !== undefined)
    if (paragraph === undefined) throw new Error('expected the measured paragraph')
    const frame = jest.spyOn(global, 'requestAnimationFrame').mockReturnValue(0)
    try {
      const paragraphRefCalls = onBlockRef.mock.calls.length
      measureLayout.mockClear()
      measureLayout.mockImplementationOnce((_container, success) => success(70, 60, 16, 20))
      fireEvent(paragraph, 'textLayout', { nativeEvent: { lines: [] } })
      fireEvent(paragraph, 'textLayout', { nativeEvent: { lines: [] } })
      expect(measureLayout).not.toHaveBeenCalled()
      expect(frame).toHaveBeenCalledTimes(1)
      const callback = frame.mock.calls[0]?.[0]
      if (callback === undefined) throw new Error('expected the scheduled measurement')
      act(() => callback(0))

      expect(measureLayout).toHaveBeenCalledTimes(1)
      expect(measureLayout).toHaveBeenCalledWith(
        block.instance,
        expect.any(Function),
        expect.any(Function),
      )
      const movedButton = screen.getByRole('button', { name: 'Footnote' })
      expect(StyleSheet.flatten(movedButton.props.style)).toMatchObject({
        position: 'absolute',
        left: 70,
        top: 60,
        width: 16,
        height: 20,
      })
      fireEvent.press(movedButton)
      expect(onNotePress).toHaveBeenCalledTimes(2)
      expect(onNotePress).toHaveBeenLastCalledWith(1, html)
      expect(onBlockRef).toHaveBeenCalledTimes(paragraphRefCalls)

      measureLayout.mockImplementationOnce((_container, success) => success(0, 0, 0, 0))
      fireEvent(paragraph, 'textLayout', { nativeEvent: { lines: [] } })
      const nextCallback = frame.mock.calls[1]?.[0]
      if (nextCallback === undefined) throw new Error('expected the next measurement')
      act(() => nextCallback(0))
      expect(screen.queryByRole('button', { name: 'Footnote' })).toBeNull()

      const cancel = jest.spyOn(global, 'cancelAnimationFrame').mockImplementation(() => undefined)
      try {
        frame.mockReturnValueOnce(42)
        fireEvent(paragraph, 'textLayout', { nativeEvent: { lines: [] } })
        screen.unmount()
        expect(cancel).toHaveBeenCalledWith(42)
      } finally {
        cancel.mockRestore()
      }
    } finally {
      frame.mockRestore()
    }
  })

  it('drops old note frames when the block changes and ignores its pending measurement', () => {
    const onNotePress = jest.fn()
    const makeBlock = (html: string): Block => ({
      classes: ['p'],
      heading: false,
      verses: [3],
      segments: [{ verse: 3, inlines: [{ kind: 'note', html }] }],
    })
    const passage = (block: Block): ReactElement => (
      <LocaleProvider locale="en">
        <Passage
          blocks={[block]}
          look={LOOK}
          selected={new Set()}
          paint={new Map()}
          focus={null}
          onNotePress={onNotePress}
        />
      </LocaleProvider>
    )
    const view = render(passage(makeBlock('first note')))
    const inline = screen
      .UNSAFE_getAllByType(View)
      .find((node) => node.props.testID === 'scripture-footnote-0:0')
    const block = screen.UNSAFE_getAllByType(View).find((node) => node.props.onLayout !== undefined)
    if (inline === undefined || block === undefined) throw new Error('expected block and note')
    // SAFETY: This instance was retrieved by the React Native View component type.
    const measureLayout = jest.spyOn(inline.instance as View, 'measureLayout')
    measureLayout.mockImplementationOnce((_container, success) => success(10, 20, 16, 20))
    fireEvent(block, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 160, height: 100 } },
    })
    expect(screen.getByRole('button', { name: 'Footnote' })).toBeTruthy()

    let oldMeasurement: Parameters<View['measureLayout']>[1] | undefined
    measureLayout.mockImplementationOnce((_container, success) => {
      oldMeasurement = success
    })
    fireEvent(block, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 160, height: 100 } },
    })
    let newMeasurement: Parameters<View['measureLayout']>[1] | undefined
    measureLayout.mockImplementationOnce((_container, success) => {
      newMeasurement = success
    })
    view.rerender(passage(makeBlock('replacement note')))
    expect(screen.queryByRole('button', { name: 'Footnote' })).toBeNull()
    const finishOldMeasurement = oldMeasurement
    const finishNewMeasurement = newMeasurement
    if (finishOldMeasurement === undefined || finishNewMeasurement === undefined) {
      throw new Error('expected measurements for both blocks')
    }
    act(() => finishOldMeasurement(90, 90, 16, 20))
    expect(screen.queryByRole('button', { name: 'Footnote' })).toBeNull()
    act(() => finishNewMeasurement(40, 50, 16, 20))
    const button = screen.getByRole('button', { name: 'Footnote' })
    expect(StyleSheet.flatten(button.props.style)).toMatchObject({ left: 40, top: 50 })
    fireEvent.press(button)
    expect(onNotePress).toHaveBeenCalledWith(3, 'replacement note')
  })
})

describe('verse labels', () => {
  /**
   * Each text run's own children in reading order, with each footnote button as `[note]`.
   * A paragraph's leading anchor is also a word joiner; it reads as `[anchor]`.
   */
  function readingOrder(): unknown[] {
    const insideText = (node: ReactTestInstance): boolean =>
      node.parent !== null && (node.parent.type === Text || insideText(node.parent))
    const ownText = (node: ReactTestInstance): unknown[] =>
      Children.toArray(node.props.children).flatMap((child, i) =>
        isValidElement(child)
          ? []
          : [i === 0 && child === '⁠' && !insideText(node) ? '[anchor]' : child],
      )
    const labelled = (node: ReactTestInstance | null): boolean =>
      node?.props.testID?.startsWith('scripture-footnote-') === true
    // The outermost marker node, so the button and the view it renders count once.
    const isNote = (node: ReactTestInstance): boolean => labelled(node) && !labelled(node.parent)
    return screen.root
      .findAll((node) => isNote(node) || node.type === Text)
      .flatMap((node) => (isNote(node) ? ['[note]'] : ownText(node)))
  }

  /** The runs either side of each word joiner. */
  function joinerNeighbours(): unknown[][] {
    const order = readingOrder()
    return order.flatMap((run, i) => (run === '\u2060' ? [[order[i - 1], order[i + 1]]] : []))
  }

  it('joins a verse label to its first word so a line cannot end on the label', () => {
    const html =
      '<div><div class="p"><span class="yv-v" v="7"></span><span class="yv-vlbl">7</span>his god. ' +
      '<span class="yv-v" v="8"></span><span class="yv-vlbl">8</span>Cyrus king</div></div>'
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={parsePassage(html).blocks}
          look={LOOK}
          selected={new Set()}
          paint={new Map()}
          focus={null}
          onVersePress={() => undefined}
          onNotePress={() => undefined}
          onBlockLayout={() => undefined}
          onBlockRef={() => undefined}
        />
      </LocaleProvider>,
    )
    // Each label, then its joiner, then its first word.
    expect(joinerNeighbours()).toEqual([
      ['7', 'his god. '],
      ['8', 'Cyrus king'],
    ])
  })

  it('joins a note marker to the word before it', () => {
    const html =
      '<div><div class="p"><span class="yv-v" v="14"></span><span class="yv-vlbl">14</span>' +
      'to Jesarelah,<span class="yv-n f"><span class="ft">Or Asarelah</span></span></div></div>'
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={parsePassage(html).blocks}
          look={LOOK}
          selected={new Set()}
          paint={new Map()}
          focus={null}
          onVersePress={() => undefined}
          onNotePress={() => undefined}
          onBlockLayout={() => undefined}
          onBlockRef={() => undefined}
        />
      </LocaleProvider>,
    )
    // The label's joiner leads its word; the note's sits between the word and the note.
    expect(joinerNeighbours()).toEqual([
      ['14', 'to Jesarelah,'],
      ['to Jesarelah,', '[note]'],
    ])
  })
})

describe('tableColumnWidths', () => {
  it('waits until every later column is measured', () => {
    expect(tableColumnWidths(300, [undefined, 120], 3, 15)).toBeNull()
  })

  it('keeps natural widths that fit', () => {
    expect(tableColumnWidths(300, [undefined, 100, 50], 3, 15)).toEqual([100, 50])
  })

  it('caps a wide middle column at an even share so column 0 keeps the rest', () => {
    // 330 - 2 gaps - 60 = 240 left; the middle column and column 0 split it.
    expect(tableColumnWidths(330, [undefined, 400, 60], 3, 15)).toEqual([120, 60])
  })

  it('serves the narrowest middle column first and passes its slack on', () => {
    // 370 - 3 gaps - 25 = 300: the 40 column takes 40, the wide one 130, column 0 130.
    expect(tableColumnWidths(370, [undefined, 500, 40, 25], 4, 15)).toEqual([130, 40, 25])
  })

  it('gives a two-column table its trailing width', () => {
    expect(tableColumnWidths(300, [undefined, 80], 2, 15)).toEqual([80])
  })
})

describe('table columns', () => {
  function cell(text: string, col: number): Block {
    return { ...block(['tc'], text), table: { id: 0, row: 0, col, columns: 2 } }
  }

  function renderTable(blocks: Block[]): ReturnType<typeof render> {
    return render(
      <LocaleProvider locale="en">
        <Passage
          blocks={blocks}
          look={LOOK}
          selected={new Set()}
          paint={new Map()}
          focus={null}
          onVersePress={() => undefined}
          onNotePress={() => undefined}
        />
      </LocaleProvider>,
    )
  }

  /** The count cell's column view, which takes the measured width. */
  function countColumn(): ReactTestInstance {
    let current: ReactTestInstance | null = screen.getByText('12')
    while (current !== null) {
      if (StyleSheet.flatten(current.props.style)?.marginStart !== undefined) {
        return current
      }
      current = current.parent
    }
    throw new Error('no count column')
  }

  function measurer(): ReactTestInstance {
    const [found] = countColumn().findAll((node) => node.props.onLayout !== undefined)
    if (found === undefined) throw new Error('no measurer')
    return found
  }

  function measureCount(width: number): void {
    fireEvent(measurer(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height: 20 } } })
  }

  function rerenderTable(
    view: ReturnType<typeof render>,
    blocks: Block[],
    look: PassageLook,
  ): void {
    view.rerender(
      <LocaleProvider locale="en">
        <Passage
          blocks={blocks}
          look={look}
          selected={new Set()}
          paint={new Map()}
          focus={null}
          onVersePress={() => undefined}
          onNotePress={() => undefined}
        />
      </LocaleProvider>,
    )
  }

  it('keeps a column and its measurer while the cells and look stay put', () => {
    const blocks = [cell('his sons', 0), cell('12', 1)]
    const view = renderTable(blocks)
    measureCount(20)
    const before = measurer()
    rerenderTable(view, blocks, LOOK)
    expect(measurer()).toBe(before)
    expect(StyleSheet.flatten(countColumn().props.style).width).toBe(20)
  })

  // onLayout fires only on a changed frame, so a reset must remount the measurer:
  // the widest cell's frame often stays the same and would never report again.
  it.each([
    ['new cells (a note restored)', [cell('his sons', 0), cell('12', 1)], LOOK],
    ['a new look (a theme switch)', null, { ...LOOK, ink: '#111111' }],
  ])('measures a column again from a fresh measurer after %s', (_, next, look) => {
    const blocks = [cell('his sons', 0), cell('12', 1)]
    const view = renderTable(blocks)
    measureCount(20)
    const before = measurer()
    rerenderTable(view, next ?? blocks, look)
    expect(measurer()).not.toBe(before)
    expect(StyleSheet.flatten(countColumn().props.style).width).toBeUndefined()
    measureCount(34)
    expect(StyleSheet.flatten(countColumn().props.style).width).toBe(34)
  })

  // A shrink-wrapped cell can round a fraction under its text; a ghost at the cell's
  // width then wraps ("2,172" as "2,17" / "2") and its strip misses the line.
  it('lays a selected cell ghost out at the real text width', () => {
    const count: Block = {
      ...cell('2,172', 1),
      verses: [3],
      segments: [{ verse: 3, inlines: [{ kind: 'text', text: '2,172', classes: [] }] }],
    }
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={[cell('of Parosh', 0), count]}
          look={LOOK}
          selected={new Set([3])}
          paint={new Map([[3, { background: '#ffff00', text: null }]])}
          focus={null}
          onVersePress={() => undefined}
          onNotePress={() => undefined}
        />
      </LocaleProvider>,
    )
    const paragraphs = (): ReactTestInstance[] =>
      screen.getAllByText('2,172', { includeHiddenElements: true }).map((node) => {
        let current: ReactTestInstance | null = node
        while (
          current !== null &&
          StyleSheet.flatten(current.props.style)?.textAlign === undefined
        ) {
          current = current.parent
        }
        if (current === null) throw new Error('no paragraph')
        return current
      })
    const [real] = paragraphs()
    if (real === undefined) throw new Error('no real paragraph')
    const line = {
      text: '2,172',
      x: 0,
      y: 0,
      width: 41.27,
      height: 30,
      descender: 8,
      capHeight: 12,
      ascender: 21,
      xHeight: 8,
    }
    fireEvent(real, 'textLayout', { nativeEvent: { lines: [line] } })
    fireEvent(real, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 44.87, height: 30 } } })
    const ghostWidths = paragraphs()
      .filter((node) => node.props.onLayout === undefined)
      .map((node) => StyleSheet.flatten(node.props.style).width)
    expect(ghostWidths.length).toBeGreaterThan(0)
    expect(new Set(ghostWidths)).toEqual(new Set([44.87]))
  })

  it('leaves blank b and ib stanza breaks unpressable and unpainted when the preceding verse is selected and highlighted', () => {
    const onVersePress = jest.fn()
    const { blocks } = parsePassage(
      '<div><div class="q1"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>First line</div>' +
        '<div class="b"></div>' +
        '<div class="ib"> \n </div>' +
        '<div class="q1"><span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>Second line</div></div>',
    )
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={blocks}
          look={LOOK}
          selected={new Set([1])}
          paint={new Map([[1, { background: '#ffff00', text: null }]])}
          focus={null}
          onVersePress={onVersePress}
          onNotePress={() => undefined}
        />
      </LocaleProvider>,
    )
    const spacerNodes = screen.getAllByText(' ')
    expect(spacerNodes).toHaveLength(2)
    for (const node of spacerNodes) {
      let current: ReactTestInstance | null = node
      while (current !== null && StyleSheet.flatten(current.props.style)?.textAlign === undefined) {
        expect(current.props.onPress).toBeUndefined()
        expect(StyleSheet.flatten(current.props.style)?.backgroundColor).toBeUndefined()
        current = current.parent
      }
      fireEvent.press(node)
    }
    expect(onVersePress).not.toHaveBeenCalled()
  })

  it('keeps a text-bearing ib in normal flow with room for wrapped lines', () => {
    const wrapped = 'A long intro blank-line paragraph that wraps onto a second line of text'
    const { blocks } = parsePassage(
      `<div><div class="ib"><span class="yv-v" v="1"></span>${wrapped}</div></div>`,
    )
    const heights: number[] = []
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={blocks}
          look={LOOK}
          selected={new Set([1])}
          paint={new Map()}
          focus={null}
          onVersePress={() => undefined}
          onNotePress={() => undefined}
          onBlockLayout={(_index, _y, height) => {
            heights.push(height)
          }}
          onBlockRef={() => undefined}
        />
      </LocaleProvider>,
    )
    const lineHeight = LOOK.fontSize * LOOK.lineMultiple
    fireWrappedLines([
      { text: 'A long intro blank-line paragraph that wraps ', y: 0, height: lineHeight },
      { text: 'onto a second line of text', y: lineHeight, height: lineHeight },
    ])
    expect(screen.getByText(wrapped)).toBeTruthy()
    expect(runFontSize(wrapped)).toBe(LOOK.fontSize)
    expect(textAligns(wrapped)).toEqual(['left'])
    expect(heights.at(-1)).toBeGreaterThanOrEqual(lineHeight * 2)
  })

  it('draws text-bearing ie labels in order with surrounding iex prose', () => {
    const { blocks } = parsePassage(
      '<div><div class="ie"></div>' +
        '<div class="ie">Author:</div>' +
        '<div class="iex">Moses wrote this.</div>' +
        '<div class="ie"> \n </div>' +
        '<div class="ie">Date:</div>' +
        '<div class="iex">Around 1400 BC.</div></div>',
    )
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={blocks}
          look={LOOK}
          selected={new Set()}
          paint={new Map()}
          focus={null}
          onVersePress={() => undefined}
          onNotePress={() => undefined}
          onBlockLayout={() => undefined}
          onBlockRef={() => undefined}
        />
      </LocaleProvider>,
    )
    const drawn = screen.root
      .findAll((node) => node.type === Text)
      .flatMap((node) =>
        Children.toArray(node.props.children).flatMap((child) =>
          isValidElement(child) || child === '\u2060' || child === '' ? [] : [child],
        ),
      )
    expect(drawn).toEqual(['Author:', 'Moses wrote this.', 'Date:', 'Around 1400 BC.'])
    expect(screen.queryByText('\u00a0')).toBeNull()
  })
})

describe('highlight outline', () => {
  const YELLOW = { background: '#ffff00', text: null }

  function line(text: string, width: number) {
    return {
      text,
      x: 0,
      y: 0,
      width,
      height: 33,
      ascender: 20,
      descender: -6,
      capHeight: 14,
      xHeight: 10,
    }
  }

  /** The real paragraph (it reports block layout) and the block view around it. */
  function layOut(sentence: string, lines: ReturnType<typeof line>[], y: number): void {
    const paragraph = screen
      .getAllByText(sentence, { includeHiddenElements: true })
      .map((node) => {
        let current: ReactTestInstance | null = node
        while (current !== null && current.props.onTextLayout === undefined)
          current = current.parent
        return current
      })
      .find((node) => node !== null && node.props.onLayout !== undefined)
    if (paragraph == null) throw new Error(`no paragraph for ${sentence}`)
    fireEvent(paragraph, 'textLayout', { nativeEvent: { lines } })
    let block: ReactTestInstance | null = paragraph.parent
    while (block !== null && (block.type !== View || block.props.onLayout === undefined)) {
      block = block.parent
    }
    if (block === null) throw new Error('no block view')
    fireEvent(block, 'layout', { nativeEvent: { layout: { x: 0, y, width: 300, height: 33 } } })
  }

  const paths = (): ReactTestInstance[] =>
    screen.UNSAFE_queryAllByType(Path).filter((node) => node.props.fill === '#ffff00')

  it('joins highlighted lines of neighbouring paragraphs into one shape', () => {
    const { blocks } = parsePassage(
      '<div><div class="q1"><span class="yv-v" v="1"></span>First line</div>' +
        '<div class="q1"><span class="yv-v" v="2"></span>Second line</div></div>',
    )
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={blocks}
          look={LOOK}
          selected={new Set()}
          paint={
            new Map([
              [1, YELLOW],
              [2, YELLOW],
            ])
          }
          focus={null}
          onNotePress={() => undefined}
        />
      </LocaleProvider>,
    )
    layOut('First line', [line('\u2060First line', 80)], 0)
    layOut('Second line', [line('\u2060Second line', 90)], 33)
    expect(paths()).toHaveLength(1)
    expect(paths()[0]?.props.d.match(/M/g)).toHaveLength(1)
    // Rounded corners.
    expect(paths()[0]?.props.d).toContain('A')
  })

  it('draws a long dimmed highlight as adjoining tiles, each with its own mask', () => {
    const { blocks } = parsePassage(
      '<div><div class="p"><span class="yv-v" v="1"></span>Long verse</div></div>',
    )
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={blocks}
          look={LOOK}
          selected={new Set()}
          paint={new Map([[1, YELLOW]])}
          focus={new Set([2])}
          onNotePress={() => undefined}
        />
      </LocaleProvider>,
    )
    const lines = Array.from({ length: 300 }, (_, i) => ({ ...line('words', 300), y: i * 33 }))
    layOut('Long verse', lines, 0)
    const tiles = screen
      .UNSAFE_queryAllByType(Svg)
      .map((svg) => StyleSheet.flatten(svg.parent?.props.style))
    expect(tiles.length).toBeGreaterThan(1)
    tiles.slice(1).forEach((tile, i) => {
      const above = tiles[i]
      expect(tile.top).toBeCloseTo(above.top + above.height)
    })
    const masks = screen.UNSAFE_queryAllByType(Mask).map((mask) => mask.props.id)
    expect(new Set(masks).size).toBe(tiles.length)
    expect(paths().map((path) => path.props.mask)).toEqual(masks.map((mask) => `url(#${mask})`))
  })

  it('waits for a probe before drawing a verse that starts mid-paragraph', () => {
    const { blocks } = parsePassage(
      '<div><div class="p"><span class="yv-v" v="1"></span>One two <span class="yv-v" v="2"></span>three</div></div>',
    )
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={blocks}
          look={LOOK}
          selected={new Set()}
          paint={new Map([[2, YELLOW]])}
          focus={null}
          onNotePress={() => undefined}
        />
      </LocaleProvider>,
    )
    layOut('three', [line('\u2060One two three', 120)], 0)
    expect(paths()).toHaveLength(0)
    const probe = screen
      .getAllByText('One two', { includeHiddenElements: true })
      .map((node) => {
        let current: ReactTestInstance | null = node
        while (current !== null && current.props.onTextLayout === undefined)
          current = current.parent
        return current
      })
      .find((node) => node !== null)
    if (probe == null) throw new Error('no probe')
    fireEvent(probe, 'textLayout', { nativeEvent: { lines: [line('\u2060One two', 60)] } })
    expect(paths()).toHaveLength(1)
  })
})
