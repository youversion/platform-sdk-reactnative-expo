import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioStatus,
} from 'expo-audio'

import { loadNativeClipBounds, type NativeClipBounds } from './bible-audio-clip-bounds'
import type { AudioTransport, AudioTransportListener } from './bible-audio-types'

const END_TIME_TOLERANCE = 0.02
const STATUS_INTERVAL_MS = 100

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

export function createExpoAudioTransport(
  bounds: NativeClipBounds | null = loadNativeClipBounds(),
): AudioTransport {
  let player: AudioPlayer | null = null
  let loadEpoch = 0
  let clipEnd = 0
  let ended = false
  const listeners = new Set<AudioTransportListener>()
  let releaseActive: (() => void) | undefined
  let playEpoch = 0
  let settlePending: ((signal: LoadSignal) => void) | undefined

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
      let clipEndArmed = false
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
        if (seeking || player !== next) {
          return
        }
        if (status.didJustFinish || status.currentTime >= clipEnd - END_TIME_TOLERANCE) {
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
        notifyProgress(status.currentTime)
        notifyPaused()
      })

      const dispose = () => {
        if (disposed) {
          return
        }
        disposed = true
        subscription.remove()
        if (clipEndArmed) {
          clipEndArmed = false
          bounds?.clearClipEnd(next)
        }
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
        if (bounds !== null) {
          clipEndArmed = true
          try {
            // The player stops here even when JavaScript is busy and status updates arrive late.
            bounds.setClipEnd(next, endSeconds)
          } catch {
            if (epoch === loadEpoch) {
              notifyFailed()
            }
            finishPending()
            dispose()
            return
          }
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
      supersedePendingLoad()
      releasePlayer()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
