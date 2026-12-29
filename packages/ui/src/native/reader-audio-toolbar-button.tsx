import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native'
import Svg, { Circle } from 'react-native-svg'

import { useTokens } from '../hooks/use-tokens'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import {
  readerPlayCanPress,
  readerPlayShouldFadeOut,
  type ReaderPlayPresentation,
} from './reader-audio-availability'
import { TransportNowPlayingIcon, TransportPlayIcon } from './icons/transport-icons'
import {
  useReaderLyricsLive,
  type ReaderLyricsLiveSource,
} from './use-reader-lyrics'

const BUTTON = 44
const RING = 2.5
const FADE_MS = 180

type ReaderAudioToolbarButtonProps = {
  presentation: ReaderPlayPresentation
  live: ReaderLyricsLiveSource
  drawerOpen: boolean
  sessionOpen: boolean
  capsule: ViewStyle
  onPress: () => void
  /** True while Play still takes a toolbar slot, including its fade in or out. */
  onOccupyingChange?: (occupying: boolean) => void
}

/**
 * Toolbar Play for drawer mode. Keeps a progress ring in both drawer states.
 * During playback the Play icon becomes a looping three-bar glyph.
 */
export function ReaderAudioToolbarButton({
  presentation,
  live,
  drawerOpen,
  sessionOpen,
  capsule,
  onPress,
  onOccupyingChange,
}: ReaderAudioToolbarButtonProps): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()
  const playback = useReaderLyricsLive(live)
  const reduceMotion = useReduceMotion()
  const [shown, setShown] = useState(presentation !== 'hidden')
  const [fading, setFading] = useState(false)
  const [entering, setEntering] = useState(false)
  const previous = useRef(presentation)
  const shownRef = useRef(shown)
  shownRef.current = shown
  const opacity = useRef(new Animated.Value(presentation === 'hidden' ? 0 : 1)).current
  const width = useRef(new Animated.Value(presentation === 'hidden' ? 0 : BUTTON)).current
  const occupying = shown || fading || entering

  useEffect(() => {
    onOccupyingChange?.(occupying)
  }, [occupying, onOccupyingChange])

  useEffect(() => {
    const next = presentation
    const prior = previous.current
    previous.current = next
    if (next !== 'hidden') {
      setShown(true)
      setFading(false)
      if (prior === 'hidden' && !reduceMotion) {
        setEntering(true)
        opacity.setValue(0)
        width.setValue(0)
        Animated.parallel([
          Animated.timing(opacity, {
            toValue: 1,
            duration: FADE_MS,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(width, {
            toValue: BUTTON,
            duration: FADE_MS,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
        ]).start(({ finished }) => {
          if (!finished) {
            return
          }
          setEntering(false)
        })
        return
      }
      setEntering(false)
      opacity.setValue(1)
      width.setValue(BUTTON)
      return
    }
    setEntering(false)
    if (!readerPlayShouldFadeOut(prior, next) || !shownRef.current) {
      setShown(false)
      setFading(false)
      return
    }
    setFading(true)
    if (reduceMotion) {
      opacity.setValue(0)
      width.setValue(0)
      setShown(false)
      setFading(false)
      return
    }
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: FADE_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }),
      Animated.timing(width, {
        toValue: 0,
        duration: FADE_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }),
    ]).start(({ finished }) => {
      if (!finished) {
        return
      }
      setShown(false)
      setFading(false)
    })
  }, [opacity, presentation, reduceMotion, width])

  if (!shown && !fading) {
    return null
  }

  const enabled = readerPlayCanPress(presentation) && !fading
  const playing = playback.isPlaying
  const clip = live.controller.getSnapshot().recording?.clip
  let progress = 0
  if (clip !== undefined) {
    const duration = Math.max(clip.endSeconds - clip.startSeconds, 0)
    if (duration > 0) {
      progress = Math.min(Math.max((playback.position - clip.startSeconds) / duration, 0), 1)
    }
  }

  let label = t('audio.play', { defaultValue: 'Play' })
  if (sessionOpen && !drawerOpen) {
    label = t('audio.expandControls')
  }

  return (
    // Clip only while the width is moving. Clipping at rest squares off the capsule's shadow.
    <Animated.View
      testID="readerAudioPlaySlot"
      style={{ width, opacity, overflow: fading || entering ? 'hidden' : 'visible' }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !enabled }}
        disabled={!enabled}
        testID="readerAudioOpenLyrics"
        onPress={() => {
          if (!enabled) {
            return
          }
          onPress()
        }}
        style={({ pressed }) => [
          styles.audio,
          capsule,
          pressed && enabled && styles.pressed,
          !enabled && styles.disabled,
        ]}
      >
        <ProgressRing progress={progress} color={tokens.foreground} track={tokens.border} />
        {playing ? (
          <View testID="readerAudioNowPlaying">
            <TransportNowPlayingIcon color={tokens.foreground} animated={!reduceMotion} />
          </View>
        ) : (
          <TransportPlayIcon color={tokens.foreground} size={16} />
        )}
      </Pressable>
    </Animated.View>
  )
}

function ProgressRing({
  progress,
  color,
  track,
}: {
  progress: number
  color: string
  track: string
}): ReactNode {
  const center = BUTTON / 2
  const radius = Math.max(center - RING / 2, 0)
  const circumference = 2 * Math.PI * radius
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} collapsable={false}>
      <Svg width={BUTTON} height={BUTTON} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Circle cx={center} cy={center} r={radius} stroke={track} strokeWidth={RING} fill="none" />
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={color}
          strokeWidth={RING}
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - progress)}
          strokeLinecap="butt"
          rotation={-90}
          origin={`${center}, ${center}`}
        />
      </Svg>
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

const styles = StyleSheet.create({
  audio: {
    width: BUTTON,
    height: BUTTON,
    minHeight: BUTTON,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.45,
  },
})
