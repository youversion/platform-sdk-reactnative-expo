import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  AccessibilityInfo,
  ActivityIndicator,
  I18nManager,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type TextProps,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, Mask, Path, Rect } from 'react-native-svg'

import { Button } from '../../components/ui/button'
import { Popover } from '../../components/ui/popover'
import { Text } from '../../components/ui/text'
import { useTheme } from '../../hooks/use-theme'
import { useTokens } from '../../hooks/use-tokens'
import { useSdkTranslation } from '../../i18n/use-sdk-translation'
import type { FontFamily } from '../../lib/reader-fonts'
import { sleepTimerLabel } from '../../lib/sleep-timer-label'
import { minTouchTarget, touchSlop } from '../../lib/touch-target'
import { BIBLE_CARD_AUDIO_PROGRESS_COLOR } from '../../theme/bible-card-audio'
import {
  READER_LYRICS_DRAWER_RADIUS,
  READER_LYRICS_DRAWER_SHADOW,
  READER_LYRICS_DRAWER_TAB_GAP,
  READER_LYRICS_SCRUB_THUMB_SHADOW,
} from '../../theme/reader-lyrics-drawer'
import { sansFace } from '../../theme/fonts'
import { palette } from '../../theme/palette'
import type { TimedVerse } from '../../audio/bible-audio-clip'
import { CheckIcon } from '../../components/icons/check-icon'
import { ChevronLeftIcon } from '../../components/icons/chevron-left-icon'
import { ChevronRightIcon } from '../../components/icons/chevron-right-icon'
import {
  TransportNowPlayingIcon,
  TransportPauseIcon,
  TransportPlayIcon,
  TransportSkipIcon,
} from '../../components/icons/transport-icons'
import type { ReaderRecording } from '../reader-audio-load'
import { PLAYBACK_RATES, SLEEP_MINUTES } from './reader-lyrics-controller'
import { ReaderLyricsPassage } from './reader-lyrics-passage'
import type { Block } from '../../scripture/parse-passage'
import { useReaderLyricsLive, type ReaderLyricsLive, type ReaderLyricsLiveSource } from '../use-reader-lyrics'

export type ReaderLyricsViewProps = {
  title: string
  /** `title` may still name the previous version's book. */
  titleLoading?: boolean
  versionLabel: string
  /** `versionLabel` may still name the previous version. */
  versionLoading?: boolean
  /** Null while the chapter's text loads. Empty for audio-only text: nothing to follow, but still playable. */
  blocks: readonly Block[] | null
  rtl: boolean
  book: string
  chapter: string
  fontSize: number
  fontFamily: FontFamily
  lineSpacing: number
  foregroundColor?: string
  verse: TimedVerse | null
  position: number
  isPlaying: boolean
  showsDrawer: boolean
  changingChapter: boolean
  rate: number
  sleepMinutes: number | null
  recording: ReaderRecording | null
  recordings: readonly ReaderRecording[]
  /** Other narrators may still arrive; the picker's row is held so the transport doesn't jump. */
  narratorsPending: boolean
  canPreviousChapter: boolean
  canNextChapter: boolean
  canPreviousVerse: boolean
  canNextVerse: boolean
  /** The cue each verse step lands on; names the step for screen readers. */
  previousVerseTarget: TimedVerse | null
  nextVerseTarget: TimedVerse | null
  onBack: () => void
  onToggleDrawer: () => void
  onTogglePlay: () => void
  onPreviousVerse: () => void
  onNextVerse: () => void
  onPreviousChapter: () => void
  onNextChapter: () => void
  onSeek: (seconds: number) => void
  /** Reader drawer only: a scrubber drag must not collapse the drawer. */
  onScrubbingChange?: (scrubbing: boolean) => void
  onRate: (rate: number) => void
  onSleep: (minutes: number | null) => void
  onSelectNarrator: (id: string) => void
  /**
   * Host UI below the reader (e.g. tab bar). The audio card docks above this inset.
   * Bottom inset before the tab gap (`readerLyricsBottomChromeInset`).
   */
  bottomChromeInset?: number
}

export type ReaderLyricsLiveViewProps = Omit<ReaderLyricsViewProps, keyof ReaderLyricsLive> & {
  live: ReaderLyricsLiveSource
}

/** Subscribes to playback here, below the Reader, so status ticks re-render only the Lyrics view. */
export function ReaderLyricsLiveView({ live, ...props }: ReaderLyricsLiveViewProps): ReactNode {
  const state = useReaderLyricsLive(live)
  return <ReaderLyricsView {...props} {...state} />
}

/**
 * The audio card Lyrics docks at the bottom. Reader drawer mode reuses the
 * expanded card over the chapter instead of covering the reader.
 */
export function ReaderAudioDrawerPanel(props: ReaderLyricsViewProps): ReactNode {
  return <Drawer {...props} />
}

