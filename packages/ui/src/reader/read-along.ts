import type { TimedVerse } from '../audio/bible-audio-clip'
import { displayedVerse } from './reader-audio-cues'
import type { LineBox } from '../scripture/verse-line'

/** Matches the Swift Read Along bar: 3pt capsule, 13pt into the leading margin. */
export const READ_ALONG_BAR_WIDTH = 3
export const READ_ALONG_BAR_INSET = 13
export const READ_ALONG_ANIMATION_MS = 250
const DECELERATION_MS = 120
const VISIBLE_SLOP = 1

export type ReadAlongBox = { y: number; height: number }

export type ReadAlongBlockMeasure = {
  index: number
  verses: readonly number[]
  y: number
  height: number
}

export type ReadAlongViewport = {
  scrollY: number
  height: number
  topPadding: number
  /** Height covered at the bottom of the Reader, by the open drawer or the host's tab bar. */
  coveredHeight: number
}

/**
 * How much of the chapter the open drawer covers. The drawer is anchored to
 * the reader, so space below the chapter — the bottom toolbar — is already
 * outside the scroll view and does not count.
 */
export function readAlongDrawerCoveredHeight(
  drawerHeight: number,
  reservedBelowChapter: number,
): number {
  return Math.max(0, drawerHeight - reservedBelowChapter)
}

/**
 * Drawer chrome Read Along uses for auto-scroll. `coveredHeight` is the open
 * drawer's overlap with the chapter, or the bottom inset when it is collapsed.
 */
export type ReaderAudioDrawerChrome = {
  /** Drawer mode is showing the chapter, not the focused Lyrics view. */
  active: boolean
  open: boolean
  coveredHeight: number
}

export type ReaderReadAlong = {
  verses: readonly number[]
  seekCount: number
  drawerOpen: boolean
  coveredHeight: number
}

/**
 * The verse or verse range the bar should mark. Uses the same cue rule as
 * Lyrics: verse 1 during the announcement, then the last cue whose start
 * is at or before the playback position.
 */
export function readAlongActiveVerse(
  verses: readonly TimedVerse[],
  seconds: number,
): TimedVerse | null {
  return displayedVerse(verses, seconds)
}

export function readerReadAlongFrom(
  chrome: ReaderAudioDrawerChrome | null,
  verses: readonly number[] | null,
  seekCount: number,
): ReaderReadAlong | null {
  if (chrome === null || !chrome.active || verses === null || verses.length === 0) {
    return null
  }
  return {
    verses,
    seekCount,
    drawerOpen: chrome.open,
    coveredHeight: chrome.coveredHeight,
  }
}

export function readAlongVerseFrame(
  active: readonly number[],
  blocks: readonly ReadAlongBlockMeasure[],
  lines: ReadonlyMap<number, ReadonlyMap<number, LineBox>>,
): ReadAlongBox | null {
  let top = Number.POSITIVE_INFINITY
  let bottom = Number.NEGATIVE_INFINITY
  let found = false
  for (const block of blocks) {
    const wanted = active.filter((verse) => block.verses.includes(verse))
    if (wanted.length === 0) {
      continue
    }
    const measured = lines.get(block.index)
    if (measured === undefined) {
      found = true
      top = Math.min(top, block.y)
      bottom = Math.max(bottom, block.y + block.height)
      continue
    }
    let usedLine = false
    for (const verse of wanted) {
      const box = measured.get(verse)
      if (box === undefined) {
        continue
      }
      usedLine = true
      found = true
      top = Math.min(top, block.y + box.y)
      bottom = Math.max(bottom, block.y + box.y + box.height)
    }
    if (!usedLine) {
      found = true
      top = Math.min(top, block.y)
      bottom = Math.max(bottom, block.y + block.height)
    }
  }
  if (!found || bottom <= top) {
    return null
  }
  return { y: top, height: bottom - top }
}

export type ReadAlongVisibleSpan = { top: number; bottom: number }

