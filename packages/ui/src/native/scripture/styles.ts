// USFM block and character styles from the Swift reader
// (`BibleVersionRenderingStyles.swift`). Native beats Web: where the format
// tool disagrees, Swift wins.

import { READER_LINE_SPACING } from '../../stores/types/reader-line-spacing'

type Weight = 400 | 500 | 700

type BlockRule = {
  align?: 'center' | 'right' | 'end'
  /** Multiple of the reader font size. */
  size?: number
  weight?: Weight
  italic?: boolean
  smallCaps?: boolean
  /** Margins in em. */
  mT?: number
  mB?: number
  /** First-line indent units (0.75em each) and whole-block indent units (8pt each). */
  first?: number
  head?: number
}

const TITLE = { size: 1.17, weight: 500 } as const
const SUBTITLE = { size: 1, weight: 500 } as const

const BLOCK_RULES = new Map<string, BlockRule>([
  ['p', { mB: 0.6, first: 1, head: 0 }],
  ['ip', { mB: 0.6, first: 1, head: 0 }],
  ['m', { mT: 0.5, mB: 0.5, first: 0, head: 0 }],
  ['im', { mT: 0.5, mB: 0.5, first: 0, head: 0 }],
  ['pi', { mT: 0.5, mB: 0.5, first: 0, head: 0 }],
  ['pi1', { mB: 0.6, first: 1, head: 2 }],
  ['ipi', { mB: 0.6, first: 1, head: 2 }],
  ['iex', { first: 1, head: 0 }],
  ['imi', { mB: 0.6, first: 0, head: 2 }],
  ['imq', { italic: true, mT: 1, mB: 1, first: 0, head: 2 }],
  ['ipq', { italic: true, first: 1, head: 2 }],
  ['ipr', { italic: true, align: 'right' }],
  ['pi2', { first: 1, head: 4 }],
  ['pi3', { first: 1, head: 6 }],
  ['pm', { mT: 0.5, mB: 0.5, first: 0, head: 2 }],
  ['pmc', { mT: 0.5, mB: 0.5, first: 0, head: 2 }],
  ['pmo', { mT: 0.5, mB: 0.5, first: 0, head: 2 }],
  ['pmr', { align: 'right', mB: 0.5 }],
  ['pr', { align: 'right' }],
  ['cls', { align: 'right' }],
  ['pc', { align: 'center', smallCaps: true, mB: 0.6 }],
  ['po', { mT: 0.25, mB: 0.25, first: 1 }],
  ['q', { first: 0, head: 2 }],
  ['q1', { first: 0, head: 2 }],
  ['q2', { first: 0, head: 4 }],
  ['q3', { first: 0, head: 6 }],
  ['q4', { first: 0, head: 8 }],
  ['iq', { first: 0, head: 2 }],
  ['iq1', { first: 0, head: 2 }],
  ['iq2', { first: 0, head: 4 }],
  ['iq3', { first: 0, head: 6 }],
  ['iq4', { first: 0, head: 8 }],
  ['qm', { mT: 0.5, mB: 0.5, first: 0, head: 0 }],
  ['qm1', { mT: 0.5, mB: 0.5, first: 0, head: 2 }],
  ['qm2', { mT: 0.5, mB: 0.5, first: 0, head: 4 }],
  ['qm3', { mT: 0.5, mB: 0.5, first: 0, head: 6 }],
  ['qm4', { mT: 0.5, mB: 0.5, first: 0, head: 8 }],
  ['qa', { ...TITLE, italic: true, mT: 0.5, mB: 0.5, head: 0 }],
  ['qc', { align: 'center', mT: 0, mB: 0 }],
  ['qd', { italic: true }],
  ['qr', { align: 'right', italic: true }],
  // A Selah pause is lifted onto its own line. `end` is the trailing edge.
  ['qs', { align: 'end' }],
  ['li', { first: 0, head: 2 }],
  ['li1', { first: 0, head: 2 }],
  ['ili', { first: 0, head: 2 }],
  ['ili1', { first: 0, head: 2 }],
  ['li2', { first: 0, head: 4 }],
  ['ili2', { first: 0, head: 4 }],
  ['li3', { first: 0, head: 6 }],
  ['ili3', { first: 0, head: 6 }],
  ['li4', { first: 0, head: 8 }],
  ['ili4', { first: 0, head: 8 }],
  ['lim', { first: 0, head: 2 }],
  ['lim1', { first: 0, head: 2 }],
  ['mi', { first: 0, head: 2 }],
  ['lh', { mT: 0.5, first: 1 }],
  ['io', { head: 2 }],
  ['io1', { head: 2 }],
  ['io2', { head: 3 }],
  ['io3', { head: 4 }],
  ['io4', { head: 5 }],
  ['nb', { first: 0, head: 0 }],
  ['d', { align: 'center', italic: true, mT: 0.6, mB: 1.2 }],
  ['cd', { italic: true }],
  ['s', { ...TITLE, mT: 0, mB: 0.25, first: 0, head: 0 }],
  ['s1', { ...TITLE, mT: 0, mB: 0.25, first: 0, head: 0 }],
  ['s2', { ...SUBTITLE, italic: true, mT: 0.5, mB: 0.5, first: 0, head: 0 }],
  ['s3', { ...SUBTITLE, italic: true, mT: 0.5, mB: 0.5, first: 0, head: 0 }],
  ['s4', { ...SUBTITLE, italic: true, mT: 0.5, mB: 0.5, first: 0, head: 0 }],
  ['sp', { ...TITLE, italic: true, mT: 0.5, mB: 0.5, first: 0, head: 0 }],
  ['sr', { ...SUBTITLE, align: 'center', mB: 0.25 }],
  ['r', { align: 'center', italic: true, mT: 0, mB: 0.25 }],
  ['mr', { ...TITLE, align: 'center', italic: true, mT: 0, mB: 0.6 }],
  ['ms', { ...SUBTITLE, align: 'center', mT: 0, mB: 0.6 }],
  ['ms1', { ...TITLE, align: 'center', mT: 0.5, mB: 0.5 }],
  ['ms2', { ...SUBTITLE, align: 'center', mT: 0.5, mB: 0.5 }],
  ['ms3', { ...SUBTITLE, align: 'center', mT: 0.5, mB: 0.5 }],
  ['ms4', { ...SUBTITLE, align: 'center', mT: 0.5, mB: 0.5 }],
  ['mt', { ...TITLE, align: 'center', mT: 0.25, mB: 0.5 }],
  ['mt1', { ...TITLE, align: 'center', mT: 0.25, mB: 0.5 }],
  ['mt2', { ...TITLE, align: 'center', italic: true, mB: 0.25 }],
  ['imt', { ...TITLE, align: 'center' }],
  ['imt1', { size: 1.17, weight: 700, align: 'center', mT: 1, mB: 0.25 }],
  ['imt2', { size: 1.08, italic: true, align: 'center', mT: 0.5, mB: 0.25 }],
  ['imt3', { align: 'center', mT: 0.15, mB: 0.15 }],
  ['imt4', { italic: true, align: 'center', mT: 0.15, mB: 0.15 }],
  ['imte', { size: 1.6, weight: 700, align: 'center', mT: 1, mB: 0.25 }],
  ['imte1', { size: 1.6, weight: 700, align: 'center', mT: 1, mB: 0.25 }],
  ['imte2', { size: 1.3, italic: true, align: 'center', mT: 0.5, mB: 0.15 }],
  ['is', { ...SUBTITLE, align: 'center', mT: 0.5 }],
  ['is1', { size: 1.17, weight: 700, align: 'center', mT: 0.5, mB: 0.5 }],
  ['is2', { weight: 700, align: 'center', mT: 0.5, mB: 0.5 }],
  ['iot', { weight: 700, align: 'center', mT: 0.5, mB: 0.5 }],
  ['yv-h', { first: 0 }],
  ['yvh', { first: 0 }],
])

