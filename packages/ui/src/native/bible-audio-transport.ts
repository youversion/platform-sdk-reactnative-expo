import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from 'expo-audio'

import type { AudioTransport, AudioTransportListener } from './bible-audio-types'

const END_TIME_TOLERANCE = 0.02
const STATUS_INTERVAL_MS = 100

export function createExpoAudioTransport(): AudioTransport {
  let player: AudioPlayer | null = null
  let loadEpoch = 0
  let clipEnd = 0
  let ended = false
  const listeners = new Set<AudioTransportListener>()
  let removeStatus: (() => void) | undefined
  let playEpoch = 0

  const notifyProgress = (positionSeconds: number) => {
    for (const listener of listeners) {
      listener.onProgress(positionSeconds)
    }
  }

  const notifyEnded = () => {
    if (ended) {
      return
    }
    ended = true
    for (const listener of listeners) {
      listener.onEnded()
    }
  }

  const notifyFailed = () => {
    if (ended) {
      return
    }
    ended = true
    for (const listener of listeners) {
      listener.onFailed()
    }
  }

  const releasePlayer = () => {
    removeStatus?.()
    removeStatus = undefined
    player?.pause()
    player?.remove()
    player = null
  }

  return {
    async load(url, startSeconds, endSeconds) {
      const epoch = ++loadEpoch
      releasePlayer()
      ended = false
      clipEnd = endSeconds
      const next = createAudioPlayer(
        { uri: url },
        { updateInterval: STATUS_INTERVAL_MS, keepAudioSessionActive: true },
      )
      const subscription = next.addListener('playbackStatusUpdate', (status: AudioStatus) => {
        if (epoch !== loadEpoch) {
          return
        }
        if (status.didJustFinish || status.currentTime >= clipEnd - END_TIME_TOLERANCE) {
          notifyEnded()
          return
        }
        notifyProgress(status.currentTime)
      })
      removeStatus = () => {
        subscription.remove()
      }
      try {
        await next.seekTo(startSeconds, 0, 0)
      } catch {
        if (epoch === loadEpoch) {
          notifyFailed()
        }
        next.remove()
        return
      }
      if (epoch !== loadEpoch) {
        next.remove()
        return
      }
      player = next
    },
    async play() {
      const epoch = ++playEpoch
      await setAudioModeAsync({
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
      })
      if (epoch !== playEpoch) {
        return
      }
      player?.play()
    },
    async pause() {
      playEpoch += 1
      player?.pause()
    },
    async unload() {
      loadEpoch += 1
      playEpoch += 1
      releasePlayer()
    },
    async seek(seconds) {
      await player?.seekTo(seconds)
      notifyProgress(seconds)
    },
    setRate(rate) {
      if (player === null) {
        return
      }
      // playbackRate is read-only on iOS. setPlaybackRate stores the rate used by play().
      player.shouldCorrectPitch = true
      player.setPlaybackRate(rate, 'medium')
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
