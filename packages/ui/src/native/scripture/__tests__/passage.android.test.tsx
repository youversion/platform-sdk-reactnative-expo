/**
 * Layer 3 — Android passage paint. This file loads `passage` after
 * `Platform.OS` is Android, so a module-level iOS-only trim gate fails here.
 */
import { fireEvent, render, screen } from '@testing-library/react-native'
import { PixelRatio, Platform, StyleSheet } from 'react-native'
import { Path } from 'react-native-svg'
import type { ReactTestInstance } from 'react-test-renderer'

import { LocaleProvider } from '../../../i18n/locale-context'
import { parsePassage } from '../parse-passage'
import type { PassageLook } from '../passage'
import type * as PassageModule from '../passage'

jest.replaceProperty(Platform, 'OS', 'android')
// SAFETY: this file loads passage after Platform.OS is Android.
const { Passage } = require('../passage') as typeof PassageModule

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
const HTML =
  `<div><div class="p"><span class="yv-v" v="8"></span><span class="yv-vlbl">8</span>` +
  `${WORDS}</div></div>`

function fireWrappedLines(lines: { text: string; y: number; height?: number }[]): void {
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
}

function fireSpaceProbe(width: number): void {
  const probe = screen.root.findAll(
    (node) => node.props.onTextLayout !== undefined && node.props.children === '\u00a0',
  )[0]
  if (probe === undefined) throw new Error('expected the Android space probe')
  fireEvent(probe, 'textLayout', {
    nativeEvent: { lines: [{ ...LINE, text: '\u00a0', width }] },
  })
}

function underlineStripBoxes(): { left: number; width: number; top: number }[] {
  const strips = screen.root.findAll((node) => {
    const style = StyleSheet.flatten(node.props.style)
    return (
      style?.height === 1 &&
      style.position === 'absolute' &&
      (style.overflow === 'hidden' || style.backgroundColor === '#ffffff')
    )
  })
  const boxes = strips.map((strip) => {
    const { left, width, top } = StyleSheet.flatten(strip.props.style)
    return { left, width, top }
  })
  return [...new Map(boxes.map((box) => [`${box.top}:${box.left}:${box.width}`, box])).values()]
}

/** Each tile's native frame, resolved after `Svg` has applied its own size to the root view. */
function tileFrames(): { top: number; width: number; height: number }[] {
  const hosts = screen.root.findAll((node) => String(node.type) === 'RNSVGSvgViewAndroid')
  return hosts.map((host) => {
    const style = StyleSheet.flatten(host.props.style)
    if (style.width !== '100%' || style.height !== '100%') return style
    let parent: ReactTestInstance | null = host.parent
    while (parent !== null && StyleSheet.flatten(parent.props.style)?.top === undefined) {
      parent = parent.parent
    }
    return StyleSheet.flatten(parent?.props.style)
  })
}

afterAll(() => {
  jest.restoreAllMocks()
})

describe('Android highlight tiles', () => {
  it('meet on whole pixels at a fractional density', () => {
    const density = 2.625
    const pixelRatio = jest.spyOn(PixelRatio, 'get').mockReturnValue(density)
    const { blocks } = parsePassage(HTML)
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={blocks}
          look={LOOK}
          selected={new Set()}
          paint={new Map([[8, { background: '#ffff00', text: null }]])}
          focus={null}
          onNotePress={() => undefined}
        />
      </LocaleProvider>,
    )
    fireWrappedLines(Array.from({ length: 300 }, (_, i) => ({ text: 'words', y: i * 30 })))

    const frames = tileFrames()
    pixelRatio.mockRestore()
    expect(frames.length).toBeGreaterThan(1)
    frames.forEach((frame, i) => {
      for (const side of [frame.width, frame.height]) {
        expect(side * density).toBeCloseTo(Math.round(side * density))
      }
      const next = frames[i + 1]
      if (next !== undefined) expect(frame.top + frame.height).toBeCloseTo(next.top)
    })
  })
})

describe('Android space probe', () => {
  it('trims a selected underline from the measured space width', () => {
    const { blocks } = parsePassage(HTML)
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={blocks}
          look={LOOK}
          selected={new Set([8])}
          paint={new Map()}
          focus={null}
          onVersePress={() => undefined}
          onNotePress={() => undefined}
        />
      </LocaleProvider>,
    )

    fireWrappedLines([
      { text: '8 In the beginning ', y: 0 },
      { text: 'God created the heavens and the earth', y: 32 },
    ])
    fireSpaceProbe(4)

    expect(underlineStripBoxes().map((box) => box.width)).toEqual([196, 200])
  })

  it('shifts only the last Android RTL strip when both lines end in a space', () => {
    const { blocks } = parsePassage(HTML)
    render(
      <LocaleProvider locale="en">
        <Passage
          blocks={blocks}
          look={{ ...LOOK, rtl: true }}
          selected={new Set([8])}
          paint={new Map([[8, { background: '#ffff00', text: null }]])}
          focus={null}
          onVersePress={() => undefined}
          onNotePress={() => undefined}
        />
      </LocaleProvider>,
    )

    fireWrappedLines([
      { text: '8 In the beginning ', y: 0 },
      { text: 'God created the heavens and the earth ', y: 32 },
    ])
    fireSpaceProbe(4)

    expect(underlineStripBoxes()).toEqual([
      { left: 2, width: 196, top: expect.any(Number) },
      { left: 6, width: 196, top: expect.any(Number) },
    ])

    const [fill] = screen
      .UNSAFE_queryAllByType(Path)
      .filter((node) => node.props.fill === '#ffff00')
    // Left edges sit one 4pt pad outside each strip: -2 on the wrapped line, 2 on the last.
    expect(fill?.props.d).toContain('L-2 2.9')
    expect(fill?.props.d).toContain('L2 32.3')
  })
})
