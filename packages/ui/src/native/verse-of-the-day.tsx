import { useYouVersion } from '@youversion/platform-react-native-expo-core'
import type { FootnoteData, TextDirection, VerseOfTheDayShareData } from '../types/bible-ui-types'
import type { DOMProps } from 'expo/dom'
import { useState, type ReactNode } from 'react'
import { ActivityIndicator, Platform, Pressable, Share, StyleSheet, View } from 'react-native'
import { Button, Card, Text } from '../components/ui'
import { ThemeContext, useTheme, useTokens } from '../hooks'
import { useBibleVersionAbbreviation } from '../hooks/use-bible-version-abbreviation'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import { DEFAULT_BIBLE_VERSION_ID } from '../lib/constants'
import { isVersionIdDecidablyUnusable } from '../lib/version-usability'
import { getTokens } from '../theme'
import { sansFace } from '../theme/fonts'
import { BibleAppWordmark } from './bible-app-wordmark'
import { getImpl } from './component-impls'
import { NativeSheet } from './native-sheet'
import { HighlightsPaint } from './highlights-paint'
import { highlightScopeFor } from './highlight-scope'
import { ShareIcon, VotdIcon } from './icons'
import { directionMark } from './scripture/direction-mark'
import { PassageEmbed } from './scripture/passage-embed'
import { passageRefFor, useVersionCopyright } from './scripture/use-passage'
import { useVerseOfTheDayPassageId } from './use-verse-of-the-day-passage-id'
import { getDayOfYear } from './verse-of-the-day-api'
import { useVerseOfTheDayShareSource } from './use-verse-of-the-day-share-source'

export type VerseOfTheDayProps = {
  background?: 'light' | 'dark'
  versionId?: number
  /** Day of the year, 1–366. */
  dayOfYear?: number
  showSunIcon?: boolean
  showBibleAppAttribution?: boolean
  showShareButton?: boolean
  onShare?: (data: VerseOfTheDayShareData) => void | Promise<void>
  size?: 'default' | 'lg'
  scriptureDirection?: TextDirection
  theme?: 'light' | 'dark' | 'system'
  /**
   * @deprecated Ignored. Text renders natively. Will be removed in the next major.
   */
  dom?: DOMProps
}

const DEFAULT_FONT_SIZE = 16
const LARGE_FONT_SIZE = 20

const EMPTY_FOOTNOTE: FootnoteData = {
  verseNum: '',
  notes: [],
  verseHtml: '',
}

// The note and the passage it was opened from. A mismatch means closed.
type OpenFootnote = {
  data: FootnoteData
  passageKey: string
}

async function shareInBrowser(text: string): Promise<void> {
  const { navigator } = globalThis
  if (navigator.share != null) {
    try {
      await navigator.share({ text })
    } catch {
      // User dismissed the share sheet.
    }
    return
  }
  await navigator.clipboard.writeText(text)
}