export type ResolvedBlock = {
  size: number
  weight: Weight
  italic: boolean
  smallCaps: boolean
  align: 'left' | 'center' | 'right' | 'end'
  /** Em margins before collapse; `bottom` excludes the line-spacing leading. */
  top: number
  bottom: number
  firstIndent: number
  headIndent: number
  /** Room each side of a centred or right-aligned block, before the highlight end room. */
  alignInset: { start: number; end: number }
}

// Swift aligns a block inside `HStack { Spacer(); text; Spacer() }`; each spacer keeps
// its 8pt minimum (a stack adds no spacing beside a spacer), so the text never reaches the gutter.
const SPACER_INSET = 8

/** Merges every class's rule, later classes winning, then resolves pt values for font size `F`. */
export function resolveBlock(classes: readonly string[], fontSize: number): ResolvedBlock {
  const rule: BlockRule = {}
  for (const name of classes) {
    Object.assign(rule, BLOCK_RULES.get(name))
  }
  // `r` and `cd` inside a `yv-h` header are the medium italic line.
  if ((classes.includes('r') || classes.includes('cd')) && classes.includes('yv-h')) {
    rule.weight = 500
  }
  const centred = rule.align === 'center'
  return {
    size: fontSize * (rule.size ?? 1),
    weight: rule.weight ?? 400,
    italic: rule.italic ?? false,
    smallCaps: rule.smallCaps ?? false,
    align: rule.align ?? 'left',
    top: rule.mT ?? 0,
    bottom: rule.mB ?? 0,
    // Swift pads the first line with 3 no-break spaces per unit, capped at 24.
    firstIndent: centred ? 0 : fontSize * 0.25 * Math.min(Math.max((rule.first ?? 0) * 3, 0), 24),
    headIndent: centred ? 0 : 8 * (rule.head ?? 0),
    alignInset: {
      start: rule.align === undefined ? 0 : SPACER_INSET,
      end: centred ? SPACER_INSET : 0,
    },
  }
}

