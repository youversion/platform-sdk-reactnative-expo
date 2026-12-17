import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path, Rect } from 'react-native-svg'

import { Button } from '../components/ui/button'
import { Popover } from '../components/ui/popover'
import { Text } from '../components/ui/text'
import { useTheme } from '../hooks/use-theme'
import { useTokens } from '../hooks/use-tokens'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import type { FontFamily } from '../lib/reader-fonts'
import {
  READER_LYRICS_ATTRIBUTION_MUTED,
  READER_LYRICS_DRAWER_RADIUS,
  READER_LYRICS_DRAWER_SHADOW,
  READER_LYRICS_DRAWER_TAB_GAP,
  READER_LYRICS_PLAYING_BAR,
  READER_LYRICS_SCRUB_TRACK,
  READER_LYRICS_VERSION_MUTED,
} from '../theme/reader-lyrics-drawer'
import { sansFace } from '../theme/fonts'
import type { TimedVerse } from './bible-audio-clip'
import { CheckIcon } from './icons/check-icon'
import { ChevronLeftIcon } from './icons/chevron-left-icon'
import { ChevronRightIcon } from './icons/chevron-right-icon'
import { PauseIcon } from './icons/pause-icon'
import { PlayIcon } from './icons/play-icon'
import type { ReaderRecording } from './reader-audio-load'
import { PLAYBACK_RATES, SLEEP_MINUTES } from './reader-lyrics-controller'
import { ReaderLyricsPassage } from './reader-lyrics-passage'
import type { Block } from './scripture/parse-passage'

export type ReaderLyricsViewProps = {
  title: string
  versionLabel: string
  blocks: readonly Block[]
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
  narratorsLoading?: boolean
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
  onRate: (rate: number) => void
  onSleep: (minutes: number | null) => void
  onSelectNarrator: (id: string) => void
  /**
   * Host UI below the reader (e.g. tab bar). The audio card docks above this inset.
   * Bottom inset before the tab gap — tab bar plus home indicator on iOS (`readerLyricsBottomChromeInset`).
   */
  bottomChromeInset?: number
}