export function ReaderLyricsView(props: ReaderLyricsViewProps): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()
  const reduceMotion = useReduceMotion()
  const topInset = useStatusBarOverlap()
  const dockBottom = (props.bottomChromeInset ?? 0) + READER_LYRICS_DRAWER_TAB_GAP
  const loadingCopy = t('loading')

  // Once per chapter change: the spinner alone is silent to screen readers.
  useEffect(() => {
    if (props.changingChapter) {
      AccessibilityInfo.announceForAccessibility(loadingCopy)
    }
  }, [loadingCopy, props.changingChapter])

  return (
    <View
      ref={topInset.ref}
      onLayout={topInset.onLayout}
      testID="reader-lyrics"
      style={[styles.fill, { backgroundColor: tokens.background, paddingTop: topInset.padding }]}
    >
      <View style={styles.passage}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          testID="readerLyricsBack"
          onPress={props.onBack}
          style={styles.back}
        >
          <ChevronLeftIcon color={tokens.foreground} size={22} />
        </Pressable>
        {props.changingChapter || props.blocks === null ? (
          <View testID="readerLyricsTextLoading" style={styles.waiting}>
            <ActivityIndicator color={tokens.mutedForeground} />
          </View>
        ) : (
          <ReaderLyricsPassage
            blocks={props.blocks}
            rtl={props.rtl}
            book={props.book}
            chapter={props.chapter}
            verse={props.verse}
            position={props.position}
            playing={props.isPlaying}
            reduceMotion={reduceMotion}
            rate={props.rate}
            fontSize={props.fontSize}
            fontFamily={props.fontFamily}
            lineSpacing={props.lineSpacing}
            foregroundColor={props.foregroundColor}
          />
        )}
      </View>
      <View style={[styles.drawerDock, { paddingBottom: dockBottom }]}>
        <Drawer {...props} />
      </View>
    </View>
  )
}

/**
 * The part of the top safe area this view actually sits under. Hosts often place the
 * reader below the status bar already; padding the full inset there doubles the gap.
 */
function useStatusBarOverlap() {
  const { top } = useSafeAreaInsets()
  const ref = useRef<View>(null)
  const [windowY, setWindowY] = useState(0)
  const measure = (): void => {
    ref.current?.measureInWindow((_x, y) => setWindowY(y))
  }
  // Fabric measures synchronously here, so the first paint already has the right padding.
  useLayoutEffect(measure, [])
  return { ref, onLayout: measure, padding: Math.max(0, top - windowY) }
}

function Drawer(props: ReaderLyricsViewProps): ReactNode {
  const tokens = useTokens()
  const theme = useTheme()
  const { t } = useSdkTranslation()
  const recording = props.recording
  const compact = !props.showsDrawer
  const drawerFill = theme === 'light' ? tokens.background : tokens.card
  // The chapter skips stay live so a listener can step past a slow chapter; the rest belongs to the old recording.
  const loading = props.changingChapter

  if (compact) {
    return (
      <DrawerChrome compact drawerFill={drawerFill}>
        <CompactDrawer
          {...props}
          recording={recording}
          tokens={tokens}
          t={t}
        />
      </DrawerChrome>
    )
  }

  return (
    <DrawerChrome compact={false} holdHeight={props.changingChapter} drawerFill={drawerFill}>
      <DrawerHeader {...props} tokens={tokens} t={t} />
      {loading || recording !== null ? (
        <>
          <View style={styles.transport}>
            <SkipButton
              testID="readerAudioPreviousChapter"
              label={t('previousChapterAriaLabel')}
              disabled={!props.canPreviousChapter}
              onPress={props.onPreviousChapter}
              icon="chapter"
              direction="previous"
              color={tokens.foreground}
            />
            <SkipButton
              testID="readerAudioPreviousVerse"
              label={
                formatVerseLabel(props.previousVerseTarget, t) ??
                t('audio.previousVerse', { defaultValue: 'Previous verse' })
              }
              disabled={loading || !props.canPreviousVerse}
              onPress={props.onPreviousVerse}
              icon="verse"
              direction="previous"
              color={tokens.foreground}
            />
            <Button
              size="icon"
              accessibilityLabel={
                props.isPlaying
                  ? t('audio.pause', { defaultValue: 'Pause' })
                  : t('audio.play', { defaultValue: 'Play' })
              }
              testID="readerAudioPlayPause"
              disabled={loading}
              onPress={props.onTogglePlay}
              style={[styles.play, { backgroundColor: tokens.foreground }]}
            >
              <Button.Icon
                as={props.isPlaying ? TransportPauseIcon : TransportPlayIcon}
                color={tokens.background}
                size={24}
              />
            </Button>
            <SkipButton
              testID="readerAudioNextVerse"
              label={
                formatVerseLabel(props.nextVerseTarget, t) ??
                t('audio.nextVerse', { defaultValue: 'Next verse' })
              }
              disabled={loading || !props.canNextVerse}
              onPress={props.onNextVerse}
              icon="verse"
              direction="next"
              color={tokens.foreground}
            />
            <SkipButton
              testID="readerAudioNextChapter"
              label={t('nextChapterAriaLabel')}
              disabled={!props.canNextChapter}
              onPress={props.onNextChapter}
              icon="chapter"
              direction="next"
              color={tokens.foreground}
            />
          </View>
          {loading || recording === null ? (
            <ActivityIndicator
              testID="readerAudioChapterLoading"
              color={tokens.mutedForeground}
              style={styles.chapterLoading}
            />
          ) : (
            <>
              <PlaybackMeter
                clipKey={`${recording.id}|${recording.clip.url}`}
                start={recording.clip.startSeconds}
                end={recording.clip.endSeconds}
                position={props.position}
                ink={tokens.foreground}
                verse={props.verse}
                rate={props.rate}
                sleepMinutes={props.sleepMinutes}
                onSeek={props.onSeek}
                onScrubbingChange={props.onScrubbingChange}
                onRate={props.onRate}
                onSleep={props.onSleep}
                t={t}
              />
              <NarratorMenu
                recordings={props.recordings}
                pending={props.narratorsPending}
                currentId={recording.id}
                onSelect={props.onSelectNarrator}
              />
              <Attribution recording={recording} />
            </>
          )}
        </>
      ) : null}
    </DrawerChrome>
  )
}

