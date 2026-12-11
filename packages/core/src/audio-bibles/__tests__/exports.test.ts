import * as core from '../../index'
import type { BibleBook, BibleChapter } from '../../index'

describe('audio bibles package exports', () => {
  it('exposes book and chapter types for useAudioBibles consumers', () => {
    const book: BibleBook = {
      id: 'JHN',
      title: 'John',
      full_title: 'John',
      canon: 'new_testament',
    }
    const chapter: BibleChapter = { id: '3', passage_id: 'JHN.3', title: '3' }
    expect(book.id).toBe('JHN')
    expect(chapter.id).toBe('3')
  })

  it('exposes the audio bibles hook', () => {
    expect(core.useAudioBibles).toEqual(expect.any(Function))
  })

  it('keeps the interim client, factories, and Result seam internal', () => {
    const names = Object.keys(core)
    expect(names).not.toContain('AudioBiblesClient')
    expect(names).not.toContain('createAudioBiblesApi')
    expect(names).not.toContain('ApiClient')
    expect(names).not.toContain('createApiClient')
    expect(names).not.toContain('DEFAULT_API_HOST')
    expect(names).not.toContain('ok')
    expect(names).not.toContain('err')
  })
})