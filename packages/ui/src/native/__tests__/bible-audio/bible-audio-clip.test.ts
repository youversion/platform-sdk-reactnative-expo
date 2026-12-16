import { clipForPassage, type AudioTimingCue } from '../../bible-audio-clip'
import type { AudioBiblePassage, BibleAudioClip } from '../../bible-audio-types'

const url = 'file:///chapter.mp3'

describe('clipForPassage', () => {
  it('covers an exact range starting at zero', () => {
    const timings = [
      cue('GEN.1.3', 4, 7),
      cue('GEN.1.1', 0, 2),
      cue('GEN.1.2', 2, 4),
      cue('GEN.1.4', 7, 10),
    ]
    expect(clipForPassage(passage(1, 3), url, timings)).toEqual(clip(0, 7))
  })

  it.each([
    [1, 1, 0, 7.08],
    [1, 2, 0, 9.92],
    [2, 2, 7.08, 9.92],
  ])(
    'only passages starting at verse one ignore the start cue (%i-%i)',
    (firstVerse, lastVerse, expectedStart, expectedEnd) => {
      const timings = [cue('GEN.1.1', 0.64, 7.08), cue('GEN.1.2', 7.08, 9.92)]
      expect(clipForPassage(passage(firstVerse, lastVerse), url, timings)).toEqual(
        clip(expectedStart, expectedEnd),
      )
    },
  )

  it('prefers an exact combined cue over partial rows', () => {
    const timings = [cue('GEN.1.1', 0, 2), cue('GEN.1.1-3', 0, 6)]
    expect(clipForPassage(passage(1, 3), url, timings)).toEqual(clip(0, 6))
  })

  it('accepts consecutive verses with overlapping timing boundaries', () => {
    const timings = [cue('GEN.1.1', 0, 2), cue('GEN.1.2', 1.9, 4)]
    expect(clipForPassage(passage(1, 2), url, timings)).toEqual(clip(0, 4))
  })

  it.each(['GEN.1.16-17', 'GEN.1.16-GEN.1.17', 'GEN.1.16+GEN.1.17'])(
    'combined cue %s requires both verses',
    (passageId) => {
      const timings = [cue(passageId, 16, 20)]
      expect(clipForPassage(passage(16, 17), url, timings)).not.toBeNull()
      expect(clipForPassage(passage(16, 16), url, timings)).toBeNull()
      expect(clipForPassage(passage(17, 17), url, timings)).toBeNull()
    },
  )

  it('rejects missing coverage and nonpositive timings', () => {
    const timings = [cue('GEN.1.1', 0, 2), cue('GEN.1.2', 2, 2), cue('GEN.1.3', 4, 7)]
    expect(clipForPassage(passage(1, 3), url, timings)).toBeNull()
    expect(clipForPassage(passage(1, 1), url, [])).toBeNull()
  })

  it.each(['GEN.1.1+GEN.1.3', 'GEN.1.1-GEN.2.3', 'GEN.2.1-3', 'GEN.1.0-3'])(
    'rejects noncontiguous or mismatched references (%s)',
    (passageId) => {
      expect(clipForPassage(passage(1, 3), url, [cue(passageId, 0, 7)])).toBeNull()
    },
  )

  it('yields no clip for a chapter-only USFM', () => {
    expect(
      clipForPassage(
        {
          reference: 'GEN.1',
          versionId: 111,
          bookId: 'GEN',
          chapter: 1,
          verseStart: 0,
          verseEnd: 0,
        },
        url,
        [cue('GEN.1.1', 0, 2)],
      ),
    ).toBeNull()
  })
})

function passage(verseStart: number, verseEnd: number): AudioBiblePassage {
  const reference = verseStart === verseEnd ? `GEN.1.${verseStart}` : `GEN.1.${verseStart}-${verseEnd}`
  return {
    reference,
    versionId: 111,
    bookId: 'GEN',
    chapter: 1,
    verseStart,
    verseEnd,
  }
}

function cue(passageId: string, startSeconds: number, endSeconds: number): AudioTimingCue {
  return { passageId, startSeconds, endSeconds }
}

function clip(startSeconds: number, endSeconds: number): BibleAudioClip {
  return { url, startSeconds, endSeconds }
}
