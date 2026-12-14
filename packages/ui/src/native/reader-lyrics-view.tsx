import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AccessibilityInfo,
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path, Rect } from 'react-native-svg'

import { Popover } from '../components/ui/popover'
import { Text } from '../components/ui/text'
import { useTokens } from '../hooks/use-tokens'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import { sansFace } from '../theme/fonts'
import type { TimedVerse } from './bible-audio-clip'
import { ChevronLeftIcon } from './icons/chevron-left-icon'
import type { ReaderRecording } from './reader-audio-load'
import { PLAYBACK_RATES, SLEEP_MINUTES } from './reader-lyrics-controller'

const AUTO_SCROLL_PAUSE_MS = 15_000

export type ReaderLyricsViewProps = {
  title: string
  versionLabel: string
  texts: Readonly<Record<number, string>>
  verse: TimedVerse | null
  position: number
  isPlaying: boolean
  showsDrawer: boolean
  changingChapter: boolean
  rate: number
  sleepMinutes: number | null
  recording: ReaderRecording | null
  recordings: readonly ReaderRecording[]
  canPreviousChapter: boolean
  canNextChapter: boolean
  canPreviousVerse: boolean
  canNextVerse: boolean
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
}

export function ReaderLyricsView(props: ReaderLyricsViewProps): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()
  const insets = useSafeAreaInsets()
  const reduceMotion = useReduceMotion()
  const verseText = props.verse === null ? chapterText(props.texts) : textForVerse(props.texts, props.verse)

  return (
    <View
      testID="reader-lyrics"
      style={[styles.fill, { backgroundColor: tokens.background, paddingTop: insets.top }]}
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
        {props.changingChapter || verseText.length === 0 ? (
          <ActivityIndicator color={tokens.mutedForeground} />
        ) : (
          <LyricsText
            text={verseText}
            position={props.position}
            verse={props.verse}
            playing={props.isPlaying}
            reduceMotion={reduceMotion}
          />
        )}
      </View>
      <View style={{ paddingBottom: Math.max(insets.bottom, 10) }}>
        <Drawer {...props} />
      </View>
    </View>
  )
}

function LyricsText({
  text,
  position,
  verse,
  playing,
  reduceMotion,
}: {
  text: string
  position: number
  verse: TimedVerse | null
  playing: boolean
  reduceMotion: boolean
}): ReactNode {
  const tokens = useTokens()
  const scrollRef = useRef<ScrollView>(null)
  const viewport = useRef(0)
  const content = useRef(0)
  const resumeAt = useRef(0)

  useEffect(() => {
    if (!playing || verse === null) {
      return
    }
    if (Date.now() < resumeAt.current) {
      return
    }
    const overflow = content.current - viewport.current
    if (overflow <= 0) {
      return
    }
    const duration = verse.endSeconds - verse.startSeconds
    const fraction = duration <= 0 ? 0 : (position - verse.startSeconds) / duration
    const clamped = Math.min(Math.max(fraction, 0), 1)
    scrollRef.current?.scrollTo({ y: clamped * overflow, animated: !reduceMotion })
  }, [playing, position, reduceMotion, verse])

  return (
    <ScrollView
      ref={scrollRef}
      testID="readerLyricsScroll"
      onLayout={(event) => {
        viewport.current = event.nativeEvent.layout.height
      }}
      onContentSizeChange={(_width, height) => {
        content.current = height
      }}
      onTouchStart={() => {
        resumeAt.current = Date.now() + AUTO_SCROLL_PAUSE_MS
      }}
      contentContainerStyle={styles.passageContent}
    >
      <Text
        testID="readerLyricsVerse"
        style={{
          ...sansFace(tokens.fontFamily.serif, 400),
          fontSize: 26,
          lineHeight: 36,
          color: tokens.foreground,
          textAlign: 'left',
        }}
      >
        {text}
      </Text>
    </ScrollView>
  )
}

