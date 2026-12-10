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
import type { Tokens } from '../theme'
import {
  BIBLE_CARD_AUDIO_BUTTON_INK,
  BIBLE_CARD_AUDIO_BUTTON_THEMED_FOREGROUND,
  BIBLE_CARD_AUDIO_DEFAULT_DIAMETER,
  BIBLE_CARD_AUDIO_ICON_SIZE,
  BIBLE_CARD_AUDIO_PROGRESS_COLOR,
  BIBLE_CARD_AUDIO_TRACK_COLOR,
} from '../theme/bible-card-audio'
import { resolvePlayableClip, type AudioBiblesClipApi } from './bible-audio-source'
import { getSharedBibleAudioPlayback } from './bible-audio-session'
import type {
  AudioBiblePassage,
  AudioBibleSelection,
  BibleAudioClip,
  BibleCardAudioPlaybackOptions,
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

// TODO(platform-localization): Use t('audio.play') and t('audio.pause') after
// https://github.com/youversion/platform-localization/pull/133 syncs into en.json.
const BIBLE_CARD_AUDIO_PLAY_ACCESSIBILITY_LABEL = 'Play'
const BIBLE_CARD_AUDIO_PAUSE_ACCESSIBILITY_LABEL = 'Pause'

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
  const tokens = useTokens()
  const theme = useTheme()
  const playback = getSharedBibleAudioPlayback()
  const snapshot = useSyncExternalStore(
    playback.subscribe,
    playback.getSnapshot,
    playback.getSnapshot,
  )
  const clip = useResolvedClip(api, passage, selection)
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
          ? BIBLE_CARD_AUDIO_PAUSE_ACCESSIBILITY_LABEL
          : BIBLE_CARD_AUDIO_PLAY_ACCESSIBILITY_LABEL
      }
      accessibilityValue={percent === undefined ? undefined : { text: percent }}
      onPress={() => {
        playback.toggle(
          clip,
          ownerId,
          scopeId,
          options.onPlaybackStarted,
          options.onPlaybackStopped,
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
): BibleAudioClip | null {
  const [clip, setClip] = useState<BibleAudioClip | null>(null)
  const selectionRef = useRef(selection)
  selectionRef.current = selection
  const { reference, versionId, bookId, chapter, verseStart, verseEnd } = passage

  useEffect(() => {
    setClip(null)
    const controller = new AbortController()
    const current: AudioBiblePassage = {
      reference,
      versionId,
      bookId,
      chapter,
      verseStart,
      verseEnd,
    }
    void resolvePlayableClip(api, current, selectionRef.current, controller.signal).then(
      (resolved) => {
        if (!controller.signal.aborted) {
          setClip(resolved)
        }
      },
    )
    return () => {
      controller.abort()
    }
  }, [api, reference, versionId, bookId, chapter, verseStart, verseEnd])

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
