import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native'
import Svg, { Circle } from 'react-native-svg'

import { useTheme, useTokens } from '../hooks'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import type { Tokens } from '../theme'
import {
  BIBLE_CARD_AUDIO_BUTTON_INK,
  BIBLE_CARD_AUDIO_BUTTON_THEMED_FOREGROUND,
  BIBLE_CARD_AUDIO_DEFAULT_DIAMETER,
  BIBLE_CARD_AUDIO_ICON_SIZE,
  BIBLE_CARD_AUDIO_PROGRESS_COLOR,
  BIBLE_CARD_AUDIO_TRACK_COLOR,
} from '../theme/bible-card-audio'
import { resolvePlayableClip, selectedRecordingKey, type AudioBiblesClipApi } from './bible-audio-source'
import { getSharedBibleAudioPlayback } from './bible-audio-session'
import {
  clipsEqual,
  type AudioBiblePassage,
  type AudioBibleSelection,
  type BibleAudioClip,
  type BibleCardAudioPlaybackOptions,
} from './bible-audio-types'
import { PauseIcon } from './icons/pause-icon'
import { PlayIcon } from './icons/play-icon'

export {
  BIBLE_CARD_AUDIO_DEFAULT_DIAMETER,
  BIBLE_CARD_AUDIO_PICKER_ALIGNED_DIAMETER,
} from '../theme/bible-card-audio'

const RING_WIDTH = 2
const MIN_HIT_SIZE = 44
const ICON_CROSSFADE_MS = 350

const AnimatedCircle = Animated.createAnimatedComponent(Circle)

type BibleCardAudioButtonProps = {
  api: AudioBiblesClipApi
  passage: AudioBiblePassage
  selection: AudioBibleSelection | undefined
  options: BibleCardAudioPlaybackOptions
  ownerId: string
  scopeId: string
  diameter: number
}

export function BibleCardAudioButton({
  api,
  passage,
  selection,
  options,
  ownerId,
  scopeId,
  diameter,
}: BibleCardAudioButtonProps): ReactNode {
  const { t } = useSdkTranslation()
  const tokens = useTokens()
  const theme = useTheme()
  const playback = getSharedBibleAudioPlayback()
  const snapshot = useSyncExternalStore(
    playback.subscribe,
    playback.getSnapshot,
    playback.getSnapshot,
  )
  const clip = useResolvedClip(api, passage, selection, ownerId)
  const reduceMotion = useReduceMotion()

  if (Platform.OS === 'web' || clip === null) {
    return null
  }

  const isPlaying = snapshot.status === 'playing' && snapshot.ownerId === ownerId
  const progress = isPlaying ? snapshot.progress : null
  const background = resolveButtonBackground(tokens, options.buttonBackgroundColor)
  const foreground = resolveButtonForeground(theme, options, tokens)
  const progressColor = options.progressColor ?? BIBLE_CARD_AUDIO_PROGRESS_COLOR
  const progressTrackColor = options.progressTrackColor ?? BIBLE_CARD_AUDIO_TRACK_COLOR[theme]
  const percent = progress === null ? undefined : `${Math.round(progress * 100)}%`
  const iconSize = iconSizeForDiameter(diameter)

  return (
    <Pressable
      testID="bible-card-audio"
      accessibilityRole="button"
      accessibilityLabel={
        isPlaying
          ? t('audio.pause', { defaultValue: 'Pause' })
          : t('audio.play', { defaultValue: 'Play' })
      }
      accessibilityValue={percent === undefined ? undefined : { text: percent }}
      onPress={() => {
        playback.toggle(
          clip,
          ownerId,
          scopeId,
          options.onPlaybackStart,
          options.onPlaybackStop,
          options.onPlaybackError,
        )
      }}
      style={[styles.hit, { width: Math.max(MIN_HIT_SIZE, diameter) }]}
    >
      <View
        testID="bible-card-audio-face"
        style={[
          styles.face,
          {
            width: diameter,
            height: diameter,
            borderRadius: diameter / 2,
            backgroundColor: background,
          },
        ]}
      >
        <PlayPauseGlyph
          isPlaying={isPlaying}
          color={foreground}
          size={iconSize}
          reduceMotion={reduceMotion}
        />
        {progress === null ? null : (
          <ProgressRing
            progress={progress}
            diameter={diameter}
            color={progressColor}
            trackColor={progressTrackColor}
            reduceMotion={reduceMotion}
          />
        )}
      </View>
    </Pressable>
  )
}

function iconSizeForDiameter(diameter: number): number {
  return (BIBLE_CARD_AUDIO_ICON_SIZE * diameter) / BIBLE_CARD_AUDIO_DEFAULT_DIAMETER
}

function resolveButtonBackground(tokens: Tokens, override: string | undefined): string {
  if (override !== undefined) {
    return override
  }
  return tokens.muted
}

function resolveButtonForeground(
  theme: 'light' | 'dark',
  options: BibleCardAudioPlaybackOptions,
  tokens: Tokens,
): string {
  if (options.buttonForegroundColor !== undefined) {
    return options.buttonForegroundColor
  }
  if (options.buttonBackgroundColor !== undefined) {
    return BIBLE_CARD_AUDIO_BUTTON_THEMED_FOREGROUND
  }
  if (theme === 'light') {
    return BIBLE_CARD_AUDIO_BUTTON_INK
  }
  return tokens.foreground
}