export function ReaderLyricsView(props: ReaderLyricsViewProps): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()
  const insets = useSafeAreaInsets()
  const reduceMotion = useReduceMotion()
  const bottomChromeInset = props.bottomChromeInset ?? 0
  const dockBottom = bottomChromeInset + READER_LYRICS_DRAWER_TAB_GAP

  return (
    <View
      testID="reader-lyrics"
      style={[
        styles.fill,
        {
          backgroundColor: tokens.background,
          paddingTop: insets.top,
        },
      ]}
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
        {props.changingChapter || props.blocks.length === 0 ? (
          <View style={styles.waiting}>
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

function Drawer(props: ReaderLyricsViewProps): ReactNode {
  const tokens = useTokens()
  const theme = useTheme()
  const { t } = useSdkTranslation()
  const recording = props.recording
  const compact = !props.showsDrawer
  const drawerFill = theme === 'light' ? tokens.background : tokens.card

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
      {props.changingChapter ? (
        <ActivityIndicator
          testID="readerAudioChapterLoading"
          color={tokens.mutedForeground}
          style={styles.chapterLoading}
        />
      ) : recording !== null ? (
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
              label={formatVerseLabel(props.previousVerseTarget, t) ?? ''}
              disabled={!props.canPreviousVerse}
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
              onPress={props.onTogglePlay}
              style={[styles.play, { backgroundColor: tokens.foreground }]}
            >
              <Button.Icon
                as={props.isPlaying ? PauseIcon : PlayIcon}
                color={tokens.background}
                size={22}
              />
            </Button>
            <SkipButton
              testID="readerAudioNextVerse"
              label={formatVerseLabel(props.nextVerseTarget, t) ?? ''}
              disabled={!props.canNextVerse}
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
          <PlaybackMeter
            start={recording.clip.startSeconds}
            end={recording.clip.endSeconds}
            position={props.position}
            ink={tokens.foreground}
            verse={props.verse}
            rate={props.rate}
            sleepMinutes={props.sleepMinutes}
            onSeek={props.onSeek}
            onRate={props.onRate}
            onSleep={props.onSleep}
            t={t}
          />
          <NarratorMenu
            recordings={props.recordings}
            loading={props.narratorsLoading === true}
            currentId={recording.id}
            onSelect={props.onSelectNarrator}
          />
          <Attribution recording={recording} />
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

function CompactDrawer(
  props: ReaderLyricsViewProps & DrawerChromeProps & { recording: ReaderRecording | null },
): ReactNode {
  const { tokens, t, title, versionLabel, isPlaying, onToggleDrawer, onTogglePlay } = props
  const playLabel = isPlaying
    ? t('audio.pause', { defaultValue: 'Pause' })
    : t('audio.play', { defaultValue: 'Play' })
  return (
    <View style={styles.compactSheet}>
      <View style={styles.compactControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('audio.expandControls')}
          testID="readerAudioExpand"
          onPress={onToggleDrawer}
          style={styles.compactChevronHit}
        >
          <ChevronLeftIcon
            color={tokens.mutedForeground}
            size={24}
            style={{ transform: [{ rotate: '90deg' }] }}
          />
        </Pressable>
        <View style={styles.headerSpacer} />
        {props.recording !== null ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playLabel}
            testID="readerAudioCollapsedPlayPause"
            onPress={onTogglePlay}
            style={styles.compactPlayingHit}
          >
            {isPlaying ? <PlayingBars active /> : <PlayIcon color={tokens.foreground} size={20} />}
          </Pressable>
        ) : null}
      </View>
      <View style={styles.compactMeta} pointerEvents="none">
        <Text
          style={{
            ...drawerTitleStyle(tokens.foreground),
            ...sansFace(tokens.fontFamily.sans, 700),
          }}
          numberOfLines={1}
        >
          {title}
        </Text>
        {versionLabel.length > 0 && <Text style={versionStyle(true)}>{versionLabel}</Text>}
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
  versionLabel,
  onToggleDrawer,
}: ReaderLyricsViewProps & DrawerChromeProps): ReactNode {
  return (
    <View style={styles.headerStack}>
      <View style={styles.headerTitles} pointerEvents="none">
        <Text
          style={{
            ...drawerTitleStyle(tokens.foreground),
            ...sansFace(tokens.fontFamily.sans, 700),
            marginTop: 16,
          }}
          numberOfLines={2}
        >
          {title}
        </Text>
        {versionLabel.length > 0 && (
          <Text style={[versionStyle(), styles.versionExpanded]}>{versionLabel}</Text>
        )}
      </View>
      <View style={styles.headerControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('audio.collapseControls')}
          testID="readerAudioCollapse"
          onPress={onToggleDrawer}
          style={styles.iconHit}
        >
          <ChevronLeftIcon
            color={tokens.mutedForeground}
            size={24}
            style={{ transform: [{ rotate: '-90deg' }] }}
          />
        </Pressable>
        <View style={styles.headerSpacer} />
      </View>
    </View>
  )
}

function PlayingBars({ active }: { active: boolean }): ReactNode {
  const reduceMotion = useReduceMotion()
  const bars = useRef([
    new Animated.Value(0.75),
    new Animated.Value(1),
    new Animated.Value(0.56),
  ]).current
  useEffect(() => {
    if (!active || reduceMotion) {
      bars[0]?.setValue(0.75)
      bars[1]?.setValue(1)
      bars[2]?.setValue(0.56)
      return
    }
    const animations = bars.map((value, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(value, {
            toValue: 0.45 + (index % 3) * 0.12,
            duration: 280 + index * 60,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(value, {
            toValue: 1,
            duration: 280 + index * 60,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ),
    )
    for (const animation of animations) {
      animation.start()
    }
    return () => {
      for (const animation of animations) {
        animation.stop()
      }
    }
  }, [active, bars, reduceMotion])
  const heights = [12, 16, 9]
  return (
    <View style={styles.playingBars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {heights.map((height, index) => {
        const scale = bars[index]
        if (scale === undefined) {
          return null
        }
        return (
          <Animated.View
            key={index}
            style={[
              styles.playingBar,
              {
                height,
                backgroundColor: active ? READER_LYRICS_PLAYING_BAR : READER_LYRICS_SCRUB_TRACK,
                transform: [{ scaleY: scale }],
              },
            ]}
          />
        )
      })}
    </View>
  )
}

function PlaybackMeter({
  start,
  end,
  position,
  ink,
  verse,
  rate,
  sleepMinutes,
  onSeek,
  onRate,
  onSleep,
  t,
}: {
  start: number
  end: number
  position: number
  ink: string
  verse: TimedVerse | null
  rate: number
  sleepMinutes: number | null
  onSeek: (seconds: number) => void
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
        start={start}
        end={end}
        position={position}
        color={ink}
        track={READER_LYRICS_SCRUB_TRACK}
        onSeek={onSeek}
        leading={<SpeedMenu rate={rate} onRate={onRate} compact />}
        trailing={<SleepMenu minutes={sleepMinutes} onSleep={onSleep} iconWhenIdle />}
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
  return (
    <Popover>
      <Popover.Trigger
        testID="readerAudioSpeed"
        style={compact ? styles.speedCompact : styles.menuTrigger}
      >
        <Text style={{ ...labelStyle(tokens.foreground), ...sansFace(tokens.fontFamily.sans, 700) }}>
          {rateLabel(rate)}
        </Text>
      </Popover.Trigger>
      <Popover.Content>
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
  iconWhenIdle = false,
}: {
  minutes: number | null
  onSleep: (minutes: number | null) => void
  iconWhenIdle?: boolean
}): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()
  const showIcon = iconWhenIdle && minutes === null
  return (
    <Popover>
      <Popover.Trigger
        testID="readerAudioSleepTimer"
        accessibilityLabel={t('audio.sleepTimer')}
        style={showIcon ? styles.clockHit : styles.menuTrigger}
      >
        {showIcon ? (
          <ClockIcon color={tokens.foreground} size={24} />
        ) : (
          <Text style={labelStyle(minutes === null ? tokens.mutedForeground : tokens.foreground)}>
            {minutes === null ? t('audio.sleepTimer') : sleepLabel(minutes, t)}
          </Text>
        )}
      </Popover.Trigger>
      <Popover.Content>
        <MenuOption
          label={t('audio.sleepTimerOff')}
          selected={minutes === null}
          onPress={() => onSleep(null)}
        />
        {SLEEP_MINUTES.map((option) => (
          <MenuOption
            key={option}
            label={sleepLabel(option, t)}
            selected={minutes === option}
            onPress={() => onSleep(option)}
          />
        ))}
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
  loading,
  currentId,
  onSelect,
}: {
  recordings: readonly ReaderRecording[]
  loading: boolean
  currentId: string
  onSelect: (id: string) => void
}): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()
  // Hold the pill (disabled) while alternates load so the drawer keeps its height.
  if (recordings.length < 2 && !loading) {
    return null
  }
  return (
    <Popover>
      <Popover.Trigger
        testID="readerAudioNarrator"
        disabled={recordings.length < 2}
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
        {recordings.map((option) => (
          <MenuOption
            key={option.id}
            label={narratorTitle(option, t)}
            selected={option.id === currentId}
            onPress={() => onSelect(option.id)}
          />
        ))}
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
  const summary = recording.copyright ?? recording.title
  // A popover, not inline text: the compact card has a fixed height and would clip it (Swift does the same).
  return (
    <Popover style={compact ? styles.attributionCompactAnchor : undefined}>
      <Popover.Trigger
        testID="readerAudioAttribution"
        accessibilityRole="button"
        style={[styles.attributionRow, compact && styles.attributionCompact]}
      >
        <Text style={[attributionStyle(), styles.attributionText]} numberOfLines={1}>
          {summary}
        </Text>
        <ChevronRightIcon color={READER_LYRICS_ATTRIBUTION_MUTED} size={14} />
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

function Scrubber({
  start,
  end,
  position,
  color,
  track,
  onSeek,
  leading,
  trailing,
}: {
  start: number
  end: number
  position: number
  color: string
  track: string
  onSeek: (seconds: number) => void
  leading?: ReactNode
  trailing?: ReactNode
}): ReactNode {
  const tokens = useTokens()
  const width = useRef(1)
  const duration = Math.max(end - start, 0)
  const elapsed = Math.min(Math.max(position - start, 0), duration)
  const fraction = duration === 0 ? 0 : elapsed / duration
  const seekAt = (event: GestureResponderEvent) => {
    const next = start + (event.nativeEvent.locationX / width.current) * duration
    onSeek(next)
  }
  return (
    <View style={styles.scrubRow}>
      {leading}
      <Text style={{ ...styles.time, ...labelStyle(color), ...sansFace(tokens.fontFamily.sans, 500) }}>
        {timestamp(elapsed)}
      </Text>
      <View style={styles.scrubSpacer} />
      <Pressable
        testID="readerAudioPosition"
        accessibilityRole="adjustable"
        onLayout={(event: LayoutChangeEvent) => {
          width.current = Math.max(event.nativeEvent.layout.width, 1)
        }}
        onPress={seekAt}
        style={styles.scrubHit}
      >
        <View style={[styles.track, { backgroundColor: track }]}>
          <View style={[styles.played, { backgroundColor: color, width: `${fraction * 100}%` }]} />
        </View>
      </Pressable>
      <View style={styles.scrubSpacer} />
      <Text style={{ ...styles.time, ...labelStyle(color), ...sansFace(tokens.fontFamily.sans, 500) }}>
        {`−${timestamp(duration - elapsed)}`}
      </Text>
      {trailing}
    </View>
  )
}

function ClockIcon({ color, size }: { color: string; size: number }): ReactNode {
  const stroke = Math.max(1.5, size / 16)
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path
        d="M12 7v5l3 2"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        fill="none"
      />
      <Path
        d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"
        stroke={color}
        strokeWidth={stroke}
        fill="none"
      />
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      testID={testID}
      onPress={onPress}
      style={[styles.iconHit, disabled && styles.disabled]}
    >
      <SkipIcon color={color} kind={icon} direction={direction} />
    </Pressable>
  )
}

function SkipIcon({
  color,
  kind,
  direction,
}: {
  color: string
  kind: 'verse' | 'chapter'
  direction: 'previous' | 'next'
}): ReactNode {
  const flip = direction === 'next' ? '0deg' : '180deg'
  return (
    <Svg width={28} height={22} viewBox="0 0 28 22" style={{ transform: [{ rotate: flip }] }}>
      <Path d="M4 4l8 7-8 7V4z" fill={color} />
      {kind === 'chapter' ? <Rect x="14" y="4" width="2" height="14" fill={color} /> : null}
      {kind === 'verse' ? <Path d="M14 4l8 7-8 7V4z" fill={color} /> : null}
    </Svg>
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

function sleepLabel(
  minutes: number,
  t: (key: string, options?: { defaultValue?: string; count?: number }) => string,
): string {
  if (minutes >= 60) {
    return t('audio.sleepTimerHours', {
      count: minutes / 60,
      defaultValue: '{{count}} hr',
    })
  }
  return t('audio.sleepTimerMinutes', { count: minutes, defaultValue: '{{count}} min' })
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

function versionStyle(compact = false) {
  return {
    fontSize: 11,
    lineHeight: 14,
    color: READER_LYRICS_VERSION_MUTED,
    textAlign: 'center' as const,
    marginTop: compact ? 7 : 2,
  }
}

function labelStyle(color: string) {
  return { fontSize: 11, lineHeight: 14, color, textAlign: 'center' as const }
}

function attributionStyle() {
  return { fontSize: 13, lineHeight: 16, color: READER_LYRICS_ATTRIBUTION_MUTED, textAlign: 'center' as const }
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
  return t('audio.versesIndicator', {
    verses: verse.verses.join('–'),
    defaultValue: `Verses ${verse.verses.join('–')}`,
  })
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
  compactChevronHit: { width: 44, height: 24, alignItems: 'center', justifyContent: 'center' },
  compactPlayingHit: { width: 44, height: 24, marginRight: 4, alignItems: 'center', justifyContent: 'center' },
  compactMeta: { paddingTop: 24, alignItems: 'center', paddingHorizontal: 48 },
  compactLoading: { position: 'absolute', top: 64, alignSelf: 'center' },
  playingBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 16 },
  playingBar: { width: 4, borderRadius: 17 },
  headerStack: { minHeight: 44 },
  headerTitles: { alignItems: 'center', paddingHorizontal: 48 },
  headerControls: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'flex-start' },
  headerSpacer: { flex: 1 },
  versionExpanded: { marginTop: 4, marginBottom: 12 },
  iconHit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  attributionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 4,
    marginTop: 4,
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
  attributionCopyright: { marginTop: 8 },
  chapterLoading: { flex: 1, paddingVertical: 8, alignSelf: 'center' },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20 },
  play: { width: 58, height: 58, borderRadius: 29 },
  meterBlock: { gap: 6 },
  versePill: { alignSelf: 'center', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 },
  menuTrigger: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  speedCompact: { width: 32, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  clockHit: { width: 32, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  menuRow: { minHeight: 44, paddingHorizontal: 8 },
  menuOption: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  menuOptionText: { flexShrink: 1 },
  menuCheck: { width: 18, marginLeft: 'auto' },
  narratorPill: {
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
  scrubHit: { flex: 1, height: 28, justifyContent: 'center' },
  track: { height: 4, borderRadius: 20, overflow: 'hidden' },
  played: { height: 4, borderRadius: 20 },
  time: { fontVariant: ['tabular-nums'], minWidth: 32 },
  disabled: { opacity: 0.35 },
})