function DrawerChrome({
  compact,
  holdHeight = false,
  drawerFill,
  children,
}: {
  compact: boolean
  holdHeight?: boolean
  drawerFill: string
  children: ReactNode
}): ReactNode {
  // A chapter load swaps the transport for a spinner; keep the card's last height so nothing jumps.
  const [expandedHeight, setExpandedHeight] = useState<number | null>(null)
  const held = !compact && holdHeight && expandedHeight !== null ? { minHeight: expandedHeight } : null
  return (
    <View style={styles.drawerOuter}>
      <View
        onLayout={(event) => {
          if (!compact && !holdHeight) {
            setExpandedHeight(event.nativeEvent.layout.height)
          }
        }}
        style={[
          styles.drawer,
          compact ? styles.drawerCompact : styles.drawerExpanded,
          held,
          { backgroundColor: drawerFill },
        ]}
      >
        {children}
      </View>
    </View>
  )
}

type DrawerChromeProps = {
  tokens: ReturnType<typeof useTokens>
  t: (key: string, options?: { defaultValue?: string; verse?: string | number; verses?: string }) => string
}

const CHEVRON_UP = { transform: [{ rotate: '90deg' }] }
// The 44x24 compact Play and the 32pt speed and clock triggers keep their drawn size; touches reach the minimum.
const COMPACT_PLAY_SLOP = touchSlop(44, 24)
const MENU_TRIGGER_SLOP = touchSlop(32, 44)
const ATTRIBUTION_HEIGHT = 32
const ATTRIBUTION_SLOP = touchSlop(minTouchTarget(), ATTRIBUTION_HEIGHT)
const CHEVRON_DOWN = { transform: [{ rotate: '-90deg' }] }

/** `Button.Icon` takes no style, so the rotation lives in a wrapper. */
function ChevronUpIcon({ color, size }: { color: string; size: number }): ReactNode {
  return <ChevronLeftIcon color={color} size={size} style={CHEVRON_UP} />
}

function ChevronDownIcon({ color, size }: { color: string; size: number }): ReactNode {
  return <ChevronLeftIcon color={color} size={size} style={CHEVRON_DOWN} />
}

/** Hides a label that is still loading but keeps its space, so the drawer does not jump. */
function staleLabelProps(
  loading: boolean | undefined,
): Pick<TextProps, 'accessibilityElementsHidden' | 'importantForAccessibility'> {
  return loading === true
    ? { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' }
    : {}
}

function CompactDrawer(
  props: ReaderLyricsViewProps & DrawerChromeProps & { recording: ReaderRecording | null },
): ReactNode {
  const { tokens, t, title, titleLoading, versionLabel, versionLoading } = props
  const { isPlaying, onToggleDrawer, onTogglePlay } = props
  const playLabel = isPlaying
    ? t('audio.pause', { defaultValue: 'Pause' })
    : t('audio.play', { defaultValue: 'Play' })
  return (
    <View style={styles.compactSheet}>
      <View style={styles.compactControls}>
        <Button
          variant="ghost"
          size="icon"
          accessibilityLabel={t('audio.expandControls')}
          testID="readerAudioExpand"
          onPress={onToggleDrawer}
          style={styles.compactChevronButton}
        >
          <Button.Icon as={ChevronUpIcon} color={tokens.mutedForeground} />
        </Button>
        <View style={styles.headerSpacer} />
        {props.recording !== null ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playLabel}
            // While the next chapter loads, the recording is still the previous chapter's.
            accessibilityState={{ disabled: props.changingChapter }}
            disabled={props.changingChapter}
            testID="readerAudioCollapsedPlayPause"
            onPress={onTogglePlay}
            hitSlop={COMPACT_PLAY_SLOP}
            style={[styles.compactPlayingHit, props.changingChapter && styles.disabled]}
          >
            {isPlaying ? (
              <TransportNowPlayingIcon color={BIBLE_CARD_AUDIO_PROGRESS_COLOR} />
            ) : (
              <TransportPlayIcon color={BIBLE_CARD_AUDIO_PROGRESS_COLOR} size={20} />
            )}
          </Pressable>
        ) : null}
      </View>
      <View style={styles.compactMeta} pointerEvents="none">
        <Text
          {...staleLabelProps(titleLoading)}
          style={{
            ...drawerTitleStyle(tokens.foreground),
            ...sansFace(tokens.fontFamily.sans, 700),
            ...(titleLoading === true && styles.staleLabel),
          }}
          numberOfLines={1}
        >
          {title}
        </Text>
        {versionLabel.length > 0 && (
          <Text
            {...staleLabelProps(versionLoading)}
            style={[
              versionStyle(tokens.mutedForeground, true),
              versionLoading === true && styles.staleLabel,
            ]}
          >
            {versionLabel}
          </Text>
        )}
      </View>
      {props.changingChapter ? (
        <ActivityIndicator
          testID="readerAudioChapterLoading"
          color={tokens.mutedForeground}
          style={styles.compactLoading}
        />
      ) : props.recording !== null ? (
        <Attribution recording={props.recording} compact />
      ) : null}
    </View>
  )
}