function useResolvedClip(
  api: AudioBiblesClipApi,
  passage: AudioBiblePassage,
  selection: AudioBibleSelection | undefined,
  ownerId: string,
): BibleAudioClip | null {
  const [clip, setClip] = useState<BibleAudioClip | null>(null)
  const clipRef = useRef<BibleAudioClip | null>(null)
  clipRef.current = clip
  const selectionRef = useRef(selection)
  selectionRef.current = selection
  const { reference, versionId, bookId, chapter, verseStart, verseEnd } = passage
  const passageKey = `${reference}|${versionId}|${bookId}|${chapter}|${verseStart}|${verseEnd}`
  const [selectionEpoch, setSelectionEpoch] = useState(0)
  const recordingKeyRef = useRef<string | null>(null)
  const hasSelection = selection !== undefined

  useEffect(() => {
    recordingKeyRef.current = null
    setClip(null)
  }, [passageKey])

  useEffect(() => {
    if (Platform.OS === 'web' || !hasSelection) {
      return
    }
    let cancelled = false
    const invokeSelection: AudioBibleSelection = (currentPassage, recordings) => {
      const current = selectionRef.current
      if (current === undefined) {
        return recordings
      }
      return current(currentPassage, recordings)
    }
    void selectedRecordingKey(api, passage, invokeSelection).then((key) => {
      if (cancelled) {
        return
      }
      if (recordingKeyRef.current !== null && recordingKeyRef.current !== key) {
        setSelectionEpoch((epoch) => epoch + 1)
      }
      recordingKeyRef.current = key
    })
    return () => {
      cancelled = true
    }
  })

  useEffect(() => {
    if (Platform.OS === 'web') {
      return
    }
    const controller = new AbortController()
    const current: AudioBiblePassage = {
      reference,
      versionId,
      bookId,
      chapter,
      verseStart,
      verseEnd,
    }
    const previousClip = clipRef.current
    const invokeSelection: AudioBibleSelection | undefined = hasSelection
      ? (currentPassage, recordings) => {
          const active = selectionRef.current
          if (active === undefined) {
            return recordings
          }
          return active(currentPassage, recordings)
        }
      : undefined
    void resolvePlayableClip(api, current, invokeSelection, controller.signal).then((resolved) => {
      if (!controller.signal.aborted) {
        if (
          previousClip !== null &&
          resolved !== null &&
          !clipsEqual(previousClip, resolved)
        ) {
          getSharedBibleAudioPlayback().stopOwner(ownerId)
        }
        setClip(resolved)
      }
    })
    return () => {
      controller.abort()
    }
  }, [api, passageKey, selectionEpoch, ownerId, hasSelection])

  return clip
}

function PlayPauseGlyph({
  isPlaying,
  color,
  size,
  reduceMotion,
}: {
  isPlaying: boolean
  color: string
  size: number
  reduceMotion: boolean
}): ReactNode {
  const playOpacity = useRef(new Animated.Value(isPlaying ? 0 : 1)).current
  const pauseOpacity = useRef(
    playOpacity.interpolate({
      inputRange: [0, 1],
      outputRange: [1, 0],
    }),
  ).current

  useEffect(() => {
    if (reduceMotion || process.env.JEST_WORKER_ID !== undefined) {
      playOpacity.setValue(isPlaying ? 0 : 1)
      return
    }
    const animation = Animated.timing(playOpacity, {
      toValue: isPlaying ? 0 : 1,
      duration: ICON_CROSSFADE_MS,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: true,
    })
    animation.start()
    return () => {
      animation.stop()
    }
  }, [isPlaying, playOpacity, reduceMotion])

  return (
    <View
      testID="bible-card-audio-icon"
      collapsable={false}
      style={[styles.iconStack, { width: size, height: size }]}
    >
      <View pointerEvents="none" style={styles.glyphSlot}>
        <Animated.View style={{ opacity: playOpacity }}>
          <PlayIcon color={color} size={size} />
        </Animated.View>
      </View>
      <View pointerEvents="none" style={styles.glyphSlot}>
        <Animated.View style={{ opacity: pauseOpacity }}>
          <PauseIcon color={color} size={size} />
        </Animated.View>
      </View>
    </View>
  )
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

function ProgressRing({
  progress,
  diameter,
  color,
  trackColor,
  reduceMotion,
}: {
  progress: number
  diameter: number
  color: string
  trackColor: string
  reduceMotion: boolean
}): ReactNode {
  const center = diameter / 2
  const radius = Math.max(center - RING_WIDTH / 2, 0)
  const circumference = 2 * Math.PI * radius
  const animated = useRef(new Animated.Value(progress)).current

  useEffect(() => {
    if (reduceMotion || process.env.JEST_WORKER_ID !== undefined) {
      animated.setValue(progress)
      return
    }
    const animation = Animated.timing(animated, {
      toValue: progress,
      duration: 100,
      easing: Easing.linear,
      useNativeDriver: false,
    })
    animation.start()
    return () => {
      animation.stop()
    }
  }, [animated, progress, reduceMotion])

  const strokeDashoffset = animated.interpolate({
    inputRange: [0, 1],
    outputRange: [circumference, 0],
  })

  return (
    <View testID="bible-card-audio-progress" style={StyleSheet.absoluteFill} collapsable={false}>
      <Svg
        width={diameter}
        height={diameter}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={trackColor}
          strokeWidth={RING_WIDTH}
          fill="none"
        />
        <AnimatedCircle
          cx={center}
          cy={center}
          r={radius}
          stroke={color}
          strokeWidth={RING_WIDTH}
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="butt"
          rotation={-90}
          origin={`${center}, ${center}`}
        />
      </Svg>
    </View>
  )
}

const styles = StyleSheet.create({
  hit: {
    minWidth: MIN_HIT_SIZE,
    minHeight: MIN_HIT_SIZE,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  face: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconStack: {
    position: 'relative',
  },
  glyphSlot: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
