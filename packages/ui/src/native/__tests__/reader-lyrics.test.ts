import { displayedVerse, adjacentVerse } from '../reader-audio-cues'
import { timedChapterPlayback } from '../bible-audio-clip'
import { ReaderLyricsController } from '../reader-lyrics-controller'
import type { ReaderRecording } from '../reader-audio-load'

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

  it('does not restart playback when the sleep timer expires during a chapter change', () => {
    const session = new ReaderLyricsController()
    const first = session.startLoad('3034:JHN:1')
    session.finishLoad(first.generation, '3034:JHN:1', [recording()])
    session.open()
    session.prepareChapter('3034:JHN:2', true)
    session.expireSleep()
    const next = session.startLoad('3034:JHN:2')
    expect(next.shouldPlay).toBe(false)
    const started = session.offerFirst(next.generation, '3034:JHN:2', recording('other'))
    expect(started).toBe(false)
  })
})
