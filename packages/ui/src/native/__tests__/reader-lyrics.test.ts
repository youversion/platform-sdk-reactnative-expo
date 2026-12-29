import { displayedVerse, adjacentVerse } from '../reader-audio-cues'
import { timedChapterPlayback } from '../bible-audio-clip'
import { ReaderLyricsController } from '../reader-lyrics-controller'
import type { ReaderRecording } from '../reader-audio-load'
import {
  lyricBlocksForVerse,
  lyricFontSizes,
  lyricScrollFraction,
  lyricVerseMotion,
  lyricVerseMotionMs,
} from '../reader-lyrics-text'
import { parsePassage, type Block } from '../scripture/parse-passage'

const cues = [
  { passageId: 'JHN.1.1', startSeconds: 12, endSeconds: 20 },
  { passageId: 'JHN.1.2', startSeconds: 20, endSeconds: 30 },
  { passageId: 'JHN.1.3', startSeconds: 30, endSeconds: 40 },
]

function recording(id = 'niv'): ReaderRecording {
  const timed = timedChapterPlayback('JHN', 1, new Set([1, 2, 3]), 'https://audio.test/john.mp3', cues)
  if (timed === null) {
    throw new Error('expected a timed chapter')
  }
  return {
    id,
    title: 'Listener',
    copyright: '©',
    dramatized: false,
    clip: timed.clip,
    verses: timed.verses,
  }
}

describe('reader lyrics cues', () => {
  it('starts a fresh chapter at the beginning of the file and shows verse 1 during the announcement', () => {
    const timed = timedChapterPlayback('JHN', 1, new Set([1, 2, 3]), 'https://audio.test/john.mp3', cues)
    expect(timed?.clip.startSeconds).toBe(0)
    expect(displayedVerse(timed?.verses ?? [], 0)?.verses).toEqual([1])
  })

  it('moves from the announcement directly to verse 2', () => {
    const timed = timedChapterPlayback('JHN', 1, new Set([1, 2, 3]), 'https://audio.test/john.mp3', cues)
    const verses = timed?.verses ?? []
    expect(adjacentVerse(verses, 0, true)?.verses).toEqual([2])
  })
})

describe('reader lyrics session', () => {
  it('opens lyrics and starts playback, then back stops the session', () => {
    const session = new ReaderLyricsController()
    session.finishLoad(session.startLoad('3034:JHN:1').generation, '3034:JHN:1', [recording()])
    expect(session.open()).toBe(true)
    expect(session.getSnapshot().showsLyrics).toBe(true)
    expect(session.getSnapshot().showsDrawer).toBe(true)

    session.dismiss()
    expect(session.getSnapshot().showsLyrics).toBe(false)
    expect(session.getSnapshot().showsDrawer).toBe(false)
  })

  it('counts a seek so Read Along can resume following', () => {
    const session = new ReaderLyricsController()
    session.finishLoad(session.startLoad('3034:JHN:1').generation, '3034:JHN:1', [
      recording('niv'),
      recording('kjv'),
    ])
    expect(session.getSnapshot().seekCount).toBe(0)
    expect(session.seek(20)).toBe(20)
    expect(session.getSnapshot().seekCount).toBe(1)
    expect(session.moveVerse(false, 20)).toBe(12)
    expect(session.getSnapshot().seekCount).toBe(2)
    expect(session.select('kjv', 12, false)).toEqual({ play: false, at: 12 })
    expect(session.getSnapshot().seekCount).toBe(3)
  })

  it('keeps lyrics across a chapter change and plays when playback was running', () => {
    const session = new ReaderLyricsController()
    const first = session.startLoad('3034:JHN:1')
    session.finishLoad(first.generation, '3034:JHN:1', [recording()])
    session.open()
    session.prepareChapter('3034:JHN:2', true)
    const next = session.startLoad('3034:JHN:2')
    expect(session.getSnapshot().showsLyrics).toBe(true)
    expect(next.shouldPlay).toBe(true)
  })

  it('opens the reader drawer without covering Lyrics, then collapse keeps the session', () => {
    const session = new ReaderLyricsController()
    session.finishLoad(session.startLoad('3034:JHN:1').generation, '3034:JHN:1', [recording()])
    expect(session.openReaderDrawer()).toBe(true)
    expect(session.getSnapshot().showsLyrics).toBe(false)
    expect(session.getSnapshot().showsDrawer).toBe(true)
    expect(session.getSnapshot().readerSession).toBe(true)

    session.collapseReaderDrawer()
    expect(session.getSnapshot().showsDrawer).toBe(false)
    expect(session.getSnapshot().readerSession).toBe(true)
    expect(session.getSnapshot().recording).not.toBeNull()

    expect(session.openReaderDrawer()).toBe(false)
    expect(session.getSnapshot().showsDrawer).toBe(true)
    expect(session.getSnapshot().showsLyrics).toBe(false)
  })

  it('keeps the reader drawer session across a followed chapter change', () => {
    const session = new ReaderLyricsController()
    session.finishLoad(session.startLoad('3034:JHN:1').generation, '3034:JHN:1', [recording()])
    session.openReaderDrawer()
    session.collapseReaderDrawer()
    session.followLocation('3034:JHN:2', true)
    session.enterChapter('3034:JHN:2')
    const next = session.startLoad('3034:JHN:2')
    expect(session.getSnapshot().readerSession).toBe(true)
    expect(session.getSnapshot().showsDrawer).toBe(false)
    expect(session.getSnapshot().showsLyrics).toBe(false)
    expect(session.getSnapshot().checking).toBe(true)
    expect(session.getSnapshot().confirmed).toBe(true)
    expect(next.shouldPlay).toBe(true)
  })

  it('does not restart playback when the sleep timer expires during a chapter change', () => {
    const session = new ReaderLyricsController()
    const first = session.startLoad('3034:JHN:1')
    session.finishLoad(first.generation, '3034:JHN:1', [recording()])
    session.open()
    session.prepareChapter('3034:JHN:2', true)
    session.expireSleep()
    const next = session.startLoad('3034:JHN:2')
    expect(next.shouldPlay).toBe(false)
    const started = session.offerFirst(next.generation, '3034:JHN:2', recording('other'), false)
    expect(started).toBe(false)
  })
})

