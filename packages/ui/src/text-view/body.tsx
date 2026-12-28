import {
  useHighlightPaint,
  useYouVersion,
  type Note,
} from '@youversion/platform-react-native-expo-core'
import { useCallback, useMemo, useRef, type ReactNode } from 'react'
import { ActivityIndicator, Platform, View } from 'react-native'

import { Button, Text } from '../components/ui/index'
import type { BibleTextViewPassageState, FootnoteData } from '../types/bible-ui-types'
import type { VerseIndicatorStyleResolver, VerseIndicatorTarget } from '../types/verse-hook-types'
import { useBibleVersionAbbreviation } from '../hooks/use-bible-version-abbreviation'
import { useTokens } from '../hooks/use-tokens'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import { noteIndicatorStyle } from '../lib/note-indicator-style'
import { logSdkError } from '../lib/sdk-log'
import { noteCoversVerse, notesForVerse } from '../lib/note-passages'
import type { FontFamily } from '../lib/reader-fonts'
import type { InternalVersionFilterProps } from '../lib/version-filter-props'
import { versionGate, type VersionGate } from '../lib/version-usability'
import { READER_LINE_SPACING } from '../stores/types/reader-line-spacing'
import { highlightScopeFor } from '../scripture/highlight-scope'
import { useChapterNotes } from '../notes/use-chapter-notes'
import { highlightEndRoom, Passage } from '../scripture/passage'
import { usePassageStyle } from '../scripture/passage-style'
import { visibleBlocks } from '../scripture/parse-passage'
import { normalizeVerses } from '../scripture/selection'
import { lineMultiple } from '../scripture/styles'
import { indicatorTarget, resolveIndicators } from '../scripture/verse-indicators'
import {
  footnoteFor,
  passageErrorKey,
  passageKey,
  passageRefFor,
  usePassage,
  type PassageError,
  type SuppliedPassageHtml,
} from '../scripture/use-passage'
import type { TextDirection, VersionDirections } from '../scripture/use-version-directions'

export type { BibleTextViewPassageState } from '../types/bible-ui-types'

export type BibleTextViewNativeProps = {
  reference: string
  versionId: number
  fontSize: number
  /** Line box as a multiple of `fontSize`. A finite value above 0 is used as given. */
  lineHeight?: number
  fontFamily?: FontFamily
  showVerseNumbers?: boolean
  renderNotes?: boolean
  selectedVerses?: readonly number[]
  onVerseSelect?: (verses: number[]) => Promise<void>
  /** Absent hides footnote markers. A note nobody can open does not draw. */
  onFootnotePress?: (data: FootnoteData) => Promise<void>
  /** Host override. When set, wins over the version index for the painted passage. */
  scriptureDirection?: TextDirection
  /** Per-version text direction from the index; see ADR 0023. */
  versionDirections?: VersionDirections
  /** Supplied passage. Skips the fetch and the version gate. */
  passageState?: BibleTextViewPassageState
  /** Draws a marker on a verse number. Hidden verse numbers draw none. */
  verseIndicatorStyle?: VerseIndicatorStyleResolver
  /** A marker's tap. Wins over `onVerseSelect` where the two overlap. */
  onVerseIndicatorPress?: (target: VerseIndicatorTarget) => void
  /**
   * Loads the user's notes and marks noted verses.
   * Replaces `verseIndicatorStyle` and `onVerseIndicatorPress`.
   */
  onNoteIndicatorPress?: (target: VerseIndicatorTarget, notes: readonly Note[]) => void
}

const NO_SCOPE = { versionId: 0, book: '', chapter: '' }

/**
 * A USFM passage drawn with the reader's `Passage`. Grows with its text.
 * Reads the scheme from `ThemeContext`, so a theme override wraps it.
 */
