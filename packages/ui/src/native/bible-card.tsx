import { useControllableState } from '@radix-ui/react-use-controllable-state'
import {
  useAudioBibles,
  useYouVersion,
  type FetchBibleContent,
  type Highlight,
} from '@youversion/platform-react-native-expo-core'
import type {
  BibleVersionPickerPressData,
  FootnoteData,
  TextDirection,
} from '../types/bible-ui-types'
import type { DOMProps } from 'expo/dom'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import { useShallow } from 'zustand/react/shallow'
import { Button, Card, Text } from '../components/ui'
import { ThemeContext, useTheme, useTokens, type Theme } from '../hooks'
import { useBibleVersionAbbreviation } from '../hooks/use-bible-version-abbreviation'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import { DEFAULT_BIBLE_VERSION_ID } from '../lib/constants'
import { sameVersionFilters, type InternalVersionFilterProps } from '../lib/version-filter-props'
import { isVersionIdDecidablyUnusable, versionGate } from '../lib/version-usability'
import { useBibleCardVersionStore } from '../stores/bible-card-version-store'
import { sansFace } from '../theme/fonts'
import { BibleAppWordmark } from './bible-app-wordmark'
import { getBibleCardMetadata, type BibleCardMetadata } from './bible-card-metadata'
import { BibleVersionPickerSheet } from './bible-version-picker-sheet'
import { getImpl } from './component-impls'
import { HighlightsPaint } from './highlights-paint'
import { highlightScopeFor } from './highlight-scope'
import { NativeSheet } from './native-sheet'
import { audioPassageFromReference } from './bible-audio-clip'
import {
  audioPlaybackOptions,
  type AudioBiblePassage,
  type AudioBibleSelection,
  type BibleCardAudioPlaybackOptions,
} from './bible-audio-types'
import { loadBibleCardAudioButton } from './bible-card-audio-button-runtime'
import { useBibleCardAudioScopeId } from './bible-card-audio-scope'
import { loadBibleAudioSession } from './bible-audio-session-runtime'
import {
  BIBLE_CARD_AUDIO_DEFAULT_DIAMETER,
  BIBLE_CARD_AUDIO_PICKER_ALIGNED_DIAMETER,
} from '../theme/bible-card-audio'
import { PassageEmbed } from './scripture/passage-embed'

const DEFAULT_FONT_SIZE = 16
const DEFAULT_MAX_WIDTH = 700
/** Web `yv:card-content` when `maxWidth="100%"` — full-bleed shell, capped inner column. */
const FULL_BLEED_INNER_MAX_WIDTH = 600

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

export type BibleCardProps = {
  reference: string
  versionId?: number
  defaultVersionId?: number
  background?: 'light' | 'dark'
  showVersionPicker?: boolean
  /**
   * Caps the painted shell. A number is pixels. `'100%'` fills the parent
   * and keeps the 600px inner column. Omit for 700.
   */
  maxWidth?: number | '100%'
  scriptureDirection?: TextDirection
  /**
   * @deprecated Ignored. Text renders natively. Will be removed in the next major.
   */
  dom?: DOMProps
  theme?: 'light' | 'dark' | 'system'
  onVersionChange?: (versionId: number) => void
  onVersionPickerPress?: (data: BibleVersionPickerPressData) => Promise<void>
  onFootnotePress?: (data: FootnoteData) => Promise<void>
  audioPlayback?: boolean | BibleCardAudioPlaybackOptions
  audioBibleSelection?: AudioBibleSelection
}

export type { AudioBiblePassage, AudioBibleSelection, BibleCardAudioPlaybackOptions }

type BibleCardBodyProps = Omit<
  BibleCardProps,
  | 'theme'
  | 'versionId'
  | 'defaultVersionId'
  | 'onVersionChange'
  | 'onVersionPickerPress'
  | 'onFootnotePress'
  | 'showVersionPicker'
  | 'background'
  | 'audioPlayback'
  | 'audioBibleSelection'
> &
  InternalVersionFilterProps & {
    highlights: Highlight[]
    fetchBibleContent: FetchBibleContent
    resolvedTheme: Theme
    versionId: number | undefined
    onVersionPickerPress: (data: BibleVersionPickerPressData) => Promise<void>
    onFootnotePress?: (data: FootnoteData) => Promise<void>
    showVersionPicker: boolean
    versionPickerRequiresLanguageId: boolean
    showVersionPickerSheet: boolean
    isVersionPickerOpen: boolean
    onCloseVersionPicker: () => void
    onSelectVersion: (newVersionId: number) => Promise<void>
    showFootnoteSheet: boolean
    footnoteData: FootnoteData | null
    footnoteOpenKey: number
    onCloseFootnote: () => void
    audioOptions: BibleCardAudioPlaybackOptions | null
    audioSelection: AudioBibleSelection | undefined
    audioPassage: AudioBiblePassage | null
    audioOwnerId: string
    audioScopeId: string
    onRetry?: () => void
  }

