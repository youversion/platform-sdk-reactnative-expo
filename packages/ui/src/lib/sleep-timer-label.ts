import { formatDuration } from 'date-fns/formatDuration'

import { dateFnsLocale } from './relative-age'

/**
 * "5 minutes" / "2 hours" in the reader's locale. date-fns, not `Intl` unit formatting:
 * Hermes on iOS renders minute and hour units as seconds ("300s").
 */
export function sleepTimerLabel(minutes: number, locale: string): string {
  const duration = minutes >= 60 ? { hours: minutes / 60 } : { minutes }
  return formatDuration(duration, { locale: dateFnsLocale(locale) })
}