function DrawerHeader({
  tokens,
  t,
  title,
  titleLoading,
  versionLabel,
  versionLoading,
  onToggleDrawer,
}: ReaderLyricsViewProps & DrawerChromeProps): ReactNode {
  return (
    <View style={styles.headerStack}>
      <View style={styles.headerTitles} pointerEvents="none">
        <Text
          {...staleLabelProps(titleLoading)}
          style={{
            ...drawerTitleStyle(tokens.foreground),
            ...sansFace(tokens.fontFamily.sans, 700),
            ...(titleLoading === true && styles.staleLabel),
          }}
          numberOfLines={2}
        >
          {title}
        </Text>
        {versionLabel.length > 0 && (
          <Text
            {...staleLabelProps(versionLoading)}
            style={[
              versionStyle(tokens.mutedForeground),
              styles.versionExpanded,
              versionLoading === true && styles.staleLabel,
            ]}
          >
            {versionLabel}
          </Text>
        )}
      </View>
      <View style={styles.headerControls}>
        <Button
          variant="ghost"
          size="icon"
          accessibilityLabel={t('audio.collapseControls')}
          testID="readerAudioCollapse"
          onPress={onToggleDrawer}
          style={styles.headerChevronButton}
        >
          <Button.Icon as={ChevronDownIcon} color={tokens.mutedForeground} />
        </Button>
        <View style={styles.headerSpacer} />
      </View>
    </View>
  )
}

function PlaybackMeter({
  clipKey,
  start,
  end,
  position,
  ink,
  verse,
  rate,
  sleepMinutes,
  onSeek,
  onScrubbingChange,
  onRate,
  onSleep,
  t,
}: {
  clipKey: string
  start: number
  end: number
  position: number
  ink: string
  verse: TimedVerse | null
  rate: number
  sleepMinutes: number | null
  onSeek: (seconds: number) => void
  onScrubbingChange?: (scrubbing: boolean) => void
  onRate: (rate: number) => void
  onSleep: (minutes: number | null) => void
  t: DrawerChromeProps['t']
}): ReactNode {
  const tokens = useTokens()
  const verseLabel = formatVerseLabel(verse, t)
  return (
    <View style={styles.meterBlock}>
      {verseLabel !== null ? (
        <View style={[styles.versePill, { backgroundColor: tokens.muted }]}>
          <Text style={{ ...labelStyle(ink), ...sansFace(tokens.fontFamily.sans, 500) }}>{verseLabel}</Text>
        </View>
      ) : null}
      <Scrubber
        clipKey={clipKey}
        start={start}
        end={end}
        position={position}
        color={ink}
        track={tokens.border}
        onSeek={onSeek}
        onScrubbingChange={onScrubbingChange}
        leading={<SpeedMenu rate={rate} onRate={onRate} compact />}
        trailing={<SleepMenu minutes={sleepMinutes} onSleep={onSleep} />}
      />
    </View>
  )
}

function SpeedMenu({
  rate,
  onRate,
  compact = false,
}: {
  rate: number
  onRate: (rate: number) => void
  compact?: boolean
}): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()
  return (
    <Popover>
      <Popover.Trigger
        testID="readerAudioSpeed"
        accessibilityLabel={t('audio.playbackSpeed', { defaultValue: 'Playback speed' })}
        accessibilityValue={{ text: rateLabel(rate) }}
        hitSlop={compact ? MENU_TRIGGER_SLOP : undefined}
        style={compact ? styles.speedCompact : styles.menuTrigger}
      >
        <Text style={{ ...labelStyle(tokens.foreground), ...sansFace(tokens.fontFamily.sans, 700) }}>
          {rateLabel(rate)}
        </Text>
      </Popover.Trigger>
      <Popover.Content style={styles.compactMenu}>
        {PLAYBACK_RATES.map((option) => (
          <Popover.Close key={option} onPress={() => onRate(option)} style={styles.menuRow}>
            <Popover.Text>{rateLabel(option)}</Popover.Text>
          </Popover.Close>
        ))}
      </Popover.Content>
    </Popover>
  )
}