type BibleCardMetadataKey = {
  reference: string
  versionId: number
  filters: InternalVersionFilterProps
  fetchBibleContent: FetchBibleContent
}

function metadataMatchesKey(
  loadedFor: BibleCardMetadataKey | null,
  versionId: number | undefined,
  reference: string,
  filters: InternalVersionFilterProps,
  fetchBibleContent: FetchBibleContent,
): loadedFor is BibleCardMetadataKey {
  return (
    loadedFor != null &&
    versionId != null &&
    loadedFor.versionId === versionId &&
    loadedFor.reference === reference &&
    loadedFor.fetchBibleContent === fetchBibleContent &&
    sameVersionFilters(loadedFor.filters, filters)
  )
}

function useBibleCardChromeMetadata(
  fetchBibleContent: FetchBibleContent,
  versionId: number | undefined,
  reference: string,
  filters: InternalVersionFilterProps,
): BibleCardMetadata | null {
  const [metadata, setMetadata] = useState<BibleCardMetadata | null>(null)
  const loadedForRef = useRef<BibleCardMetadataKey | null>(null)
  const { permittedVersionIds, excludedVersionIds, permittedLanguageTags } = filters

  useEffect(() => {
    if (versionId == null) {
      setMetadata(null)
      loadedForRef.current = null
      return
    }
    let cancelled = false
    const requestFilters = { permittedVersionIds, excludedVersionIds, permittedLanguageTags }
    void getBibleCardMetadata(fetchBibleContent, versionId, reference, requestFilters).then(
      (data) => {
        if (!cancelled) {
          setMetadata(data)
          loadedForRef.current = {
            versionId,
            reference,
            filters: requestFilters,
            fetchBibleContent,
          }
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [
    fetchBibleContent,
    versionId,
    reference,
    permittedVersionIds,
    excludedVersionIds,
    permittedLanguageTags,
  ])

  return metadataMatchesKey(loadedForRef.current, versionId, reference, filters, fetchBibleContent)
    ? metadata
    : null
}

function BibleCardBody({
  highlights,
  fetchBibleContent,
  permittedVersionIds,
  excludedVersionIds,
  permittedLanguageTags,
  resolvedTheme,
  versionId,
  onVersionPickerPress,
  onFootnotePress,
  showVersionPicker,
  versionPickerRequiresLanguageId,
  showVersionPickerSheet,
  isVersionPickerOpen,
  onCloseVersionPicker,
  onSelectVersion,
  showFootnoteSheet,
  footnoteData,
  footnoteOpenKey,
  onCloseFootnote,
  audioOptions,
  audioSelection,
  audioPassage,
  audioOwnerId,
  audioScopeId,
  onRetry,
  reference,
  scriptureDirection,
  maxWidth = DEFAULT_MAX_WIDTH,
}: BibleCardBodyProps): ReactNode {
  const { t } = useSdkTranslation()
  const metadata = useBibleCardChromeMetadata(fetchBibleContent, versionId, reference, {
    permittedVersionIds,
    excludedVersionIds,
    permittedLanguageTags,
  })
  const FootnoteContent = getImpl('FootnoteContent')
  const tokens = useTokens()
  const title =
    metadata?.reference == null
      ? undefined
      : metadata.abbreviation == null
        ? metadata.reference
        : `${metadata.reference} ${metadata.abbreviation}`
  const versionPickerDisabled = versionPickerRequiresLanguageId && metadata?.languageTag == null
  const isFullBleed = maxWidth === '100%'

  return (
    <ThemeContext.Provider value={resolvedTheme}>
      <Card testID="bible-card" style={{ maxWidth, width: '100%', alignSelf: 'center' }}>
        <View
          testID="bible-card-inner"
          style={isFullBleed ? styles.fullBleedInner : styles.defaultInner}
        >
          <BibleCardHeader
            title={title}
            abbreviation={metadata?.abbreviation}
            showVersionPicker={showVersionPicker}
            versionLabel={t('selectVersion')}
            versionAriaLabel={t('changeBibleVersionAriaLabel')}
            versionPickerDisabled={versionPickerDisabled}
            onVersionPress={() => {
              if (versionPickerRequiresLanguageId && metadata?.languageTag == null) {
                return
              }
              void onVersionPickerPress({
                versionId: versionId ?? DEFAULT_BIBLE_VERSION_ID,
                languageId: metadata?.languageTag ?? '',
              })
            }}
            audioOptions={audioOptions}
            audioSelection={audioSelection}
            audioPassage={audioPassage}
            audioOwnerId={audioOwnerId}
            audioScopeId={audioScopeId}
          />
          <Card.Content>
            {versionId === undefined ? null : (
              <PassageEmbed
                reference={reference}
                versionId={versionId}
                highlights={highlights}
                fontSize={DEFAULT_FONT_SIZE}
                font="serif"
                headings
                direction={scriptureDirection}
                onFootnotePress={onFootnotePress}
                onRetry={onRetry}
              />
            )}
          </Card.Content>
          <Card.Footer style={styles.footer}>
            <Text
              style={[
                styles.copyright,
                { color: tokens.mutedForeground },
                sansFace(tokens.fontFamily.sans, 700),
              ]}
            >
              {metadata?.copyright ?? ''}
            </Text>
            <BibleAppWordmark testID="bible-card-attribution" />
          </Card.Footer>
        </View>
      </Card>
      {showVersionPickerSheet && (
        <BibleVersionPickerSheet
          isOpen={isVersionPickerOpen}
          onClose={onCloseVersionPicker}
          versionId={versionId}
          theme={resolvedTheme}
          onSelect={onSelectVersion}
        />
      )}
      {showFootnoteSheet && (
        <NativeSheet
          isOpen={!!footnoteData}
          openKey={footnoteOpenKey}
          onClose={onCloseFootnote}
          theme={resolvedTheme}
          enableContentPanningGesture={false}
        >
          <FootnoteContent
            data={footnoteData ?? EMPTY_FOOTNOTE}
            theme={resolvedTheme}
            versionAbbreviation={metadata?.abbreviation}
            scriptureDirection={scriptureDirection}
            fontSize={DEFAULT_FONT_SIZE}
          />
        </NativeSheet>
      )}
    </ThemeContext.Provider>
  )
}

type BibleCardHeaderProps = {
  title: string | undefined
  abbreviation: string | undefined
  showVersionPicker: boolean
  versionLabel: string
  versionAriaLabel: string
  versionPickerDisabled: boolean
  onVersionPress: () => void
  audioOptions: BibleCardAudioPlaybackOptions | null
  audioSelection: AudioBibleSelection | undefined
  audioPassage: AudioBiblePassage | null
  audioOwnerId: string
  audioScopeId: string
}

function BibleCardAudioButtonSlot({
  passage,
  selection,
  options,
  ownerId,
  scopeId,
  diameter,
}: {
  passage: AudioBiblePassage
  selection: AudioBibleSelection | undefined
  options: BibleCardAudioPlaybackOptions
  ownerId: string
  scopeId: string
  diameter: number
}): ReactNode {
  const audioApi = useAudioBibles()
  const { appKey, apiHost, installationId } = useYouVersion()
  const source = useMemo(
    () => ({ appKey, apiHost, installationId }),
    [appKey, apiHost, installationId],
  )
  const AudioButton = loadBibleCardAudioButton()
  return (
    <AudioButton
      api={audioApi}
      source={source}
      passage={passage}
      selection={selection}
      options={options}
      ownerId={ownerId}
      scopeId={scopeId}
      diameter={diameter}
    />
  )
}

function BibleCardHeader({
  title,
  abbreviation,
  showVersionPicker,
  versionLabel,
  versionAriaLabel,
  versionPickerDisabled,
  onVersionPress,
  audioOptions,
  audioSelection,
  audioPassage,
  audioOwnerId,
  audioScopeId,
}: BibleCardHeaderProps): ReactNode {
  const tokens = useTokens()
  const [pickerHeight, setPickerHeight] = useState(BIBLE_CARD_AUDIO_PICKER_ALIGNED_DIAMETER)
  const diameter = showVersionPicker ? pickerHeight : BIBLE_CARD_AUDIO_DEFAULT_DIAMETER

  return (
    <Card.Header style={styles.header}>
      <View style={styles.titleBlock}>
        {title ? (
          <Text
            accessibilityRole="header"
            style={[
              styles.referenceTitle,
              { color: tokens.cardForeground },
              sansFace(tokens.fontFamily.sans, 700),
            ]}
          >
            {title}
          </Text>
        ) : null}
      </View>
      {audioOptions !== null && audioPassage !== null ? (
        <BibleCardAudioButtonSlot
          passage={audioPassage}
          selection={audioSelection}
          options={audioOptions}
          ownerId={audioOwnerId}
          scopeId={audioScopeId}
          diameter={diameter}
        />
      ) : null}
      {showVersionPicker ? (
        <Button
          variant="secondary"
          accessibilityLabel={versionAriaLabel}
          disabled={versionPickerDisabled}
          onPress={onVersionPress}
          testID="bible-card-version"
          onLayout={(event) => {
            const { height } = event.nativeEvent.layout
            if (height > 0 && height !== pickerHeight) {
              setPickerHeight(height)
            }
          }}
        >
          <Button.Text>{abbreviation ?? versionLabel}</Button.Text>
        </Button>
      ) : null}
    </Card.Header>
  )
}

export function BibleCard({
  theme: themeOverride,
  background,
  versionId: controlledVersionId,
  defaultVersionId = DEFAULT_BIBLE_VERSION_ID,
  onVersionChange,
  onVersionPickerPress: consumerOnVersionPickerPress,
  onFootnotePress: consumerOnFootnotePress,
  // Matches the React Web SDK default (BibleCard hides the version picker unless opted in).
  showVersionPicker = false,
  audioPlayback,
  audioBibleSelection,
  dom: _dom,
  ...props
}: BibleCardProps): ReactNode {
  const context = useYouVersion()
  const audioOwnerId = useId()
  const audioScopeFromContext = useBibleCardAudioScopeId()
  const audioScopeId = audioScopeFromContext ?? audioOwnerId
  const audioOptions = audioPlaybackOptions(audioPlayback)
  // Web SDK `background` forces the surface scheme when `theme` is omitted.
  const resolvedTheme = useTheme(themeOverride ?? background)

  // This mimics how it's done in the React Web SDK.
  // Controlled only when both versionId + onVersionChange are provided.
  // versionId alone seeds uncontrolled state, preserving backwards compatibility
  // with consumers who use the version picker without an onChange handler.
  const isControlled = controlledVersionId !== undefined && onVersionChange !== undefined

  const { versionId: storedVersionId, setVersionId: setStoredVersionId } = useBibleCardVersionStore(
    useShallow((s) => ({
      versionId: s.versionId,
      setVersionId: s.setVersionId,
    })),
  )

  const [versionId, setVersionId] = useControllableState({
    prop: isControlled ? controlledVersionId : undefined,
    defaultProp: isControlled
      ? defaultVersionId
      : (storedVersionId ?? controlledVersionId ?? defaultVersionId),
    onChange: (newVersionId) => {
      if (!isControlled) setStoredVersionId(newVersionId)
      onVersionChange?.(newVersionId)
    },
  })

  const [openFootnote, setOpenFootnote] = useState<OpenFootnote | null>(null)
  // footnote data can stay set across repeated taps, so track each tap as an open event.
  const [footnoteOpenKey, setFootnoteOpenKey] = useState(0)
  // Compare filter values / refusal, not array identity — hosts often pass inline lists.
  const filters: InternalVersionFilterProps = {
    permittedVersionIds: context.permittedVersionIds,
    excludedVersionIds: context.excludedVersionIds,
    permittedLanguageTags: context.permittedLanguageTags,
  }
  const versionRefused = isVersionIdDecidablyUnusable(versionId, filters)
  // Lookup only when a language list can still refuse this id — same gate as PassageEmbed.
  const needsLanguage =
    versionId !== undefined &&
    context.permittedLanguageTags !== undefined &&
    !versionRefused
  const lookup = useBibleVersionAbbreviation(versionId ?? DEFAULT_BIBLE_VERSION_ID, {
    enabled: needsLanguage,
  })
  const audioAllowed =
    versionId !== undefined && versionGate(versionId, filters, lookup) === 'open'
  // Omitted and [] must differ: [] refuses every language, omitted does not.
  const languageFilterKey =
    context.permittedLanguageTags === undefined
      ? undefined
      : context.permittedLanguageTags.join(',')
  // Keep the passage on the note and treat a mismatch as closed, on this render.
  // An effect would leave the previous note up for a frame. `0` and `1` keep an
  // omitted language list distinct from an empty one.
  const footnotePassageKey = `${props.reference}|${versionId ?? ''}|${versionRefused ? 1 : 0}|${
    languageFilterKey === undefined ? '0' : `1:${languageFilterKey}`
  }`
  if (openFootnote !== null && openFootnote.passageKey !== footnotePassageKey) {
    setOpenFootnote(null)
  }
  const footnoteData =
    openFootnote !== null && openFootnote.passageKey === footnotePassageKey
      ? openFootnote.data
      : null
  const audioEnabled = audioPlayback !== false && audioPlayback !== undefined
  const audioPassage =
    !audioAllowed || !audioEnabled
      ? null
      : audioPassageFromReference(props.reference, versionId)
  const audioLiveRef = useRef(false)
  useEffect(() => {
    if (!audioEnabled) {
      return
    }
    loadBibleAudioSession().getSharedBibleAudioPlayback().stopOwner(audioOwnerId)
  }, [props.reference, versionId, audioOwnerId, audioEnabled])
  useEffect(() => {
    const live = audioEnabled && audioAllowed
    if (!live && audioLiveRef.current) {
      loadBibleAudioSession().getSharedBibleAudioPlayback().stopOwner(audioOwnerId)
    }
    audioLiveRef.current = live
  }, [audioEnabled, audioAllowed, audioOwnerId])
  useEffect(() => {
    return () => {
      if (!audioLiveRef.current) {
        return
      }
      loadBibleAudioSession().stopOwnerIfInitialized(audioOwnerId)
    }
  }, [audioOwnerId])
  const [isVersionPickerOpen, setIsVersionPickerOpen] = useState(false)

  // NativeSheet / BibleVersionPickerSheet are no-ops on web. Keep the consumer
  // handler path live; hide the built-in trigger when only the sheet would open.
  const canShowVersionPicker =
    showVersionPicker && (Platform.OS !== 'web' || consumerOnVersionPickerPress != null)

  const handleVersionPickerPress = async (data: BibleVersionPickerPressData) => {
    if (!canShowVersionPicker) return
    if (consumerOnVersionPickerPress) {
      await consumerOnVersionPickerPress(data)
      return
    }
    if (Platform.OS === 'web') return
    setIsVersionPickerOpen(true)
  }

  const handleFootnotePress = async (data: FootnoteData) => {
    setOpenFootnote({ data, passageKey: footnotePassageKey })
    setFootnoteOpenKey((key) => key + 1)
  }

  const onFootnotePress =
    Platform.OS !== 'web' ? (consumerOnFootnotePress ?? handleFootnotePress) : undefined

  const showVersionPickerSheet =
    Platform.OS !== 'web' && showVersionPicker && !consumerOnVersionPickerPress
  const showFootnoteSheet = Platform.OS !== 'web' && !consumerOnFootnotePress
  const scope = highlightScopeFor(props.reference, versionId)

  return (
    <HighlightsPaint scope={scope}>
      {(highlights) => (
        <BibleCardBody
          {...props}
          highlights={highlights}
          fetchBibleContent={context.fetchBibleContent}
          permittedVersionIds={context.permittedVersionIds}
          excludedVersionIds={context.excludedVersionIds}
          permittedLanguageTags={context.permittedLanguageTags}
          resolvedTheme={resolvedTheme}
          versionId={versionId}
          onVersionPickerPress={handleVersionPickerPress}
          onFootnotePress={onFootnotePress}
          showVersionPicker={canShowVersionPicker}
          versionPickerRequiresLanguageId={consumerOnVersionPickerPress != null}
          showVersionPickerSheet={showVersionPickerSheet}
          isVersionPickerOpen={isVersionPickerOpen}
          onCloseVersionPicker={() => setIsVersionPickerOpen(false)}
          onSelectVersion={async (newVersionId) => {
            setVersionId(newVersionId)
          }}
          showFootnoteSheet={showFootnoteSheet}
          footnoteData={footnoteData}
          footnoteOpenKey={footnoteOpenKey}
          onCloseFootnote={() => setOpenFootnote(null)}
          audioOptions={audioOptions}
          audioSelection={audioBibleSelection}
          audioPassage={audioPassage}
          audioOwnerId={audioOwnerId}
          audioScopeId={audioScopeId}
          onRetry={lookup.retry}
        />
      )}
    </HighlightsPaint>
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
  // Matches Web BibleCardHeaderReference: 12px uppercase bold tracked.
  referenceTitle: {
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  // Web `yv:w-full` when the shell itself is the content measure.
  defaultInner: {
    width: '100%',
    gap: 24,
  },
  // Web `yv:card-content` for maxWidth="100%": full-bleed shell, 600px column.
  fullBleedInner: {
    width: '100%',
    maxWidth: FULL_BLEED_INNER_MAX_WIDTH,
    alignSelf: 'center',
    gap: 24,
  },
  footer: {
    justifyContent: 'space-between',
  },
  // Matches Web BibleCard copyright: 8px bold.
  copyright: {
    flex: 1,
    flexShrink: 1,
    fontSize: 8,
    lineHeight: 12,
  },
})