export function BibleTextViewNative({
  reference,
  versionId,
  fontSize,
  lineHeight,
  fontFamily,
  showVerseNumbers = true,
  renderNotes = true,
  selectedVerses,
  onVerseSelect,
  onFootnotePress,
  scriptureDirection,
  versionDirections,
  passageState,
  verseIndicatorStyle,
  onVerseIndicatorPress,
  onNoteIndicatorPress,
}: BibleTextViewNativeProps): ReactNode {
  const { fetchBibleContent, permittedVersionIds, excludedVersionIds, permittedLanguageTags } =
    useYouVersion()
  const { t } = useSdkTranslation()
  const tokens = useTokens()
  const suppliedMode = passageState !== undefined
  const lookup = useBibleVersionAbbreviation(versionId, {
    enabled: !suppliedMode && permittedLanguageTags !== undefined,
  })
  const requested = useMemo(() => passageRefFor(reference), [reference])
  const filters: InternalVersionFilterProps = {
    permittedVersionIds,
    excludedVersionIds,
    permittedLanguageTags,
  }
  const gate: VersionGate = suppliedMode
    ? 'open'
    : requested === null
      ? 'refused'
      : versionGate(versionId, filters, lookup)
  const hostError = hostPassageError(passageState)
  const hostHtml = hostPassageHtml(passageState)
  const hostRef = hostHtml === null ? null : (passageRefFor(hostHtml.id) ?? requested)
  const address = hostRef ?? (suppliedMode || gate !== 'open' ? null : requested)
  const supplied: SuppliedPassageHtml | null =
    hostHtml !== null && address !== null
      ? { content: hostHtml.content, reference: hostHtml.reference }
      : null
  const load = usePassage(fetchBibleContent, versionId, address, supplied)
  // Supplied mode never paints a retained fetch: the host owns passage, loading, and error.
  const passage = suppliedMode && (hostHtml === null || address === null) ? null : load.passage
  const currentKey = address === null ? null : passageKey(versionId, address)
  const isCurrent = passage !== null && currentKey !== null && passage.key === currentKey
  // Intros load as passages but have no numeric chapter for paint.
  const scope = useMemo(() => highlightScopeFor(reference, versionId), [reference, versionId])
  const highlights = useHighlightPaint(scope)
  const noteMode = onNoteIndicatorPress !== undefined
  const { notes } = useChapterNotes({
    ...(scope ?? NO_SCOPE),
    enabled: noteMode && scope !== null && Platform.OS !== 'web',
  })
  const multiple = resolvedLineMultiple(lineHeight)
  // By the rendered passage's version: dimmed old text keeps its direction while the next loads.
  const versionDirection = passage ? versionDirections?.get(passage.versionId) : undefined
  const { look, paint } = usePassageStyle({
    passage,
    highlights,
    fontSize,
    lineMultiple: multiple,
    fontFamily,
    direction: scriptureDirection ?? versionDirection,
    isCurrent,
  })
  const selected = useMemo(() => new Set(selectedVerses ?? []), [selectedVerses])
  const drawNotes = renderNotes && onFootnotePress !== undefined
  const parsedBlocks = load.passage?.parsed.blocks
  const blocks = useMemo(
    () => visibleBlocks(parsedBlocks ?? [], { verseNumbers: showVerseNumbers, notes: drawNotes }),
    [drawNotes, parsedBlocks, showVerseNumbers],
  )
  const loaded = load.passage
  const resolver = useMemo<VerseIndicatorStyleResolver | undefined>(() => {
    if (!noteMode) {
      return verseIndicatorStyle
    }
    if (notes.length === 0) {
      return undefined
    }
    return (target) =>
      notes.some((note) => noteCoversVerse(note, target, target.verse))
        ? noteIndicatorStyle({
            tokens,
            highlighted: paint.has(target.verse),
            fontSize,
            accessibilityLabel: t('notesVerseIndicatorAccessibilityLabel', { verse: target.verse }),
          })
        : null
  }, [noteMode, verseIndicatorStyle, notes, tokens, paint, fontSize, t])
  const indicators = useMemo(
    () => (loaded === null ? undefined : resolveIndicators(blocks, loaded, resolver)),
    [blocks, loaded, resolver],
  )
  const latest = useRef({
    passage: load.passage,
    onVerseSelect,
    onFootnotePress,
    onVerseIndicatorPress,
    onNoteIndicatorPress,
    notes,
    selected,
  })
  latest.current = {
    passage: load.passage,
    onVerseSelect,
    onFootnotePress,
    onVerseIndicatorPress,
    onNoteIndicatorPress,
    notes,
    selected,
  }
  const pressIndicator = useCallback((verse: number): void => {
    const now = latest.current
    if (now.passage === null) {
      return
    }
    const target = indicatorTarget(now.passage, verse)
    if (now.onNoteIndicatorPress !== undefined) {
      now.onNoteIndicatorPress(target, notesForVerse(now.notes, target, verse))
    } else {
      now.onVerseIndicatorPress?.(target)
    }
  }, [])
  const pressVerse = useCallback((verse: number): void => {
    const now = latest.current
    if (now.onVerseSelect === undefined) {
      return
    }
    const next = new Set(now.selected)
    if (!next.delete(verse)) {
      next.add(verse)
    }
    Promise.resolve(now.onVerseSelect(normalizeVerses(next))).catch((cause) =>
      logSdkError('BibleTextView verse selection handler failed', cause),
    )
  }, [])
  const onNotePress = useCallback((verse: number | null, html: string): void => {
    const now = latest.current
    if (now.onFootnotePress === undefined) {
      return
    }
    Promise.resolve(now.onFootnotePress(footnoteFor(now.passage, verse, html))).catch((cause) =>
      logSdkError('BibleTextView footnote handler failed', cause),
    )
  }, [])

  const hostLoading = suppliedMode && (passageState?.loading ?? false)
  let message: string | null = null
  let onRetry: (() => void) | null = null
  if (suppliedMode) {
    if (hostError !== null) {
      message = t(passageErrorKey(hostError))
    } else if (hostLoading && passage === null) {
      // Spinner below. Do not surface a prior fetch error while the host is loading.
    } else if (hostHtml !== null && address === null) {
      message = t('passageUnavailable')
    } else if (load.error !== null) {
      // Bad supplied markup fails to parse before an idle empty state.
      message = t(passageErrorKey(load.error))
    } else if (passage === null) {
      // Idle empty supplied state — not a forever spinner (fetch is disabled).
      message = t('passageUnavailable')
    }
  } else if (gate === 'refused') {
    message = t('passageUnavailable')
  } else if (gate === 'lookupFailed' && lookup.error !== null) {
    message = t(passageErrorKey(lookup.error))
    onRetry = lookup.retry
  } else if (load.error !== null) {
    message = t(passageErrorKey(load.error))
    if (load.error !== 'unavailable') {
      onRetry = load.retry
    }
  }

  if (message !== null) {
    return (
      <View>
        <Text variant="muted">{message}</Text>
        {onRetry !== null && (
          <Button variant="outline" onPress={onRetry}>
            <Button.Text>{t('retry')}</Button.Text>
          </Button>
        )}
      </View>
    )
  }
  if (passage === null) {
    return <ActivityIndicator accessibilityLabel={t('loading')} />
  }
  return (
    <View
      pointerEvents={isCurrent ? 'auto' : 'none'}
      style={{
        // Passage pads highlightEndRoom; pull it back so words sit flush with the
        // host edge (same formula as the reader: desiredInset - highlightEndRoom).
        marginHorizontal: -highlightEndRoom(fontSize),
        opacity: isCurrent ? 1 : 0.4,
      }}
    >
      <Passage
        key={passage.key}
        blocks={blocks}
        look={look}
        selected={selected}
        paint={paint}
        focus={null}
        onVersePress={onVerseSelect === undefined ? undefined : pressVerse}
        onNotePress={onNotePress}
        indicators={indicators}
        onIndicatorPress={
          noteMode || onVerseIndicatorPress !== undefined ? pressIndicator : undefined
        }
      />
    </View>
  )
}

function resolvedLineMultiple(lineHeight: number | undefined): number {
  if (lineHeight !== undefined && Number.isFinite(lineHeight) && lineHeight > 0) {
    return lineHeight
  }
  return lineMultiple(READER_LINE_SPACING.DEFAULT)
}

function hostPassageError(state: BibleTextViewPassageState | undefined): PassageError | null {
  if (state?.error == null) {
    return null
  }
  if (state.error.status === 403 || state.error.status === 404) {
    return 'unavailable'
  }
  return 'failed'
}

function hostPassageHtml(
  state: BibleTextViewPassageState | undefined,
): { id: string; content: string; reference: string } | null {
  if (state === undefined || state.error != null || state.passage == null) {
    return null
  }
  return state.passage
}