function SleepMenu({
  minutes,
  onSleep,
}: {
  minutes: number | null
  onSleep: (minutes: number | null) => void
}): ReactNode {
  const tokens = useTokens()
  const { t, i18n } = useSdkTranslation()
  const { height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  // All seven rows when the screen has room; a short landscape screen scrolls them instead.
  const maxHeight = Math.max(MENU_ROW_HEIGHT, height - insets.top - insets.bottom - MENU_CHROME)
  return (
    <Popover>
      <Popover.Trigger
        testID="readerAudioSleepTimer"
        accessibilityLabel={t('audio.sleepTimer')}
        accessibilityValue={{
          text: minutes === null ? t('audio.sleepTimerOff') : sleepTimerLabel(minutes, i18n.language),
        }}
        hitSlop={MENU_TRIGGER_SLOP}
        style={styles.clockHit}
      >
        <ClockIcon color={tokens.foreground} size={24} filled={minutes !== null} />
      </Popover.Trigger>
      <Popover.Content style={styles.compactMenu}>
        <ScrollView style={{ maxHeight }} testID="readerAudioSleepOptions">
          <MenuOption
            label={t('audio.sleepTimerOff')}
            selected={minutes === null}
            onPress={() => onSleep(null)}
          />
          {SLEEP_MINUTES.map((option) => (
            <MenuOption
              key={option}
              label={sleepTimerLabel(option, i18n.language)}
              selected={minutes === option}
              onPress={() => onSleep(option)}
            />
          ))}
        </ScrollView>
      </Popover.Content>
    </Popover>
  )
}

/** A menu row that marks the current choice, visually and for screen readers. */
function MenuOption({
  label,
  selected,
  onPress,
}: {
  label: string
  selected: boolean
  onPress: () => void
}): ReactNode {
  const tokens = useTokens()
  return (
    <Popover.Close
      onPress={onPress}
      accessibilityState={{ selected }}
      style={[styles.menuRow, styles.menuOption]}
    >
      <Popover.Text style={styles.menuOptionText}>{label}</Popover.Text>
      <View style={styles.menuCheck}>
        {selected ? <CheckIcon color={tokens.foreground} size={18} /> : null}
      </View>
    </Popover.Close>
  )
}

function NarratorMenu({
  recordings,
  pending,
  currentId,
  onSelect,
}: {
  recordings: readonly ReaderRecording[]
  pending: boolean
  currentId: string
  onSelect: (id: string) => void
}): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()
  // Hidden until a second narrator can play (matches Swift), but its row is held while alternates
  // load so the bottom-anchored drawer doesn't grow under the listener's finger.
  if (recordings.length < 2) {
    return pending ? (
      <View
        testID="readerAudioNarratorPlaceholder"
        style={[styles.narratorPill, styles.narratorPlaceholder]}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text
          style={{ ...labelStyle(tokens.foreground), ...sansFace(tokens.fontFamily.sans, 500) }}
          numberOfLines={1}
        >
          {t('audio.switchNarrator')}
        </Text>
        <View style={styles.narratorPlaceholderIcon} />
      </View>
    ) : null
  }
  return (
    <Popover>
      <Popover.Trigger
        testID="readerAudioNarrator"
        style={[styles.narratorPill, { borderColor: tokens.border }]}
      >
        <Text style={{ ...labelStyle(tokens.foreground), ...sansFace(tokens.fontFamily.sans, 500) }} numberOfLines={1}>
          {t('audio.switchNarrator')}
        </Text>
        <ChevronLeftIcon
          color={tokens.foreground}
          size={16}
          style={{ transform: [{ rotate: '-90deg' }] }}
        />
      </Popover.Trigger>
      <Popover.Content>
        {/* Capped so a long catalog stays reachable in landscape. */}
        <ScrollView style={styles.menuScroll} testID="readerAudioNarratorOptions">
          {recordings.map((option) => (
            <MenuOption
              key={option.id}
              label={narratorTitle(option, t)}
              selected={option.id === currentId}
              onPress={() => onSelect(option.id)}
            />
          ))}
        </ScrollView>
      </Popover.Content>
    </Popover>
  )
}

