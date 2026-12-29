import { timedChapterPlayback } from '../../audio/bible-audio-clip'
import {
  ReadAlongFollow,
  probeVersesForReadAlong,
  readAlongActiveVerse,
  readAlongBarIsVisible,
  readAlongDrawerCoveredHeight,
  readAlongScrollTarget,
  readAlongScrollY,
  readAlongVerseFrame,
  readerReadAlongFrom,
  type ReadAlongViewport,
} from '../read-along'

const JOHN_CUES = [
  { passageId: 'JHN.1.1', startSeconds: 12, endSeconds: 20 },
  { passageId: 'JHN.1.2', startSeconds: 20, endSeconds: 30 },
  { passageId: 'JHN.1.3', startSeconds: 30, endSeconds: 40 },
]

/** NIV John 1 Listener's Bible: verse 1 cue starts after the opening words (YPE-6873). */
const VERSE_ONE_CLIP_CUES = [
  { passageId: 'JHN.1.1', startSeconds: 0.64, endSeconds: 7.08 },
  { passageId: 'JHN.1.2', startSeconds: 7.08, endSeconds: 12 },
]

function timed(cues: typeof JOHN_CUES, verses: readonly number[] = [1, 2, 3]) {
  const playback = timedChapterPlayback(
    'JHN',
    1,
    new Set(verses),
    'https://audio.test/john.mp3',
    cues,
  )
  if (playback === null) {
    throw new Error('expected a timed chapter')
  }
  return playback.verses
}

const VIEWPORT: ReadAlongViewport = {
  scrollY: 0,
  height: 400,
  topPadding: 16,
  coveredHeight: 0,
}

describe('readAlongActiveVerse', () => {
  it('shows verse 1 during the announcement and at the verse 1 cue', () => {
    const verses = timed(JOHN_CUES)
    expect(readAlongActiveVerse(verses, 0)?.verses).toEqual([1])
    expect(readAlongActiveVerse(verses, 11.9)?.verses).toEqual([1])
    expect(readAlongActiveVerse(verses, 12)?.verses).toEqual([1])
  })

  it('moves to the next verse at the cue boundary', () => {
    const verses = timed(JOHN_CUES)
    expect(readAlongActiveVerse(verses, 19.99)?.verses).toEqual([1])
    expect(readAlongActiveVerse(verses, 20)?.verses).toEqual([2])
    expect(readAlongActiveVerse(verses, 30)?.verses).toEqual([3])
  })

  it('updates on a seek, including a backward skip', () => {
    const verses = timed(JOHN_CUES)
    expect(readAlongActiveVerse(verses, 35)?.verses).toEqual([3])
    expect(readAlongActiveVerse(verses, 20)?.verses).toEqual([2])
    expect(readAlongActiveVerse(verses, 12)?.verses).toEqual([1])
  })

  it('marks verse 1 after a direct seek to its cue, even when that cue is late', () => {
    const verses = timed(VERSE_ONE_CLIP_CUES, [1, 2])
    expect(readAlongActiveVerse(verses, 0)?.verses).toEqual([1])
    expect(readAlongActiveVerse(verses, 0.64)?.verses).toEqual([1])
    expect(readAlongActiveVerse(verses, 7.08)?.verses).toEqual([2])
    expect(readAlongActiveVerse(verses, 0.64)?.verses).toEqual([1])
  })
})

describe('readAlongVerseFrame', () => {
  const blocks = [
    { index: 0, verses: [1, 2], y: 40, height: 80 },
    { index: 1, verses: [3], y: 140, height: 40 },
  ]

  it('uses the verse line when the paragraph has been measured', () => {
    const lines = new Map([[0, new Map([[2, { y: 32, height: 32 }]])]])
    expect(readAlongVerseFrame([2], blocks, lines)).toEqual({ y: 72, height: 32 })
  })

  it('falls back to the block when the verse line is not ready', () => {
    expect(readAlongVerseFrame([3], blocks, new Map())).toEqual({ y: 140, height: 40 })
  })

  it('unions verses that share a cue', () => {
    const lines = new Map([
      [
        0,
        new Map([
          [1, { y: 0, height: 32 }],
          [2, { y: 32, height: 32 }],
        ]),
      ],
    ])
    expect(readAlongVerseFrame([1, 2], blocks, lines)).toEqual({ y: 40, height: 64 })
  })
})