describe('reader lyrics text', () => {
  it('steps from 26 down to the reader font, and never below 18', () => {
    expect(lyricFontSizes(16)).toEqual([26, 24, 22, 20, 18])
    expect(lyricFontSizes(20)).toEqual([26, 24.5, 23, 21.5, 20])
    expect(lyricFontSizes(30)).toEqual([30])
  })

  it('holds the first and last second of a verse before scrolling', () => {
    expect(lyricScrollFraction(0, 0, 10)).toBe(0)
    expect(lyricScrollFraction(1, 0, 10)).toBe(0)
    expect(lyricScrollFraction(5, 0, 10)).toBe(0.5)
    expect(lyricScrollFraction(9, 0, 10)).toBe(1)
    expect(lyricScrollFraction(10, 0, 10)).toBe(1)
  })

  it('starts a verse change at rest and finishes faded, scaled, and shifted', () => {
    expect(lyricVerseMotion(0, true, false)).toEqual({ opacity: 1, scale: 1, translateY: 0 })
    expect(lyricVerseMotion(360, true, false)).toMatchObject({ opacity: 0, scale: 0.96, translateY: -24 })
    expect(lyricVerseMotion(0, false, false).translateY).toBe(24)
    expect(lyricVerseMotion(360, false, false)).toMatchObject({ opacity: 1, scale: 1, translateY: 0 })
    expect(lyricVerseMotion(360, true, true).translateY).toBe(24)
  })

  it('keeps the two verses from sharing the screen at the midpoint', () => {
    const outgoing = lyricVerseMotion(180, true, false)
    const incoming = lyricVerseMotion(180, false, false)
    expect(outgoing.opacity).toBeLessThan(0.4)
    expect(incoming.opacity).toBeLessThan(0.4)
  })

  it('shortens the verse change at faster playback, never lengthens it', () => {
    expect(lyricVerseMotionMs(1)).toBe(360)
    expect(lyricVerseMotionMs(2)).toBe(180)
    expect(lyricVerseMotionMs(0.75)).toBe(360)
  })

  it('draws the spoken verse without its heading or footnote, and keeps a psalm title', () => {
    const chapter = parsePassage(
      '<div><div class="s1 yv-h">The heading</div>' +
        '<div class="p"><span class="yv-v" v="16"></span><span class="yv-vlbl">16</span>' +
        '<span class="wj">Loved</span> the world</div></div>',
    )
    const verse = lyricBlocksForVerse(chapter.blocks, 'JHN', '3', [16])
    const text = verse.flatMap((block) => block.segments.flatMap((segment) => segment.inlines.map((inline) => inline.kind === 'text' ? inline.text : inline.kind)))
    expect(text.join(' ')).not.toContain('heading')
    expect(text).toContain('Loved')
    expect(text).toContain('label')

    const noted: Block = {
      classes: [],
      heading: false,
      verses: [16],
      segments: [
        {
          verse: 16,
          inlines: [
            { kind: 'label', text: '16' },
            { kind: 'text', text: 'Loved', classes: ['wj'] },
            { kind: 'note', html: '<span>a</span>' },
          ],
        },
      ],
    }
    const stripped = lyricBlocksForVerse([noted], 'JHN', '3', [16])
    expect(stripped[0]?.segments[0]?.inlines.map((inline) => inline.kind)).toEqual(['label', 'text'])

    const psalm = parsePassage(
      '<div><div class="d">A psalm of David.</div>' +
        '<div class="q1"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>LORD, how many</div></div>',
    )
    const opening = lyricBlocksForVerse(psalm.blocks, 'PSA', '3', [1])
    const openingText = opening.flatMap((block) =>
      block.segments.flatMap((segment) => segment.inlines.map((inline) => (inline.kind === 'text' ? inline.text : ''))),
    )
    expect(openingText.join(' ')).toContain('A psalm of David.')
  })
})