export function VerseOfTheDay({
  theme,
  background,
  onShare: consumerOnShare,
  versionId = DEFAULT_BIBLE_VERSION_ID,
  dayOfYear: dayOfYearProp,
  showSunIcon = true,
  showShareButton = true,
  showBibleAppAttribution = true,
  size = 'default',
  scriptureDirection,
}: VerseOfTheDayProps): ReactNode {
  const { t } = useSdkTranslation()
  const resolvedTheme = useTheme(theme ?? background)
  const [sampledDayOfYear] = useState(() => getDayOfYear(new Date()))
  // Pin the calendar day on native so paint and share cannot resolve "today"
  // on opposite sides of midnight.
  const dayOfYear = dayOfYearProp ?? sampledDayOfYear
  const { passageId, status, retry } = useVerseOfTheDayPassageId(dayOfYear)
  const { shareSource, loadShareSource } = useVerseOfTheDayShareSource(versionId, passageId)
  const { fetchBibleContent, permittedVersionIds, excludedVersionIds, permittedLanguageTags } =
    useYouVersion()
  const versionLookup = useBibleVersionAbbreviation(versionId)
  const scope = highlightScopeFor(passageId, versionId)
  const fontSize = size === 'lg' ? LARGE_FONT_SIZE : DEFAULT_FONT_SIZE
  const [openFootnote, setOpenFootnote] = useState<OpenFootnote | null>(null)
  // footnote data can stay set across repeated taps, so track each tap as an open event.
  const [footnoteOpenKey, setFootnoteOpenKey] = useState(0)
  const FootnoteContent = getImpl('FootnoteContent')
  const versionRefused = isVersionIdDecidablyUnusable(versionId, {
    permittedVersionIds,
    excludedVersionIds,
    permittedLanguageTags,
  })
  const passageAddress = passageId == null ? null : passageRefFor(passageId)
  const versionLookupEnabled = passageAddress != null && !versionRefused
  const versionCopyright = useVersionCopyright(fetchBibleContent, versionId, {
    enabled: versionLookupEnabled,
  })
  const copyrightText = versionCopyright.copyright
  const versionError = versionLookupEnabled ? versionCopyright.error : null
  // Omitted and [] must differ: [] refuses every language, omitted does not.
  const languageFilterKey =
    permittedLanguageTags === undefined ? undefined : permittedLanguageTags.join(',')
  // Keep the passage on the note and treat a mismatch as closed, on this render.
  // An effect would leave the previous note up for a frame. `0` and `1` keep an
  // omitted language list distinct from an empty one.
  const footnotePassageKey = `${passageId ?? ''}|${versionId}|${versionRefused ? 1 : 0}|${
    languageFilterKey === undefined ? '0' : `1:${languageFilterKey}`
  }`
  if (openFootnote !== null && openFootnote.passageKey !== footnotePassageKey) {
    setOpenFootnote(null)
  }
  const footnoteData =
    openFootnote !== null && openFootnote.passageKey === footnotePassageKey
      ? openFootnote.data
      : null
  const showFootnoteSheet = Platform.OS !== 'web'
  const handleFootnotePress = (data: FootnoteData) => {
    setOpenFootnote({ data, passageKey: footnotePassageKey })
    setFootnoteOpenKey((key) => key + 1)
  }

  const handleShare = async () => {
    try {
      // The share request can fail while the verse is already on screen, so a press retries.
      const source = shareSource ?? (await loadShareSource())
      if (source == null) {
        console.warn('VerseOfTheDay share unavailable: passage text could not be loaded')
        return
      }
      if (consumerOnShare != null && Platform.OS !== 'web') {
        await consumerOnShare(source)
        return
      }
      if (Platform.OS === 'web') {
        await shareInBrowser(source.text)
        return
      }
      await Share.share({ message: source.text })
    } catch (error) {
      console.error('VerseOfTheDay share failed:', error)
    }
  }

  return (
    <ThemeContext.Provider value={resolvedTheme}>
      <HighlightsPaint scope={scope}>
        {(highlights) => {
          let body: ReactNode = (
            <View style={styles.loader} accessibilityRole="progressbar">
              <ActivityIndicator
                accessibilityLabel={t('loading')}
                color={getTokens(resolvedTheme).mutedForeground}
                testID="verse-of-the-day-loading"
              />
            </View>
          )
          if (status === 'failed' || versionError !== null) {
            const retryLabel =
              versionError === 'failed'
                ? t('generic.requestErrorBody')
                : t('offlineConnectionLostMessage')
            body = (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={retryLabel}
                onPress={() => {
                  if (status === 'failed') {
                    retry()
                  }
                  if (versionError !== null) {
                    versionCopyright.retry()
                  }
                }}
                style={styles.retry}
                testID="verse-of-the-day-retry"
              >
                <Text variant="muted">{retryLabel}</Text>
              </Pressable>
            )
          } else if (passageId != null && (!versionLookupEnabled || !versionCopyright.loading)) {
            body = (
              <PassageEmbed
                reference={passageId}
                versionId={versionId}
                highlights={highlights}
                fontSize={fontSize}
                font={size === 'lg' ? 'serif' : 'sans'}
                headings={false}
                direction={scriptureDirection}
                onFootnotePress={showFootnoteSheet ? handleFootnotePress : undefined}
                onRetry={versionCopyright.retry}
                footer={
                  copyrightText === null
                    ? undefined
                    : ({ rtl }) => <VerseOfTheDayCopyright text={copyrightText} rtl={rtl} />
                }
              />
            )
          }

          return (
            <Card testID="verse-of-the-day">
              <VerseOfTheDayHeader
                showSunIcon={showSunIcon}
                showShareButton={showShareButton}
                title={t('verseOfTheDay')}
                reference={shareSource?.reference}
                shareLabel={t('share')}
                shareDisabled={passageId == null}
                onSharePress={() => {
                  void handleShare()
                }}
              />
              <Card.Content>{body}</Card.Content>
              {showBibleAppAttribution ? (
                <Card.Footer style={styles.footer}>
                  <BibleAppWordmark testID="verse-of-the-day-attribution" />
                </Card.Footer>
              ) : null}
            </Card>
          )
        }}
      </HighlightsPaint>
      {showFootnoteSheet ? (
        <NativeSheet
          isOpen={!!footnoteData}
          openKey={footnoteOpenKey}
          onClose={() => setOpenFootnote(null)}
          theme={resolvedTheme}
          enableContentPanningGesture={false}
        >
          <FootnoteContent
            data={footnoteData ?? EMPTY_FOOTNOTE}
            theme={resolvedTheme}
            versionAbbreviation={versionLookup.abbreviation ?? undefined}
            scriptureDirection={scriptureDirection}
            fontSize={fontSize}
          />
        </NativeSheet>
      ) : null}
    </ThemeContext.Provider>
  )
}