function Drawer(props: ReaderLyricsViewProps): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()
  const recording = props.recording
  const compact = !props.showsDrawer

  return (
    <View
      style={[
        styles.drawer,
        {
          backgroundColor: tokens.card,
          borderColor: tokens.border,
        },
      ]}
    >
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            props.showsDrawer ? t('audio.collapseControls') : t('audio.expandControls')
          }
          testID={props.showsDrawer ? 'readerAudioCollapse' : 'readerAudioExpand'}
          onPress={props.onToggleDrawer}
          style={styles.iconHit}
        >
          <ChevronLeftIcon
            color={tokens.mutedForeground}
            size={20}
            style={{ transform: [{ rotate: props.showsDrawer ? '-90deg' : '90deg' }] }}
          />
        </Pressable>
        <View style={styles.titles}>
          <Text
            style={{ ...titleStyle(tokens.foreground), ...sansFace(tokens.fontFamily.sans, 700) }}
            numberOfLines={2}
          >
            {props.title}
          </Text>
          {props.versionLabel.length > 0 && (
            <Text style={captionStyle(tokens.mutedForeground)}>{props.versionLabel}</Text>
          )}
        </View>
        {compact && recording !== null ? (
          <PlayPauseButton
            testID="readerAudioCollapsedPlayPause"
            playing={props.isPlaying}
            label={props.isPlaying ? t('audio.pause', { defaultValue: 'Pause' }) : t('audio.play', { defaultValue: 'Play' })}
            color={tokens.foreground}
            onPress={props.onTogglePlay}
          />
        ) : (
          <View style={styles.iconHit} />
        )}
      </View>
      {props.showsDrawer && recording !== null && !props.changingChapter && (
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
              label={t('audio.verseIndicator', { verse: '', defaultValue: 'Previous verse' })}
              disabled={!props.canPreviousVerse}
              onPress={props.onPreviousVerse}
              icon="verse"
              direction="previous"
              color={tokens.foreground}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                props.isPlaying
                  ? t('audio.pause', { defaultValue: 'Pause' })
                  : t('audio.play', { defaultValue: 'Play' })
              }
              testID="readerAudioPlayPause"
              onPress={props.onTogglePlay}
              style={[styles.play, { backgroundColor: tokens.foreground }]}
            >
              {props.isPlaying ? (
                <PauseIcon color={tokens.background} size={22} />
              ) : (
                <PlayIcon color={tokens.background} size={22} />
              )}
            </Pressable>
            <SkipButton
              testID="readerAudioNextVerse"
              label={t('audio.verseIndicator', { verse: '', defaultValue: 'Next verse' })}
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
          <Scrubber
            start={recording.clip.startSeconds}
            end={recording.clip.endSeconds}
            position={props.position}
            color={tokens.foreground}
            track={tokens.border}
            onSeek={props.onSeek}
          />
          <View style={styles.row}>
            <SpeedMenu rate={props.rate} onRate={props.onRate} />
            <SleepMenu minutes={props.sleepMinutes} onSleep={props.onSleep} />
          </View>
          <NarratorMenu recordings={props.recordings} onSelect={props.onSelectNarrator} />
          <Attribution recording={recording} />
        </>
      )}
      {props.changingChapter && props.showsDrawer && (
        <ActivityIndicator testID="readerAudioChapterLoading" color={tokens.mutedForeground} />
      )}
    </View>
  )
}

function SpeedMenu({ rate, onRate }: { rate: number; onRate: (rate: number) => void }): ReactNode {
  const tokens = useTokens()
  return (
    <Popover>
      <Popover.Trigger testID="readerAudioSpeed" style={styles.menuTrigger}>
        <Text style={captionStyle(tokens.foreground)}>{rateLabel(rate)}</Text>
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
}: {
  minutes: number | null
  onSleep: (minutes: number | null) => void
}): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()
  return (
    <Popover>
      <Popover.Trigger
        testID="readerAudioSleepTimer"
        accessibilityLabel={t('audio.sleepTimer')}
        style={styles.menuTrigger}
      >
        <Text style={captionStyle(minutes === null ? tokens.mutedForeground : tokens.foreground)}>
          {minutes === null ? t('audio.sleepTimer') : sleepLabel(minutes, t)}
        </Text>
      </Popover.Trigger>
      <Popover.Content>
        <Popover.Close onPress={() => onSleep(null)} style={styles.menuRow}>
          <Popover.Text>{t('audio.sleepTimerOff')}</Popover.Text>
        </Popover.Close>
        {SLEEP_MINUTES.map((option) => (
          <Popover.Close key={option} onPress={() => onSleep(option)} style={styles.menuRow}>
            <Popover.Text>{sleepLabel(option, t)}</Popover.Text>
          </Popover.Close>
        ))}
      </Popover.Content>
    </Popover>
  )
}

