import type { Note } from '@youversion/platform-react-native-expo-core'

import {
  countNotesOnVerses,
  formatNotePassage,
  noteSpansInChapter,
  notesForVerse,
  noteTouchesChapter,
} from '../note-passages'

const scope = { versionId: 111, book: 'JHN', chapter: '3' }

function note(id: string, passageId: string | null, extra: Partial<Note> = {}): Note {
  return {
    id,
    content: '',
    status: 'private',
    passage: passageId === null ? null : { version_id: 111, passage_id: passageId },
    ...extra,
  }
}

describe('noteSpansInChapter', () => {
  it.each([
    ['JHN.3.16', [{ start: 16, end: 16 }]],
    ['JHN.3.16-18', [{ start: 16, end: 18 }]],
    ['jhn.3.16-JHN.3.18', [{ start: 16, end: 18 }]],
    [
      'JHN.3.1-2+JHN.3.4',
      [
        { start: 1, end: 2 },
        { start: 4, end: 4 },
      ],
    ],
    ['JHN.2.24-JHN.3.2', [{ start: 1, end: 2 }]],
    ['JHN.3.35-JHN.4.2', [{ start: 35, end: Infinity }]],
    ['JHN.2.1-JHN.4.2', [{ start: 1, end: Infinity }]],
    ['JHN.3', [{ start: 1, end: Infinity }]],
  ])('reads %s', (passageId, spans) => {
    expect(noteSpansInChapter(passageId, scope)).toEqual(spans)
  })

  it.each(['JHN.4.1', 'MAT.3.16', 'JHN.3.x', '', 'JHN.3.5-4-6', 'JHN.3.18-16'])(
    'ignores %s',
    (passageId) => {
      expect(noteSpansInChapter(passageId, scope)).toEqual([])
    },
  )

  it('covers nothing in an intro chapter', () => {
    expect(noteSpansInChapter('JHN.3.16', { ...scope, chapter: 'INTRO' })).toEqual([])
  })
})

describe('notesForVerse', () => {
  it('returns every note covering a verse, newest first, across ranges and gaps', () => {
    const notes = [
      note('single', 'JHN.3.4', { created_dt: '2026-01-01T00:00:00Z' }),
      note('range', 'JHN.3.3-5', { created_dt: '2026-03-01T00:00:00Z' }),
      note('gap', 'JHN.3.1-2+JHN.3.4', { created_dt: '2026-02-01T00:00:00Z' }),
      note('edited', 'JHN.3.4', {
        created_dt: '2025-01-01T00:00:00Z',
        updated_dt: '2026-04-01T00:00:00Z',
      }),
      note('other-version', 'JHN.3.4', { passage: { version_id: 1, passage_id: 'JHN.3.4' } }),
      note('none', null),
    ]
    expect(notesForVerse(notes, scope, 4).map((n) => n.id)).toEqual([
      'edited',
      'range',
      'gap',
      'single',
    ])
    expect(notesForVerse(notes, scope, 3).map((n) => n.id)).toEqual(['range'])
    expect(notesForVerse(notes, scope, 6)).toEqual([])
  })

  it('knows which notes touch the chapter', () => {
    expect(noteTouchesChapter(note('a', 'JHN.3.4'), scope)).toBe(true)
    expect(noteTouchesChapter(note('b', 'JHN.4.4'), scope)).toBe(false)
    expect(noteTouchesChapter(note('c', null), scope)).toBe(false)
  })
})

describe('countNotesOnVerses', () => {
  const notes = [
    note('single', 'JHN.3.4'),
    note('range', 'JHN.3.3-5'),
    note('gap', 'JHN.3.1-2+JHN.3.4'),
    note('other-version', 'JHN.3.4', { passage: { version_id: 1, passage_id: 'JHN.3.4' } }),
    note('other-chapter', 'JHN.4.4'),
    note('none', null),
  ]

  it('counts notes on one verse', () => {
    expect(countNotesOnVerses(notes, scope, [4])).toBe(3)
    expect(countNotesOnVerses(notes, scope, [6])).toBe(0)
  })

  it('counts a note across several selected verses once', () => {
    expect(countNotesOnVerses(notes, scope, [1, 3, 4, 5])).toBe(3)
    expect(countNotesOnVerses(notes, scope, [1, 3])).toBe(2)
  })

  it('leaves out excluded notes and counts nothing for no verses', () => {
    expect(countNotesOnVerses(notes, scope, [4], new Set(['range']))).toBe(2)
    expect(countNotesOnVerses(notes, scope, [])).toBe(0)
  })
})

describe('formatNotePassage', () => {
  it.each([
    ['JHN.3.16', 'John 3:16'],
    ['JHN.3.16-18', 'John 3:16-18'],
    ['JHN.3.16-18+JHN.3.20', 'John 3:16-18, 20'],
    ['JHN.3.35-JHN.4.2', 'John 3:35-4:2'],
    ['JHN.3', 'John 3'],
  ])('reads %s as %s', (passageId, label) => {
    expect(formatNotePassage(passageId, 'JHN', 'John')).toBe(label)
  })

  it('keeps the id of a part in another book', () => {
    expect(formatNotePassage('MAT.1.1', 'JHN', 'John')).toBe('MAT.1.1')
  })
})