function VerseOfTheDayCopyright({ text, rtl }: { text: string; rtl: boolean }): ReactNode {
  const tokens = useTokens()
  const mark = directionMark(rtl)
  const body = mark
    ? text
        .split('\n')
        .map((line) => `${mark}${line}`)
        .join('\n')
    : text

  return (
    <Text
      testID="verse-of-the-day-copyright"
      style={[
        styles.copyright,
        {
          color: tokens.mutedForeground,
          // textAlign is start-relative under RTL; see ADR 0023.
          direction: rtl ? 'rtl' : 'ltr',
          textAlign: 'left',
          writingDirection: rtl ? 'rtl' : 'ltr',
        },
        sansFace(tokens.fontFamily.sans, 500),
      ]}
    >
      {body}
    </Text>
  )
}

type VerseOfTheDayHeaderProps = {
  showSunIcon: boolean
  showShareButton: boolean
  title: string
  reference: string | undefined
  shareLabel: string
  shareDisabled: boolean
  onSharePress: () => void
}

function VerseOfTheDayHeader({
  showSunIcon,
  showShareButton,
  title,
  reference,
  shareLabel,
  shareDisabled,
  onSharePress,
}: VerseOfTheDayHeaderProps): ReactNode {
  const tokens = useTokens()

  return (
    <Card.Header style={styles.header}>
      {showSunIcon ? (
        <View testID="verse-of-the-day-sun">
          <VotdIcon color={tokens.foreground} />
        </View>
      ) : null}
      <View style={styles.titleBlock}>
        <Text variant="eyebrow">{title}</Text>
        {reference ? (
          <Text
            style={[
              { color: tokens.cardForeground },
              sansFace(tokens.fontFamily.sans, 500),
              tokens.typography.sm,
            ]}
          >
            {reference}
          </Text>
        ) : null}
      </View>
      {showShareButton ? (
        <Button
          variant="ghost"
          size="icon"
          accessibilityLabel={shareLabel}
          disabled={shareDisabled}
          onPress={onSharePress}
          testID="verse-of-the-day-share"
        >
          <Button.Icon as={ShareIcon} />
        </Button>
      ) : null}
    </Card.Header>
  )
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  titleBlock: {
    flex: 1,
    flexShrink: 1,
  },
  loader: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  retry: {
    paddingVertical: 8,
  },
  footer: {
    justifyContent: 'flex-end',
  },
  copyright: {
    fontSize: 10,
    lineHeight: 12,
  },
})