export function readAlongVisibleSpan(viewport: ReadAlongViewport): ReadAlongVisibleSpan {
  // Top padding scrolls with the content, so the visible top is the scroll offset.
  // topPadding still aligns the verse when auto-scroll pins it.
  return {
    top: viewport.scrollY,
    bottom: viewport.scrollY + viewport.height - viewport.coveredHeight,
  }
}

/** Oversized verses stay visible while any part of the bar is on screen. */
export function readAlongBarIsVisible(bar: ReadAlongBox, viewport: ReadAlongViewport): boolean {
  const { top, bottom } = readAlongVisibleSpan(viewport)
  const visibleHeight = bottom - top
  if (visibleHeight <= 0) {
    return false
  }
  if (bar.height > visibleHeight) {
    return bar.y + bar.height > top && bar.y < bottom
  }
  return bar.y >= top - VISIBLE_SLOP && bar.y + bar.height <= bottom + VISIBLE_SLOP
}

/** Pin the verse to the top. The gap shrinks so a verse that barely fits stays above the drawer. */
export function readAlongScrollY(bar: ReadAlongBox, viewport: ReadAlongViewport): number {
  const { top, bottom } = readAlongVisibleSpan(viewport)
  const spare = bottom - top - bar.height
  const gap = spare >= 0 ? Math.min(viewport.topPadding, spare) : viewport.topPadding
  return Math.max(0, bar.y - gap)
}

export function probeVersesForReadAlong(
  focus: readonly number[] | null,
  chapterVerses: readonly number[] | null,
): readonly number[] | null {
  if (chapterVerses === null || chapterVerses.length === 0) {
    return focus
  }
  if (focus === null || focus.length === 0) {
    return chapterVerses
  }
  const merged = new Set(focus)
  for (const verse of chapterVerses) {
    merged.add(verse)
  }
  return [...merged]
}

/**
 * Follows timed cues until the reader intentionally scrolls away.
 * A seek, including a backward skip, resumes following.
 */
export class ReadAlongFollow {
  private scrolling = false
  private lastMovement: number | null = null
  private previousSeek: number | null = null
  private suspended = false

  reset(): void {
    this.scrolling = false
    this.lastMovement = null
    this.previousSeek = null
    this.suspended = false
  }

  beginDrag(): void {
    this.scrolling = true
  }

  /**
   * Drag completion can precede the last scroll offset updates. A slow release may never fling, so
   * no momentum end follows; stop here if the verse is already off screen.
   */
  endDrag(now: number, visible: boolean): void {
    this.scrolling = false
    if (this.previousSeek === null) {
      this.lastMovement = null
      return
    }
    this.lastMovement = now
    if (!visible) {
      this.suspended = true
    }
  }

  trackDeceleration(now: number): void {
    if (this.lastMovement === null) {
      return
    }
    this.lastMovement = now - this.lastMovement < DECELERATION_MS ? now : null
  }

  settled(visible: boolean): void {
    this.scrolling = false
    this.lastMovement = null
    // A drag that ends with the bar off screen stops following, even when
    // no verse change arrived during the drag.
    this.suspended = !visible
  }

  shouldReveal(visible: boolean, cueChanged: boolean, seekCount: number, now = 0): boolean {
    const didSeek = this.previousSeek === null ? false : this.previousSeek !== seekCount
    this.previousSeek = seekCount
    if (didSeek) {
      this.lastMovement = null
    }
    if (didSeek || visible) {
      this.suspended = false
    } else if (this.scrolling || this.decelerating(now)) {
      this.suspended = true
    }
    return !visible && !this.suspended && (didSeek || cueChanged)
  }

  private decelerating(now: number): boolean {
    if (this.lastMovement === null) {
      return false
    }
    return now - this.lastMovement < DECELERATION_MS
  }
}

export function readAlongScrollTarget(
  follow: ReadAlongFollow,
  bar: ReadAlongBox,
  viewport: ReadAlongViewport,
  cueChanged: boolean,
  seekCount: number,
  now = 0,
): number | null {
  const visible = readAlongBarIsVisible(bar, viewport)
  if (!follow.shouldReveal(visible, cueChanged, seekCount, now)) {
    return null
  }
  return readAlongScrollY(bar, viewport)
}
