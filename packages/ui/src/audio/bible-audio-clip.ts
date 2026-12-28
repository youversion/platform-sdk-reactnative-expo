import { expandPassageId } from '@youversion/platform-react-native-expo-core'

import type { AudioBiblePassage, BibleAudioClip } from './bible-audio-types'

export type AudioTimingCue = {
  passageId: string
  startSeconds: number
  endSeconds: number
}

type TimedCue = {
  numbers: number[]
  startSeconds: number
  endSeconds: number
}

export function audioPassageFromReference(
  reference: string,
  versionId: number,
): AudioBiblePassage | null {
  const expanded = expandPassageId(reference)
  if (expanded === null) {
    return null
  }
  const verseStart = expanded.verses[0]
  const verseEnd = expanded.verses[expanded.verses.length - 1]
  if (verseStart === undefined || verseEnd === undefined) {
    return null
  }
  const chapter = Number(expanded.chapter)
  if (!Number.isInteger(chapter) || chapter < 1) {
    return null
  }
  return {
    reference,
    versionId,
    bookId: expanded.book,
    chapter,
    verseStart,
    verseEnd,
  }
}

export function clipForPassage(
  passage: AudioBiblePassage,
  url: string,
  cues: readonly AudioTimingCue[],
): BibleAudioClip | null {
  const { verseStart, verseEnd } = passage
  if (verseStart < 1 || verseEnd < verseStart || verseEnd >= Number.MAX_SAFE_INTEGER) {
    return null
  }
  const verseNumbers = new Set<number>()
  for (let verse = verseStart; verse <= verseEnd; verse++) {
    verseNumbers.add(verse)
  }
  return timedClip(passage, url, cues, verseNumbers)
}

function timedClip(
  passage: AudioBiblePassage,
  url: string,
  cues: readonly AudioTimingCue[],
  verseNumbers: Set<number>,
): BibleAudioClip | null {
  const prefix = `${passage.bookId}.${passage.chapter}.`
  const eligible: TimedCue[] = []
  for (const cue of cues) {
    if (
      !Number.isFinite(cue.startSeconds) ||
      !Number.isFinite(cue.endSeconds) ||
      cue.startSeconds < 0 ||
      cue.endSeconds <= cue.startSeconds
    ) {
      continue
    }
    const numbers = verseNumbersInChapter(cue.passageId, prefix)
    if (numbers === null || !numbers.every((verse) => verseNumbers.has(verse))) {
      continue
    }
    eligible.push({
      numbers,
      startSeconds: cue.startSeconds,
      endSeconds: cue.endSeconds,
    })
  }
  eligible.sort((left, right) => left.startSeconds - right.startSeconds)

  const exact = eligible.find((cue) => sameVerseSet(cue.numbers, verseNumbers))
  const path = exact === undefined ? completePath(eligible, verseNumbers) : [exact]
  const firstCue = path?.[0]
  const lastCue = path?.at(-1)
  if (firstCue === undefined || lastCue === undefined) {
    return null
  }
  let smallest = Infinity
  for (const verse of verseNumbers) {
    if (verse < smallest) {
      smallest = verse
    }
  }
  return {
    url,
    startSeconds: smallest === 1 ? 0 : firstCue.startSeconds,
    endSeconds: lastCue.endSeconds,
  }
}

function verseNumbersInChapter(passageId: string, chapterPrefix: string): number[] | null {
  if (!passageId.startsWith(chapterPrefix)) {
    return null
  }
  const parts = passageId.split(/[-+]/)
  const verses: number[] = []
  for (const part of parts) {
    const verseText = part.startsWith(chapterPrefix) ? part.slice(chapterPrefix.length) : part
    const verse = Number(verseText)
    if (!Number.isInteger(verse)) {
      return null
    }
    verses.push(verse)
  }
  if (parts.length !== verses.length) {
    return null
  }
  const first = verses[0]
  const last = verses[verses.length - 1]
  if (first === undefined || last === undefined) {
    return null
  }
  if (!(first > 0 && first <= last && last < Number.MAX_SAFE_INTEGER)) {
    return null
  }
  if (passageId.includes('+')) {
    if (passageId.includes('-')) {
      return null
    }
    for (let index = 1; index < verses.length; index++) {
      const previous = verses[index - 1]
      const current = verses[index]
      if (previous === undefined || current === undefined || !(previous < current)) {
        return null
      }
    }
    return verses
  }
  if (verses.length > 2) {
    return null
  }
  const filled: number[] = []
  for (let verse = first; verse <= last; verse++) {
    filled.push(verse)
  }
  return filled
}