describe('readAlongBarIsVisible', () => {
  it('treats a bar inside the viewport as visible', () => {
    expect(readAlongBarIsVisible({ y: 40, height: 32 }, VIEWPORT)).toBe(true)
  })

  it('treats a bar in the top padding as visible', () => {
    // Padding scrolls with the content, so 8 points below the viewport top is on screen.
    expect(readAlongBarIsVisible({ y: 8, height: 32 }, VIEWPORT)).toBe(true)
  })

  it('treats a bar covered by the open drawer as hidden', () => {
    expect(
      readAlongBarIsVisible({ y: 340, height: 40 }, { ...VIEWPORT, coveredHeight: 120 }),
    ).toBe(false)
  })

  it('keeps an oversized verse visible while the reader is inside it', () => {
    expect(readAlongBarIsVisible({ y: 0, height: 900 }, { ...VIEWPORT, scrollY: 200 })).toBe(true)
    expect(readAlongBarIsVisible({ y: 0, height: 100 }, { ...VIEWPORT, scrollY: 200 })).toBe(false)
  })
})

describe('readAlongScrollTarget', () => {
  it('does not scroll when the bar is already visible', () => {
    const follow = new ReadAlongFollow()
    expect(
      readAlongScrollTarget(follow, { y: 40, height: 32 }, VIEWPORT, true, 0),
    ).toBeNull()
  })

  it('scrolls a drawer-covered verse to the top of the visible Reader', () => {
    const follow = new ReadAlongFollow()
    const viewport = { ...VIEWPORT, coveredHeight: 160 }
    expect(readAlongScrollTarget(follow, { y: 300, height: 40 }, viewport, true, 0)).toBe(
      readAlongScrollY({ y: 300, height: 40 }, viewport),
    )
  })

  it('shrinks the top gap so a verse that barely fits stays above the drawer', () => {
    const viewport = { scrollY: 0, height: 400, topPadding: 16, coveredHeight: 160 }
    const bar = { y: 316, height: 232 }
    const scrollY = readAlongScrollTarget(new ReadAlongFollow(), bar, viewport, true, 0)
    expect(scrollY).toBe(308)
    expect(readAlongBarIsVisible(bar, { ...viewport, scrollY: 308 })).toBe(true)
  })

  it('keeps the top gap for a verse taller than the visible area', () => {
    const viewport = { scrollY: 0, height: 400, topPadding: 16, coveredHeight: 160 }
    expect(readAlongScrollY({ y: 316, height: 300 }, viewport)).toBe(300)
  })

  it('scrolls a verse out from under the tab bar when the drawer is collapsed', () => {
    const viewport = { ...VIEWPORT, coveredHeight: 83 }
    const bar = { y: viewport.scrollY + viewport.height - 60, height: 40 }
    expect(readAlongScrollTarget(new ReadAlongFollow(), bar, viewport, true, 0)).toBe(
      bar.y - viewport.topPadding,
    )
  })

  it('scrolls up after a backward skip when the earlier verse is off screen', () => {
    const follow = new ReadAlongFollow()
    const viewport = { ...VIEWPORT, scrollY: 400 }
    expect(readAlongScrollTarget(follow, { y: 40, height: 32 }, viewport, true, 0)).toBe(24)
    expect(readAlongScrollTarget(follow, { y: 40, height: 32 }, viewport, true, 1)).toBe(24)
  })

  it('does not fight a manual scroll away from the verse', () => {
    const follow = new ReadAlongFollow()
    const viewport = { ...VIEWPORT, scrollY: 400 }
    follow.shouldReveal(true, true, 0)
    follow.beginDrag()
    expect(readAlongScrollTarget(follow, { y: 40, height: 32 }, viewport, true, 0)).toBeNull()
    follow.endDrag(0, false)
    follow.settled(false)
    expect(readAlongScrollTarget(follow, { y: 40, height: 32 }, viewport, true, 0, 1000)).toBeNull()
    expect(readAlongScrollTarget(follow, { y: 40, height: 32 }, viewport, false, 1, 1000)).toBe(24)
  })
})

