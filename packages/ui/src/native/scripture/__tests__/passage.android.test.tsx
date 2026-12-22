/**
 * Layer 3 — Android passage paint. This file loads `passage` after
 * `Platform.OS` is Android, so a module-level iOS-only trim gate fails here.
 */
import { fireEvent, render, screen } from '@testing-library/react-native'
import { Platform, StyleSheet } from 'react-native'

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
    return style?.height === 1 && style.overflow === 'hidden' && style.position === 'absolute'
  })
  const boxes = strips.map((strip) => {
    const { left, width, top } = StyleSheet.flatten(strip.props.style)
    return { left, width, top }
  })
  return [...new Map(boxes.map((box) => [`${box.top}:${box.left}:${box.width}`, box])).values()]
}

describe('Android space probe', () => {
  afterAll(() => {
    jest.restoreAllMocks()
  })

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

    const sideCovers = [
      ...new Map(
        screen.root
          .findAll((node) => {
            const style = StyleSheet.flatten(node.props.style)
            return (
              style?.backgroundColor === LOOK.background &&
              style.position === 'absolute' &&
              (style.height ?? 0) > 1 &&
              (style.width ?? 0) < 240
            )
          })
          .map((cover) => {
            const { left, width, top } = StyleSheet.flatten(cover.props.style)
            return [`${top}:${left}:${width}`, { left, width, top }] as const
          }),
      ).values(),
    ]
    expect(sideCovers).toEqual([
      { left: 200, width: 40, top: expect.any(Number) },
      { left: 0, width: 4, top: expect.any(Number) },
      { left: 204, width: 36, top: expect.any(Number) },
    ])
  })
})
