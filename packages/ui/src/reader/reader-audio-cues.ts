import type { TimedVerse } from '../audio/bible-audio-clip'

/** Shows verse 1 during the announcement and holds a verse until the next cue starts. */
export function displayedVerse(
  verses: readonly TimedVerse[],
  seconds: number,
): TimedVerse | null {
  let shown: TimedVerse | null = null
  for (const verse of verses) {
    if (verse.startSeconds <= seconds) {
      shown = verse
    }
  }
  if (shown !== null) {
    return shown
  }
  return verses[0] ?? null
}

/**
 * The next or previous cue. During the announcement, Next skips verse 1
 * because that verse is already on screen.
 */
export function adjacentVerse(
  verses: readonly TimedVerse[],
  seconds: number,
  isNext: boolean,
): TimedVerse | null {
  if (isNext) {
    const first = verses[0]
    const anchor = first === undefined ? seconds : Math.max(seconds, first.startSeconds)
    for (const verse of verses) {
      if (verse.startSeconds > anchor) {
        return verse
      }
    }
    return null
  }
  const active = verses.find((verse) => verse.startSeconds <= seconds && seconds < verse.endSeconds)
  const anchor = active === undefined ? seconds : active.startSeconds
  let previous: TimedVerse | null = null
  for (const verse of verses) {
    if (verse.startSeconds < anchor) {
      previous = verse
    }
  }
  return previous
}

export function verseContains(verse: TimedVerse, number: number): boolean {
  return verse.verses.includes(number)
}
