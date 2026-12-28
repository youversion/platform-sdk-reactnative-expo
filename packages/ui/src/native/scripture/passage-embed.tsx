import { useYouVersion, type Highlight } from '@youversion/platform-react-native-expo-core'
import type { FootnoteData } from '../../types/bible-ui-types'
import { useCallback, useMemo, type ReactNode } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'

import { Button, Text } from '../../components/ui'
import { useTokens } from '../../hooks'
import { useBibleVersionAbbreviation } from '../../hooks/use-bible-version-abbreviation'
import { useSdkTranslation } from '../../i18n/use-sdk-translation'
import { INTER_FONT } from '../../lib/reader-fonts'
import { logSdkError } from '../../lib/sdk-log'
import type { InternalVersionFilterProps } from '../../lib/version-filter-props'
import { isVersionIdDecidablyUnusable, versionGate } from '../../lib/version-usability'
import { READER_LINE_SPACING } from '../../stores/types/reader-line-spacing'
import { highlightEndRoom, Passage } from './passage'
import { usePassageStyle } from './passage-style'
import { scripturePhase, verseSpanFromPassageId } from './reference-passage'
import { lineMultiple } from './styles'
import { chapterRef, footnoteFor, passageErrorKey, usePassage } from './use-passage'

const EMPTY_SELECTION: ReadonlySet<number> = new Set()
const NO_FOCUS = null

type PassageFont = 'sans' | 'serif'

type PassageEmbedProps = {
  reference: string
  versionId: number
  highlights: Highlight[]
  fontSize: number
  font: PassageFont
  /** Section headings inside a verse range. */
  headings: boolean
  direction?: 'ltr' | 'rtl'
  onFootnotePress?: (data: FootnoteData) => void | Promise<void>
  /** Drawn below the passage once it is on screen, in the passage's resolved direction. */
  footer?: (state: { rtl: boolean }) => ReactNode
  /** Invoked alongside the passage retry when the user taps the retry button. */
  onRetry?: () => void
}

export function PassageEmbed({
  reference,
  versionId,
  highlights,
  fontSize,
  font,
  headings,
  direction,
  onFootnotePress,
  footer,
  onRetry,
}: PassageEmbedProps): ReactNode {
  const { t } = useSdkTranslation()
  const tokens = useTokens()
  const { fetchBibleContent, permittedVersionIds, excludedVersionIds, permittedLanguageTags } =
    useYouVersion()
  const filters: InternalVersionFilterProps = {
    permittedVersionIds,
    excludedVersionIds,
    permittedLanguageTags,
  }
  const span = useMemo(() => verseSpanFromPassageId(reference), [reference])
  // Lookup only when a language list can still refuse this id.
  const needsLanguage =
    permittedLanguageTags !== undefined && !isVersionIdDecidablyUnusable(versionId, filters)
  const lookup = useBibleVersionAbbreviation(versionId, { enabled: needsLanguage })
  const gate = versionGate(versionId, filters, lookup)
  const enabled = span !== null && gate === 'open'
  // The whole chapter, as Swift's BibleCard loads it: a range request drops the
  // Psalm title (`d`) and shares no cache with the reader.
  const address = useMemo(
    () => (enabled && span !== null ? chapterRef(span.book, span.chapter) : null),
    [enabled, span],
  )
  const load = usePassage(fetchBibleContent, versionId, address)
  const phase = scripturePhase({
    span,
    versionId,
    gate,
    address,
    versionError: lookup.error,
    passage: load.passage,
    loading: load.loading,
    error: load.error,
    headings,
  })

  const background = tokens.card
  const { look, paint } = usePassageStyle({
    passage: load.passage,
    highlights,
    fontSize,
    lineMultiple: lineMultiple(READER_LINE_SPACING.DEFAULT),
    fontFamily: font === 'sans' ? INTER_FONT : undefined,
    direction,
    background,
  })

  const onNotePress = useCallback(
    (verse: number | null, html: string) => {
      if (onFootnotePress === undefined) {
        return
      }
      Promise.resolve(onFootnotePress(footnoteFor(load.passage, verse, html))).catch((cause) =>
        logSdkError('Footnote handler failed', cause),
      )
    },
    [load.passage, onFootnotePress],
  )

  if (phase.kind === 'loading') {
    return (
      <View testID="scripture-loading" accessibilityRole="progressbar" style={styles.status}>
        <ActivityIndicator accessibilityLabel={t('loading')} color={tokens.mutedForeground} />
      </View>
    )
  }

  if (phase.kind !== 'passage') {
    const message = t(passageErrorKey(phase.kind))
    const retry =
      phase.kind === 'unavailable' ? null : phase.retry === 'version' ? lookup.retry : load.retry
    return (
      <View testID="scripture-error" style={styles.status}>
        <Text variant="muted" style={styles.message}>
          {message}
        </Text>
        {retry !== null ? (
          <Button
            variant="outline"
            onPress={() => {
              retry()
              onRetry?.()
            }}
            testID="scripture-retry"
          >
            <Button.Text>{t('retry')}</Button.Text>
          </Button>
        ) : null}
      </View>
    )
  }

  const passage = (
    <View testID="scripture-passage" style={{ marginHorizontal: -highlightEndRoom(fontSize) }}>
      <Passage
        blocks={phase.blocks}
        look={look}
        selected={EMPTY_SELECTION}
        paint={paint}
        focus={NO_FOCUS}
        onNotePress={onNotePress}
      />
    </View>
  )
  const below = footer?.({ rtl: look.rtl })
  if (below == null) {
    return passage
  }
  return (
    <View style={styles.withFooter}>
      {passage}
      {below}
    </View>
  )
}

const styles = StyleSheet.create({
  status: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  message: {
    textAlign: 'center',
  },
  // Card's own gap between header, content, and footer.
  withFooter: {
    gap: 24,
  },
})