/** CSS-style collapse: the larger of the two margins, the first block flush. */
export function collapsedMarginTop(
  block: ResolvedBlock,
  previous: ResolvedBlock | null,
  fontSize: number,
): number {
  if (previous === null) {
    return 0
  }
  return Math.max(0, block.top - previous.bottom) * fontSize
}

// Swift adds F*frac of leading to the font's natural line (~1.24F for the serif, measured at
// 18pt); the store keeps the Web multiplier, so each step maps to Swift's fraction.
const NATURAL_LINE = 1.24

/** Line height as a multiple of the font size. */
export function lineMultiple(lineSpacing: number): number {
  switch (lineSpacing) {
    case READER_LINE_SPACING.SM:
      return NATURAL_LINE + 0.3
    case READER_LINE_SPACING.LG:
      return NATURAL_LINE + 0.6
    default:
      return NATURAL_LINE + 0.4
  }
}

/** The leading in one RN line box. RN splits it above and below each line; Swift puts it only between lines. */
export function lineLeading(fontSize: number, multiple: number): number {
  return fontSize * (multiple - NATURAL_LINE)
}

/**
 * Swift pads each block by the leading SwiftUI leaves off its last line; RN's
 * lineHeight already includes it, so only the margin remains.
 */
export function blockMarginBottom(block: ResolvedBlock, fontSize: number): number {
  return block.bottom * fontSize
}

export type ResolvedChars = {
  wordsOfJesus: boolean
  smallCaps: boolean
  /** `null` inherits the block's slant. */
  italic: boolean | null
  weight: Weight | null
  /** Multiple of the block size, or `null` to inherit. */
  scale: number | null
  /** Sits on the verse-number baseline offset. */
  raised: boolean
}

const ITALIC = new Set([
  'tl',
  'it',
  'add',
  'em',
  'fq',
  'fqa',
  'qac',
  'qs',
  'qt',
  'bk',
  'sig',
  'litl',
  'sls',
  'iqt',
])

export function resolveChars(classes: readonly string[]): ResolvedChars {
  const chars: ResolvedChars = {
    wordsOfJesus: false,
    smallCaps: false,
    italic: null,
    weight: null,
    scale: null,
    raised: false,
  }
  for (const name of classes) {
    if (name === 'wj') {
      chars.wordsOfJesus = true
    } else if (name === 'nd' || name === 'sc') {
      chars.smallCaps = true
    } else if (ITALIC.has(name)) {
      chars.italic = true
    } else if (name === 'bd' || name === 'k' || name === 'fr') {
      chars.weight = 700
    } else if (name === 'pn') {
      // Swift sets a proper name in the plain body face, even inside a styled block.
      chars.weight = 400
      chars.italic = false
    } else if (name === 'bdit' || name === 'fk' || name === 'fl') {
      chars.weight = 500
      chars.italic = true
    } else if (name === 'rq') {
      chars.italic = true
      chars.scale = 0.83
    } else if (name === 'ord' || name === 'fv' || name === 'sup') {
      chars.scale = LABEL_SCALE
      chars.raised = true
    }
  }
  return chars
}

/** Verse numbers and superscripts, as a multiple of the reader size. */
export const LABEL_SCALE = 0.65
