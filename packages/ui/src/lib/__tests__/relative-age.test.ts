import { relativeAge } from '../relative-age'

const NOW = Date.parse('2026-06-15T12:00:00Z')

describe('relativeAge', () => {
  it.each([
    ['2026-06-15T11:59:30Z', 'now'],
    ['2026-06-15T09:00:00Z', '3 hours ago'],
    ['2026-06-14T12:00:00Z', 'yesterday'],
    ['2026-06-01T12:00:00Z', '2 weeks ago'],
    ['2025-06-01T12:00:00Z', 'last year'],
  ])('reads %s as "%s"', (stamp, label) => {
    expect(relativeAge(stamp, NOW, 'en')).toBe(label)
  })

  it('reads a stamp from the future as now', () => {
    expect(relativeAge('2026-06-15T13:00:00Z', NOW, 'en')).toBe('now')
  })

  it.each([null, undefined, 'not a date'])('returns null for %p', (stamp) => {
    expect(relativeAge(stamp, NOW, 'en')).toBeNull()
  })
})
