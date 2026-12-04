import type { Note } from '@youversion/platform-react-native-expo-core'

import {
  noteEditCanSave,
  noteEditChanges,
  noteEditFields,
  noteEditHasChanges,
  normalizeNoteColor,
} from '../note-edit'

const note: Note = {
  id: 'n1',
  content: 'Saved text',
  status: 'private',
  color: 'FFEC5B',
  passage: { version_id: 111, passage_id: 'JHN.1.1-JHN.2.3' },
  title: 'Kept',
  tags: ['kept'],
}

describe('note edit', () => {
  it('normalizes color spellings', () => {
    expect(normalizeNoteColor('#FFEC5B')).toBe('ffec5b')
    expect(normalizeNoteColor('')).toBeNull()
    expect(normalizeNoteColor(undefined)).toBeNull()
  })

  it('has no changes for the saved fields, including a differently spelled color', () => {
    const fields = noteEditFields(note)
    expect(fields).toEqual({ text: 'Saved text', visibility: 'private', color: 'ffec5b' })
    expect(noteEditChanges(note, fields)).toEqual({})
    expect(noteEditHasChanges(note, fields)).toBe(false)
    expect(noteEditCanSave(note, fields)).toBe(false)
  })

  it('treats a reverted edit as unchanged', () => {
    const edited = { ...noteEditFields(note), text: 'Other' }
    expect(noteEditCanSave(note, edited)).toBe(true)
    expect(noteEditCanSave(note, { ...edited, text: 'Saved text' })).toBe(false)
  })

  it('sends only changed fields and never the passage or other metadata', () => {
    const changes = noteEditChanges(note, {
      text: 'Saved text',
      visibility: 'public',
      color: 'b4ffc1',
    })
    expect(changes).toEqual({ status: 'public', color: 'b4ffc1' })
  })

  it('clears a removed color with an explicit null', () => {
    expect(noteEditChanges(note, { ...noteEditFields(note), color: null })).toEqual({ color: null })
  })

  it('refuses to save changed text that is empty or blank', () => {
    expect(noteEditCanSave(note, { ...noteEditFields(note), text: '' })).toBe(false)
    expect(noteEditCanSave(note, { ...noteEditFields(note), text: '  \n ' })).toBe(false)
  })

  it('saves a color change on a note that never had text', () => {
    const empty: Note = { ...note, content: '', color: null }
    expect(noteEditCanSave(empty, { ...noteEditFields(empty), color: 'ffec5b' })).toBe(true)
  })
})