function sameVerseSet(numbers: readonly number[], verseNumbers: Set<number>): boolean {
  if (numbers.length !== verseNumbers.size) {
    return false
  }
  return numbers.every((verse) => verseNumbers.has(verse))
}

export type TimedVerse = {
  verses: number[]
  startSeconds: number
  endSeconds: number
}

/** Whole-chapter playback. Verse 1 starts at the beginning of the file so the announcement plays. */
export function timedChapterPlayback(
  bookId: string,
  chapter: number,
  verseNumbers: ReadonlySet<number>,
  url: string,
  cues: readonly AudioTimingCue[],
): { clip: BibleAudioClip; verses: TimedVerse[] } | null {
  if (verseNumbers.size === 0) {
    return null
  }
  const prefix = `${bookId}.${chapter}.`
  const eligible: TimedCue[] = []
  for (const cue of cues) {
    if (
      !Number.isFinite(cue.startSeconds) ||
      !Number.isFinite(cue.endSeconds) ||
      cue.startSeconds < 0 ||
      cue.endSeconds <= cue.startSeconds
    ) {
      continue
    }
    const numbers = verseNumbersInChapter(cue.passageId, prefix)
    if (numbers === null || !numbers.every((verse) => verseNumbers.has(verse))) {
      continue
    }
    eligible.push({
      numbers,
      startSeconds: cue.startSeconds,
      endSeconds: cue.endSeconds,
    })
  }
  eligible.sort((left, right) => left.startSeconds - right.startSeconds)
  const path = completePath(eligible, new Set(verseNumbers))
  const firstCue = path?.[0]
  const lastCue = path?.at(-1)
  if (path === null || firstCue === undefined || lastCue === undefined) {
    return null
  }
  let smallest = Infinity
  for (const verse of verseNumbers) {
    if (verse < smallest) {
      smallest = verse
    }
  }
  return {
    clip: {
      url,
      startSeconds: smallest === 1 ? 0 : firstCue.startSeconds,
      endSeconds: lastCue.endSeconds,
    },
    verses: path.map((cue) => ({
      verses: cue.numbers,
      startSeconds: cue.startSeconds,
      endSeconds: cue.endSeconds,
    })),
  }
}

function completePath(cues: readonly TimedCue[], requested: Set<number>): TimedCue[] | null {
  const cuesByVerse = new Map<number, number[]>()
  for (let index = 0; index < cues.length; index++) {
    const cue = cues[index]
    if (cue === undefined) {
      continue
    }
    const first = cue.numbers[0]
    if (first === undefined) {
      continue
    }
    const grouped = cuesByVerse.get(first)
    if (grouped === undefined) {
      cuesByVerse.set(first, [index])
    } else {
      grouped.push(index)
    }
  }
  const deadEnds = new Set<string>()

  const search = (remaining: Set<number>, previous: number | null): TimedCue[] | null => {
    if (remaining.size === 0) {
      return []
    }
    let first = Infinity
    for (const verse of remaining) {
      if (verse < first) {
        first = verse
      }
    }
    const remainingKey = [...remaining].sort((left, right) => left - right).join(',')
    const stepKey = `${remainingKey}|${previous ?? ''}`
    if (deadEnds.has(stepKey)) {
      return null
    }
    const candidates = cuesByVerse.get(first) ?? []
    for (const index of candidates) {
      const cue = cues[index]
      if (cue === undefined || !cue.numbers.every((verse) => remaining.has(verse))) {
        continue
      }
      if (previous !== null) {
        const prior = cues[previous]
        if (
          prior === undefined ||
          cue.startSeconds < prior.startSeconds ||
          cue.endSeconds <= prior.endSeconds
        ) {
          continue
        }
      }
      const nextRemaining = new Set(remaining)
      for (const verse of cue.numbers) {
        nextRemaining.delete(verse)
      }
      const tail = search(nextRemaining, index)
      if (tail !== null) {
        return [cue, ...tail]
      }
    }
    deadEnds.add(stepKey)
    return null
  }

  return search(requested, null)
}