function Attribution({
  recording,
  compact = false,
}: {
  recording: ReaderRecording
  compact?: boolean
}): ReactNode {
  const { t } = useSdkTranslation()
  const tokens = useTokens()
  const summary = recording.copyright ?? recording.title
  // A popover, not inline text: the compact card has a fixed height and would clip it (Swift does the same).
  return (
    <Popover style={compact ? styles.attributionCompactAnchor : undefined}>
      <Popover.Trigger
        testID="readerAudioAttribution"
        accessibilityRole="button"
        hitSlop={compact ? undefined : ATTRIBUTION_SLOP}
        style={[styles.attributionRow, compact && styles.attributionCompact]}
      >
        <Text style={[attributionStyle(tokens.mutedForeground), styles.attributionText]} numberOfLines={compact ? 1 : 2}>
          {summary}
        </Text>
        <ChevronRightIcon color={tokens.mutedForeground} size={14} />
      </Popover.Trigger>
      <Popover.Content side="top" style={styles.attributionPopover}>
        <ScrollView style={styles.attributionScroll} testID="readerAudioAttributionDetails">
          <Popover.Text>{recording.title}</Popover.Text>
          {recording.copyright !== null ? (
            <Popover.Text style={styles.attributionCopyright}>{recording.copyright}</Popover.Text>
          ) : null}
        </ScrollView>
        <Popover.Close testID="readerAudioAttributionClose" style={styles.menuRow}>
          <Popover.Text>{t('close')}</Popover.Text>
        </Popover.Close>
      </Popover.Content>
    </Popover>
  )
}

/** A menu row, and what a compact popover adds around its rows: edge margins, padding, border. */
const MENU_ROW_HEIGHT = 44
const MENU_CHROME = 2 * 8 + 2 * 6 + 2
const SCRUB_STEP_SECONDS = 15
/** Grow the scrubber's 36pt strip to the platform minimum; the slop only reaches the rows' spacing. */
const SCRUB_SLOP = touchSlop(minTouchTarget(), 36)
/** The web drawer's thumb: 16pt, its center inset half a thumb from each end of the track. */
const SCRUB_THUMB = 16
const SCRUB_ACTIONS = [{ name: 'increment' }, { name: 'decrement' }] as const

function Scrubber({
  clipKey,
  start,
  end,
  position,
  color,
  track,
  onSeek,
  onScrubbingChange,
  leading,
  trailing,
}: {
  clipKey: string
  start: number
  end: number
  position: number
  color: string
  track: string
  onSeek: (seconds: number) => void
  onScrubbingChange?: (scrubbing: boolean) => void
  leading?: ReactNode
  trailing?: ReactNode
}): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()
  const trackWidth = useRef(1)
  // Swift's scrubPosition: the thumb and clocks follow the finger, and the seek waits for release.
  const [scrubbed, setScrubbed] = useState<number | null>(null)
  const scrubbedRef = useRef<number | null>(null)
  const onScrubbingChangeRef = useRef(onScrubbingChange)
  onScrubbingChangeRef.current = onScrubbingChange
  // A drag's seconds belong to the clip it started on; a narrator or chapter change drops them.
  useLayoutEffect(() => {
    scrubbedRef.current = null
    setScrubbed(null)
  }, [clipKey])
  // Chapter loading can remove the scrubber before the finger lifts. Clear the flag without seeking.
  useEffect(() => {
    return () => {
      onScrubbingChangeRef.current?.(false)
    }
  }, [])
  const duration = Math.max(end - start, 0)
  const elapsed = Math.min(Math.max((scrubbed ?? position) - start, 0), duration)
  const fraction = duration === 0 ? 0 : elapsed / duration
  const elapsedAt = (event: GestureResponderEvent) => {
    const x = event.nativeEvent.locationX - SCRUB_THUMB / 2
    const along = Math.min(Math.max(x / trackWidth.current, 0), 1)
    return (I18nManager.isRTL ? 1 - along : along) * duration
  }
  const follow = (event: GestureResponderEvent) => {
    const next = start + elapsedAt(event)
    scrubbedRef.current = next
    setScrubbed(next)
  }
  const release = () => {
    const target = scrubbedRef.current
    scrubbedRef.current = null
    setScrubbed(null)
    onScrubbingChange?.(false)
    if (target !== null) {
      onSeek(target)
    }
  }
  return (
    <View style={styles.scrubRow}>
      {leading}
      <Text style={{ ...styles.time, ...labelStyle(color), ...sansFace(tokens.fontFamily.sans, 500) }}>
        {timestamp(elapsed)}
      </Text>
      <View style={styles.scrubSpacer} />
      <View
        testID="readerAudioPosition"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('audio.progress')}
        accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(elapsed) }}
        accessibilityActions={SCRUB_ACTIONS}
        onAccessibilityAction={(event) => {
          const step = event.nativeEvent.actionName === 'increment' ? SCRUB_STEP_SECONDS : -SCRUB_STEP_SECONDS
          onSeek(start + Math.min(Math.max(elapsed + step, 0), duration))
        }}
        onLayout={(event: LayoutChangeEvent) => {
          trackWidth.current = Math.max(event.nativeEvent.layout.width - SCRUB_THUMB, 1)
        }}
        onStartShouldSetResponder={() => duration > 0}
        onMoveShouldSetResponder={() => duration > 0}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(event) => {
          onScrubbingChange?.(true)
          follow(event)
        }}
        onResponderMove={follow}
        onResponderRelease={release}
        onResponderTerminate={release}
        hitSlop={SCRUB_SLOP}
        style={styles.scrubHit}
      >
        {/* Children ignore touches so locationX is always measured from the hit area. */}
        <View pointerEvents="none" style={styles.scrubTrack}>
          <View style={[styles.track, { backgroundColor: track }]}>
            <View style={[styles.played, { backgroundColor: color, width: `${fraction * 100}%` }]} />
          </View>
          <View
            testID="readerAudioScrubThumb"
            style={[styles.thumb, { backgroundColor: color, start: `${fraction * 100}%` }]}
          />
        </View>
      </View>
      <View style={styles.scrubSpacer} />
      <Text style={{ ...styles.time, ...labelStyle(color), ...sansFace(tokens.fontFamily.sans, 500) }}>
        {`−${timestamp(duration - elapsed)}`}
      </Text>
      {trailing}
    </View>
  )
}