function NarratorMenu({
  recordings,
  onSelect,
}: {
  recordings: readonly ReaderRecording[]
  onSelect: (id: string) => void
}): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()
  if (recordings.length < 2) {
    return null
  }
  return (
    <Popover>
      <Popover.Trigger testID="readerAudioNarrator" style={styles.narrator}>
        <Text style={captionStyle(tokens.foreground)} numberOfLines={1}>
          {t('audio.switchNarrator')}
        </Text>
      </Popover.Trigger>
      <Popover.Content>
        {recordings.map((option) => (
          <Popover.Close key={option.id} onPress={() => onSelect(option.id)} style={styles.menuRow}>
            <Popover.Text>{narratorTitle(option, t)}</Popover.Text>
          </Popover.Close>
        ))}
      </Popover.Content>
    </Popover>
  )
}

function Attribution({ recording }: { recording: ReaderRecording }): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()
  const [open, setOpen] = useState(false)
  const summary = recording.copyright ?? recording.title
  return (
    <Pressable
      testID="readerAudioAttribution"
      accessibilityRole="button"
      onPress={() => setOpen((value) => !value)}
    >
      <Text style={captionStyle(tokens.mutedForeground)} numberOfLines={open ? undefined : 1}>
        {open ? `${recording.title}\n${summary}` : summary}
      </Text>
      {open && (
        <Text style={captionStyle(tokens.foreground)} onPress={() => setOpen(false)}>
          {t('close')}
        </Text>
      )}
    </Pressable>
  )
}

function Scrubber({
  start,
  end,
  position,
  color,
  track,
  onSeek,
}: {
  start: number
  end: number
  position: number
  color: string
  track: string
  onSeek: (seconds: number) => void
}): ReactNode {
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
      <Text style={styles.time}>{timestamp(elapsed)}</Text>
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
      <Text style={styles.time}>{`−${timestamp(duration - elapsed)}`}</Text>
    </View>
  )
}

function PlayPauseButton({
  testID,
  playing,
  label,
  color,
  onPress,
}: {
  testID: string
  playing: boolean
  label: string
  color: string
  onPress: () => void
}): ReactNode {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      onPress={onPress}
      style={styles.iconHit}
    >
      {playing ? <PauseIcon color={color} size={18} /> : <PlayIcon color={color} size={18} />}
    </Pressable>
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

function PlayIcon({ color, size }: { color: string; size: number }): ReactNode {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M8 5v14l11-7L8 5z" fill={color} />
    </Svg>
  )
}

function PauseIcon({ color, size }: { color: string; size: number }): ReactNode {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x="6" y="5" width="4" height="14" rx="1" fill={color} />
      <Rect x="14" y="5" width="4" height="14" rx="1" fill={color} />
    </Svg>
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

function textForVerse(texts: Readonly<Record<number, string>>, verse: TimedVerse): string {
  const parts: string[] = []
  for (const number of verse.verses) {
    const text = texts[number]
    if (text !== undefined && text.length > 0) {
      parts.push(text)
    }
  }
  return parts.join(' ')
}

function chapterText(texts: Readonly<Record<number, string>>): string {
  return Object.keys(texts)
    .map((key) => Number(key))
    .sort((left, right) => left - right)
    .map((number) => texts[number])
    .filter((text) => text !== undefined && text.length > 0)
    .join(' ')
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

function titleStyle(color: string) {
  return { fontSize: 15, lineHeight: 20, color, textAlign: 'center' as const }
}

function captionStyle(color: string) {
  return { fontSize: 12, lineHeight: 16, color, textAlign: 'center' as const }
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
  fill: { ...StyleSheet.absoluteFill, zIndex: 2 },
  passage: { flex: 1, justifyContent: 'center' },
  passageContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 48, paddingVertical: 48 },
  back: { position: 'absolute', top: 8, left: 12, zIndex: 1, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  drawer: { marginHorizontal: 16, borderRadius: 20, borderWidth: 1, paddingHorizontal: 18, paddingBottom: 14, gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  titles: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
  iconHit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  play: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  menuTrigger: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  menuRow: { minHeight: 44, paddingHorizontal: 8 },
  narrator: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  scrubRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  scrubHit: { flex: 1, height: 28, justifyContent: 'center' },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  played: { height: 4 },
  time: { fontVariant: ['tabular-nums'], fontSize: 12, minWidth: 36 },
  disabled: { opacity: 0.35 },
})
