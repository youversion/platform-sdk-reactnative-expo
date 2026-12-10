import { relativeAge } from '../relative-age'

const NOW = Date.parse('2026-06-15T12:00:00Z')

describe('relativeAge', () => {
  it.each([
    ['2026-06-15T11:59:30Z', 'less than a minute ago'],
    ['2026-06-15T11:58:00Z', '2 minutes ago'],
    ['2026-06-15T09:00:00Z', '3 hours ago'],
    ['2026-06-14T12:00:00Z', '1 day ago'],
    ['2026-06-01T12:00:00Z', '14 days ago'],
    ['2025-06-01T12:00:00Z', '1 year ago'],
  ])('reads %s as "%s"', (stamp, label) => {
    expect(relativeAge(stamp, NOW, 'en')).toBe(label)
  })

  it('reads a stamp from the future as just now', () => {
    expect(relativeAge('2026-06-15T13:00:00Z', NOW, 'en')).toBe('less than a minute ago')
  })

  it.each([
    ['es', 'hace 3 horas'],
    ['no', '3 timer siden'],
    ['zh', '3 小時前'],
    ['ja', '3時間前'],
    ['sr', 'pre 3 sata'],
    ['ig', '3 hours ago'],
  ])('formats in the %s locale', (locale, label) => {
    expect(relativeAge('2026-06-15T09:00:00Z', NOW, locale)).toBe(label)
  })

  it.each([null, undefined, 'not a date'])('returns null for %p', (stamp) => {
    expect(relativeAge(stamp, NOW, 'en')).toBeNull()
  })
})