const CLOCK_FACE = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'
const CLOCK_HANDS = 'M12 7v5l3 2'

/** Swift's clock and clock.fill: outline while idle, a solid face with cut-out hands once a timer is set. */
function ClockIcon({ color, size, filled = false }: { color: string; size: number; filled?: boolean }): ReactNode {
  const stroke = Math.max(1.5, size / 16)
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      testID={filled ? 'readerAudioSleepTimerArmed' : undefined}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {filled ? (
        <>
          <Defs>
            {/* Luminance: white keeps the face, near-black cuts the hands out of it. */}
            <Mask id="readerAudioClockHands">
              <Rect width="24" height="24" fill={palette.white} />
              <Path d={CLOCK_HANDS} stroke={palette.gray50} strokeWidth={stroke} strokeLinecap="round" fill="none" />
            </Mask>
          </Defs>
          <Path d={CLOCK_FACE} fill={color} stroke={color} strokeWidth={stroke} mask="url(#readerAudioClockHands)" />
        </>
      ) : (
        <>
          <Path d={CLOCK_HANDS} stroke={color} strokeWidth={stroke} strokeLinecap="round" fill="none" />
          <Path d={CLOCK_FACE} stroke={color} strokeWidth={stroke} fill="none" />
        </>
      )}
    </Svg>
  )
}

function SkipButton({
  testID,
  label,
  disabled,
  onPress,
  icon,
  direction,
  color,
}: {
  testID: string
  label: string
  disabled: boolean
  onPress: () => void
  icon: 'verse' | 'chapter'
  direction: 'previous' | 'next'
  color: string
}): ReactNode {
  const tokens = useTokens()
  // The ghost Button's accent fill, as on the drawer chevrons, so a tap reads even while a chapter loads.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconHit,
        { borderRadius: tokens.radius.full },
        pressed && { backgroundColor: tokens.accent },
        disabled && styles.disabled,
      ]}
    >
      <TransportSkipIcon color={color} kind={icon} direction={direction} />
    </Pressable>
  )
}

function narratorTitle(
  recording: ReaderRecording,
  t: (key: 'audio.dramatizedNarrator', options: { narrator: string }) => string,
): string {
  if (!recording.dramatized) {
    return recording.title
  }
  return t('audio.dramatizedNarrator', { narrator: recording.title })
}

function rateLabel(rate: number): string {
  return `${rate}×`
}

function timestamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(total / 60)
  const remain = total % 60
  return `${minutes}:${remain.toString().padStart(2, '0')}`
}

function drawerTitleStyle(color: string) {
  return { fontSize: 13, lineHeight: 16, color, textAlign: 'center' as const }
}

function versionStyle(color: string, compact = false) {
  return {
    fontSize: 11,
    lineHeight: 14,
    color,
    textAlign: 'center' as const,
    marginTop: compact ? 7 : 2,
  }
}

function labelStyle(color: string) {
  return { fontSize: 11, lineHeight: 14, color, textAlign: 'center' as const }
}

function attributionStyle(color: string) {
  return { fontSize: 13, lineHeight: 16, color, textAlign: 'center' as const }
}

function formatVerseLabel(verse: TimedVerse | null, t: DrawerChromeProps['t']): string | null {
  if (verse === null || verse.verses.length === 0) {
    return null
  }
  if (verse.verses.length === 1) {
    const number = verse.verses[0]
    if (number === undefined) {
      return null
    }
    return t('audio.verseIndicator', { verse: number, defaultValue: `Verse ${number}` })
  }
  const verses = formatVerseRuns(verse.verses)
  return t('audio.versesIndicator', { verses, defaultValue: `Verses ${verses}` })
}

/**
 * Collapses consecutive verses into `first–last` runs, like Swift's drawer. Runs join with a
 * comma: Swift's localized "and" list needs `Intl.ListFormat`, which Hermes may not ship.
 */
function formatVerseRuns(verses: readonly number[]): string {
  const runs: [number, number][] = []
  for (const number of verses) {
    const run = runs[runs.length - 1]
    if (run !== undefined && number === run[1] + 1) {
      run[1] = number
    } else {
      runs.push([number, number])
    }
  }
  return runs.map(([first, last]) => (first === last ? `${first}` : `${first}–${last}`)).join(', ')
}

