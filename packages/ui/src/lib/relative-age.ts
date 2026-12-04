const UNITS: ReadonlyArray<readonly [Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 86_400],
  ['month', 30 * 86_400],
  ['week', 7 * 86_400],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
]

/**
 * "3 hours ago" in the reader's locale, or null for a missing or bad stamp. Falls back to
 * a short "3h" where the engine has no `Intl.RelativeTimeFormat`.
 */
export function relativeAge(
  stamp: string | null | undefined,
  now: number,
  locale: string,
): string | null {
  const time = stamp == null ? Number.NaN : Date.parse(stamp)
  if (Number.isNaN(time)) {
    return null
  }
  const seconds = Math.max(0, Math.floor((now - time) / 1000))
  const [unit, size] = UNITS.find(([, length]) => seconds >= length) ?? ['second', 1]
  const value = unit === 'second' ? 0 : Math.floor(seconds / size)
  try {
    return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-value, unit)
  } catch {
    return value === 0 ? 'now' : `${value}${unit === 'month' ? 'mo' : unit[0]}`
  }
}
