import { formatDistance } from 'date-fns/formatDistance'
import { formatDistanceStrict } from 'date-fns/formatDistanceStrict'
import type { Locale } from 'date-fns/locale'
import { af } from 'date-fns/locale/af'
import { ar } from 'date-fns/locale/ar'
import { cs } from 'date-fns/locale/cs'
import { cy } from 'date-fns/locale/cy'
import { de } from 'date-fns/locale/de'
import { enUS } from 'date-fns/locale/en-US'
import { es } from 'date-fns/locale/es'
import { fi } from 'date-fns/locale/fi'
import { fr } from 'date-fns/locale/fr'
import { hu } from 'date-fns/locale/hu'
import { it } from 'date-fns/locale/it'
import { ja } from 'date-fns/locale/ja'
import { ko } from 'date-fns/locale/ko'
import { nb } from 'date-fns/locale/nb'
import { nl } from 'date-fns/locale/nl'
import { pt } from 'date-fns/locale/pt'
import { ro } from 'date-fns/locale/ro'
import { ru } from 'date-fns/locale/ru'
import { srLatn } from 'date-fns/locale/sr-Latn'
import { sv } from 'date-fns/locale/sv'
import { tr } from 'date-fns/locale/tr'
import { uk } from 'date-fns/locale/uk'
import { vi } from 'date-fns/locale/vi'
import { zhTW } from 'date-fns/locale/zh-TW'

// One entry per SDK locale; date-fns has no Igbo, so `ig` falls back to English.
// Subpath imports: Metro does not tree-shake the `date-fns/locale` barrel.
// zh / sr match the SDK catalogs: Traditional Chinese and Latin Serbian.
const DATE_LOCALES = new Map(
  Object.entries({
    af,
    ar,
    cs,
    cy,
    de,
    en: enUS,
    es,
    fi,
    fr,
    hu,
    it,
    ja,
    ko,
    nl,
    no: nb,
    pt,
    ro,
    ru,
    sr: srLatn,
    sv,
    tr,
    uk,
    vi,
    zh: zhTW,
  }),
)

/** The date-fns locale for an SDK locale; English when date-fns has none. */
export function dateFnsLocale(locale: string): Locale {
  return DATE_LOCALES.get(locale) ?? enUS
}

/**
 * "3 hours ago" in the reader's locale, or null for a missing or bad stamp. date-fns, not
 * `Intl.RelativeTimeFormat`: Hermes lacks it, and a polyfill would patch the host app's globals.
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
  const then = Math.min(time, now)
  const options = { addSuffix: true, locale: dateFnsLocale(locale) }
  // Strict says "30 seconds ago" and the loose form rounds 30s up to a minute;
  // a zero distance in the loose form reads "less than a minute ago".
  if (now - then < 60_000) {
    return formatDistance(now, now, options)
  }
  return formatDistanceStrict(then, now, { ...options, roundingMethod: 'floor' })
}