function useReduceMotion(): boolean {
  const [enabled, setEnabled] = useState(false)
  useEffect(() => {
    let active = true
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) {
        setEnabled(value)
      }
    })
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setEnabled)
    return () => {
      active = false
      subscription.remove()
    }
  }, [])
  return enabled
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, zIndex: 2, overflow: 'visible' },
  passage: { flex: 1, overflow: 'hidden' },
  drawerDock: { overflow: 'visible', zIndex: 3 },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  back: { position: 'absolute', top: 8, left: 12, zIndex: 1, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  drawerOuter: {
    marginHorizontal: 12,
    borderRadius: READER_LYRICS_DRAWER_RADIUS,
    ...READER_LYRICS_DRAWER_SHADOW,
  },
  drawer: {
    borderRadius: READER_LYRICS_DRAWER_RADIUS,
    overflow: 'hidden',
    paddingHorizontal: 18,
  },
  drawerExpanded: { paddingTop: 12, paddingBottom: 14, gap: 8 },
  drawerCompact: { paddingTop: 0, paddingBottom: 0, paddingHorizontal: 0 },
  compactSheet: { height: 112, width: '100%', paddingBottom: 12 },
  compactControls: {
    position: 'absolute',
    top: 16,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 7,
  },
  // Offsets keep the 36pt Button's chevron where the old 44x24 hit area centered it.
  compactChevronButton: { marginLeft: 4, marginTop: -6 },
  // Centers the 36pt Button where the old 44pt hit area put the chevron.
  headerChevronButton: { margin: 4 },
  compactPlayingHit: { width: 44, height: 24, marginRight: 4, alignItems: 'center', justifyContent: 'center' },
  compactMeta: { paddingTop: 24, alignItems: 'center', paddingHorizontal: 48 },
  compactLoading: { position: 'absolute', top: 64, alignSelf: 'center' },
  headerStack: { minHeight: 44 },
  staleLabel: { opacity: 0 },
  headerTitles: { alignItems: 'center', paddingHorizontal: 48 },
  // Fill the header so a drag on the title stays on the drawer. The titles ignore touches so the caret stays tappable.
  headerControls: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row', alignItems: 'flex-start' },
  headerSpacer: { flex: 1, alignSelf: 'stretch' },
  versionExpanded: { marginTop: 4, marginBottom: 0 },
  iconHit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  attributionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    // Two caption lines (Swift's limit) drawn tight; hitSlop keeps the full touch target.
    minHeight: ATTRIBUTION_HEIGHT,
    paddingHorizontal: 4,
  },
  attributionCompactAnchor: { position: 'absolute', left: 18, right: 18, bottom: 14 },
  attributionCompact: {
    marginTop: 0,
    minHeight: 16,
    paddingHorizontal: 0,
  },
  attributionText: { flexShrink: 1, textAlign: 'center' },
  attributionPopover: { maxWidth: 340 },
  attributionScroll: { maxHeight: 240 },
  menuScroll: { maxHeight: 240 },
  attributionCopyright: { marginTop: 8 },
  chapterLoading: { flex: 1, paddingVertical: 8, alignSelf: 'center' },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20 },
  play: { width: 58, height: 58, borderRadius: 29 },
  meterBlock: { gap: 0 },
  versePill: { alignSelf: 'center', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 },
  menuTrigger: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  speedCompact: { width: 32, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  clockHit: { width: 32, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  menuRow: { minHeight: 44, paddingHorizontal: 8 },
  // Short labels (speed, sleep): fit the content instead of the 288pt default,
  // capped there so a long translation still wraps.
  compactMenu: { width: undefined, minWidth: 160, maxWidth: 288, padding: 6 },
  menuOption: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  menuOptionText: { flexShrink: 1 },
  menuCheck: { width: 18, marginLeft: 'auto' },
  narratorPlaceholder: { opacity: 0, borderColor: 'transparent' },
  narratorPlaceholderIcon: { width: 16, height: 16 },
  narratorPill: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: 4,
    minHeight: 24,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 4,
    borderRadius: 40,
    borderWidth: 1,
  },
  scrubRow: { flexDirection: 'row', alignItems: 'center' },
  scrubSpacer: { width: 8 },
  scrubHit: { flex: 1, height: 36, justifyContent: 'center', paddingHorizontal: SCRUB_THUMB / 2 },
  scrubTrack: { justifyContent: 'center' },
  track: { height: 4, borderRadius: 20, overflow: 'hidden' },
  played: { height: 4, borderRadius: 20 },
  thumb: {
    position: 'absolute',
    width: SCRUB_THUMB,
    height: SCRUB_THUMB,
    borderRadius: SCRUB_THUMB / 2,
    marginStart: -SCRUB_THUMB / 2,
    ...READER_LYRICS_SCRUB_THUMB_SHADOW,
  },
  time: { fontVariant: ['tabular-nums'], minWidth: 32 },
  disabled: { opacity: 0.35 },
})
