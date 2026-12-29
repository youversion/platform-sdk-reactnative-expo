import { useEffect, useState, type ReactNode } from 'react'
import { AccessibilityInfo, Pressable, StyleSheet, View, type ViewStyle } from 'react-native'
import Svg, { Circle } from 'react-native-svg'

import { useTokens } from '../hooks/use-tokens'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import { readerPlayCanPress, type ReaderPlayPresentation } from './reader-audio-availability'
import { TransportNowPlayingIcon, TransportPlayIcon } from './icons/transport-icons'
import {
  useReaderLyricsLive,
  type ReaderLyricsLiveSource,
} from './use-reader-lyrics'

const BUTTON = 44
const RING = 2.5

type ReaderAudioToolbarButtonProps = {
  presentation: ReaderPlayPresentation
  live: ReaderLyricsLiveSource
  drawerOpen: boolean
  sessionOpen: boolean
  capsule: ViewStyle
  onPress: () => void
}

/**
 * Toolbar Play for drawer mode. It reopens a collapsed drawer, and plays or pauses while the drawer is open.
 * Keeps a progress ring in both drawer states.
 * During playback the Play icon becomes a looping three-bar glyph.
 */
export function ReaderAudioToolbarButton({
  presentation,
  live,
  drawerOpen,
  sessionOpen,
  capsule,
  onPress,
}: ReaderAudioToolbarButtonProps): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()
  const playback = useReaderLyricsLive(live)
  const reduceMotion = useReduceMotion()
  const enabled = readerPlayCanPress(presentation)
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
  } else if (drawerOpen && playing) {
    label = t('audio.pause', { defaultValue: 'Pause' })
  }

  return (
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
