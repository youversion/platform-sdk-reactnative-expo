import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioStatus,
} from 'expo-audio'

import type { AudioTransport, AudioTransportListener } from './bible-audio-types'

/** Stop this far before the cue end. JavaScript cannot cut exactly on the boundary. */
const END_TIME_TOLERANCE = 0.09
const STATUS_INTERVAL_MS = 50

/** How long to wait for the file before giving up. A failed load beats playing the wrong verses. */
export const AUDIO_LOAD_TIMEOUT_MS = 10_000

type LoadSignal = 'loaded' | 'failed' | 'superseded'

type LoadGate = {
  promise: Promise<LoadSignal>
  settle: (signal: LoadSignal) => void
  current: () => LoadSignal | undefined
}

function createLoadGate(): LoadGate {
  let signal: LoadSignal | undefined
  let settleSignal: (next: LoadSignal) => void = () => {}
  const promise = new Promise<LoadSignal>((resolve) => {
    settleSignal = (next) => {
      if (signal !== undefined) {
        return
      }
      signal = next
      resolve(next)
    }
  })
  return {
    promise,
    settle: settleSignal,
    current: () => signal,
  }
}

export function createExpoAudioTransport(): AudioTransport {
  let player: AudioPlayer | null = null
  let loadEpoch = 0
  let clipEnd = 0
  let ended = false
  const listeners = new Set<AudioTransportListener>()
  let releaseActive: (() => void) | undefined
  let playEpoch = 0
  // Reaching the clip's end completes it only while playing or asked to; a paused seek to the end does not.
  let playRequested = false
  let settlePending: ((signal: LoadSignal) => void) | undefined
  // Status during a seek still carries the old time; forwarding it bounces the verse back before the seek lands.
  let seekingPlayer: AudioPlayer | null = null
  let seekToken = 0

  const notifyProgress = (positionSeconds: number) => {
    for (const listener of listeners) {
      listener.onProgress(positionSeconds)
    }
  }

  const notifyPaused = () => {
    for (const listener of listeners) {
      listener.onPaused()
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
    releaseActive?.()
    releaseActive = undefined
    player = null
  }

  const supersedePendingLoad = () => {
    const settle = settlePending
    settlePending = undefined
    settle?.('superseded')
  }

  return {
    async load(url, startSeconds, endSeconds) {
      const epoch = ++loadEpoch
      supersedePendingLoad()
      releasePlayer()
      ended = false
      clipEnd = endSeconds

      const gate = createLoadGate()
      settlePending = gate.settle
      let seeking = false
      let disposed = false
      let heardPlayback = false
      let pauseNotified = false

      const next = createAudioPlayer(
        { uri: url },
        { updateInterval: STATUS_INTERVAL_MS, keepAudioSessionActive: true },
      )
      const subscription = next.addListener('playbackStatusUpdate', (status: AudioStatus) => {
        if (epoch !== loadEpoch || disposed) {
          return
        }
        // A 404 or player error is a failure, including one that arrives with didJustFinish.
        if (status.error !== null) {
          gate.settle('failed')
          notifyFailed()
          return
        }
        if (!status.isLoaded) {
          return
        }
        gate.settle('loaded')
        // Position before the file is seeked is not this clip. Ignore it.
        if (seeking || player !== next || seekingPlayer === next) {
          return
        }
        if (
          status.didJustFinish ||
          ((playRequested || status.playing) && status.currentTime >= clipEnd - END_TIME_TOLERANCE)
        ) {
          notifyEnded()
          return
        }
        if (status.playing) {
          heardPlayback = true
          pauseNotified = false
          notifyProgress(status.currentTime)
          return
        }
        // A pause before play, during a seek, or while buffering is not a user-visible pause.
        if (!heardPlayback || status.isBuffering || pauseNotified) {
          return
        }
        pauseNotified = true
        playRequested = false
        notifyProgress(status.currentTime)
        notifyPaused()
      })

      const dispose = () => {
        if (disposed) {
          return
        }
        disposed = true
        subscription.remove()
        next.pause()
        next.remove()
        if (player === next) {
          player = null
        }
        if (releaseActive === dispose) {
          releaseActive = undefined
        }
      }

      const timeout = setTimeout(() => {
        if (epoch === loadEpoch) {
          gate.settle('failed')
        }
      }, AUDIO_LOAD_TIMEOUT_MS)

      const finishPending = () => {
        if (settlePending === gate.settle) {
          settlePending = undefined
        }
      }

      try {
        const already = gate.current()
        let signal: LoadSignal
        if (already !== undefined) {
          signal = already
        } else if (next.isLoaded) {
          gate.settle('loaded')
          signal = 'loaded'
        } else {
          signal = await gate.promise
        }

        if (epoch !== loadEpoch || signal === 'superseded') {
          finishPending()
          dispose()
          return
        }
        if (signal === 'failed') {
          finishPending()
          notifyFailed()
          dispose()
          return
        }

        seeking = true
        try {
          await next.seekTo(startSeconds, 0, 0)
        } catch {
          if (epoch === loadEpoch) {
            notifyFailed()
          }
          finishPending()
          dispose()
          return
        } finally {
          seeking = false
        }

        if (epoch !== loadEpoch) {
          finishPending()
          dispose()
          return
        }
        finishPending()
        player = next
        releaseActive = dispose
      } finally {
        clearTimeout(timeout)
      }
    },
    async play() {
      const epoch = ++playEpoch
      playRequested = true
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
      playRequested = false
      player?.pause()
    },
    async unload() {
      loadEpoch += 1
      playEpoch += 1
      playRequested = false
      supersedePendingLoad()
      releasePlayer()
    },
    // No progress report here: the caller already knows the target, and a report on a paused player reads as a resume.
    async seek(seconds) {
      const target = player
      const token = ++seekToken
      seekingPlayer = target
      try {
        // Exact seek: iOS defaults to infinite tolerance, which can land before the target verse.
        await target?.seekTo(seconds, 0, 0)
      } finally {
        if (token === seekToken) {
          seekingPlayer = null
        }
      }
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
