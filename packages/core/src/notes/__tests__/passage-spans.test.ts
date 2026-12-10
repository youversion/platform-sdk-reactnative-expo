import { passageSpansInChapter } from '../passage-spans'

describe('passageSpansInChapter', () => {
  it('reads verses, ranges, and gapped parts in the chapter', () => {
    expect(passageSpansInChapter('JHN.3.16', 'JHN', 3)).toEqual([{ start: 16, end: 16 }])
    expect(passageSpansInChapter('jhn.3.16-18+JHN.3.20', 'JHN', 3)).toEqual([
      { start: 16, end: 18 },
      { start: 20, end: 20 },
    ])
  })

  it('reads only the part of a cross-chapter range in the chapter', () => {
    expect(passageSpansInChapter('JHN.2.25-JHN.3.2', 'JHN', 3)).toEqual([{ start: 1, end: 2 }])
    expect(passageSpansInChapter('JHN.3.20-JHN.4.2', 'JHN', 3)).toEqual([
      { start: 20, end: Infinity },
    ])
    expect(passageSpansInChapter('JHN.2.1-JHN.4.2', 'JHN', 3)).toEqual([
      { start: 1, end: Infinity },
    ])
    expect(passageSpansInChapter('JHN.3', 'JHN', 3)).toEqual([{ start: 1, end: Infinity }])
  })

  it('skips other chapters and books', () => {
    expect(passageSpansInChapter('JHN.4.16+GEN.3.16', 'JHN', 3)).toEqual([])
  })

  it('covers nothing when the chapter is not a number, such as an intro', () => {
    expect(passageSpansInChapter('JHN.3.16', 'JHN', Number('INTRO'))).toEqual([])
  })

  it('returns null when a part in the book cannot be read', () => {
    expect(passageSpansInChapter('JHN.3.abc', 'JHN', 3)).toBeNull()
    expect(passageSpansInChapter('JHN.3.1-2-3', 'JHN', 3)).toBeNull()
    expect(passageSpansInChapter('GEN.x', 'JHN', 3)).toEqual([])
    expect(passageSpansInChapter('JHN.-JHN.3.5', 'JHN', 3)).toBeNull()
  })
})