describe('ReadAlongFollow', () => {
  it('reveals only a new offscreen cue', () => {
    const follow = new ReadAlongFollow()
    expect(follow.shouldReveal(true, true, 0)).toBe(false)
    expect(follow.shouldReveal(false, false, 0)).toBe(false)
    expect(follow.shouldReveal(false, true, 0)).toBe(true)
  })

  it('resumes following after a seek or a return to the verse', () => {
    const follow = new ReadAlongFollow()
    follow.beginDrag()
    expect(follow.shouldReveal(false, false, 0)).toBe(false)
    follow.settled(false)
    expect(follow.shouldReveal(false, true, 0)).toBe(false)
    expect(follow.shouldReveal(true, false, 0)).toBe(false)
    expect(follow.shouldReveal(false, true, 0)).toBe(true)
  })

  it('does not follow the next verse after a manual scroll has settled away', () => {
    const follow = new ReadAlongFollow()
    expect(follow.shouldReveal(true, true, 0)).toBe(false)
    follow.beginDrag()
    follow.endDrag(0, false)
    follow.settled(false)
    expect(follow.shouldReveal(false, true, 0, 1000)).toBe(false)
    expect(follow.shouldReveal(false, false, 1, 1000)).toBe(true)
  })

  it('still reveals the first cue after a drag that finished before playback', () => {
    const follow = new ReadAlongFollow()
    follow.beginDrag()
    follow.endDrag(0, false)
    expect(follow.shouldReveal(false, true, 0, 0)).toBe(true)
  })

  it('does not treat the first sample as a seek', () => {
    const follow = new ReadAlongFollow()
    follow.beginDrag()
    expect(follow.shouldReveal(false, true, 3)).toBe(false)
    follow.endDrag(0, false)
    expect(follow.shouldReveal(false, true, 3)).toBe(false)
    expect(follow.shouldReveal(false, false, 4)).toBe(true)
  })

  it('stops following after a drag off the verse that never flings', () => {
    const follow = new ReadAlongFollow()
    expect(follow.shouldReveal(true, true, 0)).toBe(false)
    follow.beginDrag()
    follow.endDrag(0, false)
    expect(follow.shouldReveal(false, true, 0, 1000)).toBe(false)
  })

  it('keeps following when a fling lands back on the verse', () => {
    const follow = new ReadAlongFollow()
    expect(follow.shouldReveal(true, true, 0)).toBe(false)
    follow.beginDrag()
    follow.endDrag(0, false)
    follow.beginDrag()
    follow.settled(true)
    expect(follow.shouldReveal(false, true, 0, 1000)).toBe(true)
  })

  it('suspends following while a swipe is still coasting', () => {
    const follow = new ReadAlongFollow()
    expect(follow.shouldReveal(true, true, 0)).toBe(false)
    follow.beginDrag()
    follow.endDrag(0, true)
    follow.trackDeceleration(90)
    expect(follow.shouldReveal(false, false, 0, 180)).toBe(false)
    expect(follow.shouldReveal(false, true, 0, 1000)).toBe(false)
    expect(follow.shouldReveal(false, false, 1, 1000)).toBe(true)
  })
})

describe('readAlongDrawerCoveredHeight', () => {
  it('counts only the drawer that overlaps the chapter', () => {
    expect(readAlongDrawerCoveredHeight(240, 140)).toBe(100)
  })

  it('covers nothing when the drawer sits entirely below the chapter', () => {
    expect(readAlongDrawerCoveredHeight(120, 140)).toBe(0)
  })

  it('uses the full drawer height when nothing sits below the chapter', () => {
    expect(readAlongDrawerCoveredHeight(240, 0)).toBe(240)
  })
})

describe('readerReadAlongFrom', () => {
  it('stays off until drawer mode is active', () => {
    expect(readerReadAlongFrom(null, [1], 0)).toBeNull()
    expect(
      readerReadAlongFrom({ active: false, open: true, coveredHeight: 200 }, [1], 0),
    ).toBeNull()
  })

  it('passes on the covered height with the drawer open or collapsed', () => {
    expect(
      readerReadAlongFrom({ active: true, open: true, coveredHeight: 240 }, [2], 3),
    ).toEqual({
      verses: [2],
      seekCount: 3,
      drawerOpen: true,
      coveredHeight: 240,
    })
    expect(
      readerReadAlongFrom({ active: true, open: false, coveredHeight: 83 }, [2], 3),
    ).toEqual({
      verses: [2],
      seekCount: 3,
      drawerOpen: false,
      coveredHeight: 83,
    })
  })
})

describe('probeVersesForReadAlong', () => {
  it('measures every chapter verse while Read Along is on', () => {
    expect(probeVersesForReadAlong([2], [1, 2, 3])).toEqual([2, 1, 3])
    expect(probeVersesForReadAlong(null, [1, 2])).toEqual([1, 2])
    expect(probeVersesForReadAlong([4], null)).toEqual([4])
  })
})
