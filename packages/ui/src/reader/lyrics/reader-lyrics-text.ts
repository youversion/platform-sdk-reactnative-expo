import type { Block } from '../../scripture/parse-passage'
import { isPsalmTitle, visibleBlocks } from '../../scripture/parse-passage'
import { blocksInSpan } from '../../scripture/reference-passage'

/** Largest lyrics size before it steps down toward the reader size. Swift uses 26. */
const LYRIC_MAXIMUM = 26
/** Lyrics never draw smaller than this, even when the reader font is smaller. */
const LYRIC_FLOOR = 18

// Short and subtle: a verse change should read as a step, not an event (Swift swaps with no motion).
const MOTION_MS = 360
const MOTION_OVERLAP = 0.5
const MOTION_FADE = 0.75
const MOTION_MIN_SCALE = 0.96
const MOTION_TRAVEL = 24

export const LYRIC_VERSE_MOTION_MS = MOTION_MS

/** Faster playback moves through verses faster, so the change keeps pace with it. */
export function lyricVerseMotionMs(rate: number): number {
  return Math.round(MOTION_MS / Math.max(1, rate))
}
export const LYRIC_BACK_CLEARANCE = 48
export const LYRIC_BOTTOM_CLEARANCE = 12

/**
 * Five sizes from the lyrics maximum down to the reader font, with a floor of 18.
 * `maximum` is the already-scaled 26.
 */
export function lyricFontSizes(readerSize: number, maximum = LYRIC_MAXIMUM): number[] {
  const minimum = Math.max(LYRIC_FLOOR, readerSize)
  const largest = Math.max(minimum, maximum)
  const step = (largest - minimum) / 4
  const candidates = [largest, largest - step, (largest + minimum) / 2, minimum + step, minimum]
  const sizes: number[] = []
  for (const size of candidates) {
    const last = sizes[sizes.length - 1]
    if (last === undefined || Math.abs(last - size) >= 0.05) {
      sizes.push(size)
    }
  }
  return sizes
}

/** Holds the first and last lines for up to a second, then scrolls across the rest. */
export function lyricScrollFraction(position: number, start: number, end: number): number {
  const duration = end - start
  if (duration <= 0) {
    return 0
  }
  const hold = Math.min(1, duration / 4)
  const fraction = (position - start - hold) / (duration - 2 * hold)
  return Math.min(Math.max(fraction, 0), 1)
}

export type LyricVerseMotion = {
  opacity: number
  scale: number
  translateY: number
}

/** Scale and fade as one verse gives way to the next. Forward motion travels upward. */
export function lyricVerseMotion(
  elapsedMs: number,
  isOutgoing: boolean,
  movesBackward: boolean,
): LyricVerseMotion {
  const elapsed = clamp(elapsedMs / MOTION_MS)
  const span = 1 / (2 - MOTION_OVERLAP)
  const progress = isOutgoing ? clamp(elapsed / span) : clamp((elapsed - (1 - span)) / span)
  const eased = progress * progress * (3 - 2 * progress)
  const distance = isOutgoing ? eased : 1 - eased
  const visibility = isOutgoing ? 1 - progress : progress
  const direction = isOutgoing === movesBackward ? 1 : -1
  let translateY = direction * MOTION_TRAVEL * distance
  if (translateY === 0) {
    translateY = 0
  }
  return {
    opacity: clamp(visibility / MOTION_FADE),
    scale: 1 - (1 - MOTION_MIN_SCALE) * distance,
    translateY,
  }
}

export type LyricMotionFrames = {
  input: number[]
  opacity: number[]
  scale: number[]
  translateY: number[]
}

/** Samples the verse motion so a native animation can follow it. */
export function lyricVerseMotionFrames(
  isOutgoing: boolean,
  movesBackward: boolean,
  steps = 20,
): LyricMotionFrames {
  const frames: LyricMotionFrames = { input: [], opacity: [], scale: [], translateY: [] }
  for (let step = 0; step <= steps; step += 1) {
    const input = step / steps
    const motion = lyricVerseMotion(input * MOTION_MS, isOutgoing, movesBackward)
    frames.input.push(input)
    frames.opacity.push(motion.opacity)
    frames.scale.push(motion.scale)
    frames.translateY.push(motion.translateY)
  }
  return frames
}

/**
 * The verse Swift would draw: that verse's blocks, headlines off, footnote markers off,
 * verse numbers on. An empty verse list is the whole chapter.
 */
export function lyricBlocksForVerse(
  blocks: readonly Block[],
  book: string,
  chapter: string,
  verses: readonly number[],
): readonly Block[] {
  if (verses.length === 0) {
    return visibleBlocks(scriptureBlocks(blocks), { verseNumbers: true, notes: false })
  }
  let start = verses[0] ?? 1
  let end = start
  for (const verse of verses) {
    if (verse < start) {
      start = verse
    }
    if (verse > end) {
      end = verse
    }
  }
  const span = blocksInSpan(blocks, { book, chapter, verses: { start, end } }, false)
  return visibleBlocks(span, { verseNumbers: true, notes: false })
}

function scriptureBlocks(blocks: readonly Block[]): Block[] {
  const kept: Block[] = []
  for (const block of blocks) {
    if (block.heading && !isPsalmTitle(block)) {
      continue
    }
    kept.push(block)
  }
  return kept
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value))
}
