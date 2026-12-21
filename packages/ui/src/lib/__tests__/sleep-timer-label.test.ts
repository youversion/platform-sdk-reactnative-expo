import { sleepTimerLabel } from '../sleep-timer-label'

describe('sleepTimerLabel', () => {
  it('formats minutes and whole hours in the locale', () => {
    expect(sleepTimerLabel(15, 'en')).toBe('15 minutes')
    expect(sleepTimerLabel(120, 'en')).toBe('2 hours')
    expect(sleepTimerLabel(30, 'de')).toBe('30 Minuten')
    expect(sleepTimerLabel(60, 'ja')).toBe('1時間')
  })

  it('falls back to English for a locale date-fns lacks', () => {
    expect(sleepTimerLabel(5, 'ig')).toBe('5 minutes')
  })
})
