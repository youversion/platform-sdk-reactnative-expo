import { act } from '@testing-library/react-native'
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from 'expo-audio'

import { BibleAudioPlayback } from '../../bible-audio-playback'
import { AUDIO_LOAD_TIMEOUT_MS, createExpoAudioTransport } from '../../bible-audio-transport'
import type { AudioTransport } from '../../bible-audio-types'

type FakePlayer = {
  play: jest.Mock
  pause: jest.Mock
}

type HeardPlayback = {
  failed: number
  ended: number
}

type StatusListener = (status: AudioStatus) => void

type CapturedPlayer = {
  seekTo: jest.Mock
  emit: (status: AudioStatus) => void
}

describe('createExpoAudioTransport', () => {
  beforeEach(() => {
    jest.mocked(setAudioModeAsync).mockResolvedValue(undefined)
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('does not call player.play when pause cancels a pending play', async () => {
    let releaseMode: () => void = () => {}
    const modeGate = new Promise<void>((resolve) => {
      releaseMode = resolve
    })
    jest.mocked(setAudioModeAsync).mockReturnValueOnce(modeGate)

    const transport = createExpoAudioTransport()
    await transport.load('https://example.test/chapter.mp3', 0, 10)
    const player = latestPlayer()

    const playPromise = transport.play()
    await Promise.resolve()
    await transport.pause()
    releaseMode()
    await playPromise

    expect(player.play).not.toHaveBeenCalled()
    expect(player.pause).toHaveBeenCalled()
  })

  it('returns to idle when playback reports an error', async () => {
    const captured = capturePlayer({ isLoaded: true })
    const transport = createExpoAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    const heard = hear(transport)
    let errors = 0

    playback.toggle(
      {
        url: 'https://example.test/chapter.mp3',
        startSeconds: 0,
        endSeconds: 10,
      },
      'card-1',
      'scope-a',
      undefined,
      undefined,
      () => {
        errors += 1
      },
    )
    await flush()

    expect(playback.getSnapshot().status).toBe('playing')
    captured.emit(
      status({
        error: 'Not found',
        isLoaded: true,
        currentTime: 4,
        didJustFinish: true,
      }),
    )

    expect(errors).toBe(1)
    expect(heard.failed).toBe(1)
    expect(heard.ended).toBe(0)
    expect(playback.getSnapshot()).toEqual({ status: 'idle' })
  })

  it('shows a player pause on the button so the next tap resumes', async () => {
    const captured = capturePlayer({ isLoaded: true })
    const transport = createExpoAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    let stops = 0
    const clip = {
      url: 'https://example.test/chapter.mp3',
      startSeconds: 0,
      endSeconds: 10,
    }

    playback.toggle(clip, 'card-1', 'scope-a', undefined, () => {
      stops += 1
    })
    await act(async () => {})
    expect(playback.getSnapshot().status).toBe('playing')

    captured.emit(status({ isLoaded: true, playing: false, currentTime: 1 }))
    expect(stops).toBe(0)

    captured.emit(status({ isLoaded: true, playing: true, currentTime: 3.6 }))
    expect(playback.getSnapshot()).toMatchObject({ status: 'playing', progress: 0.36 })

    captured.emit(status({ isLoaded: true, playing: false, isBuffering: true, currentTime: 3.6 }))
    expect(stops).toBe(0)
    expect(playback.getSnapshot().status).toBe('playing')

    captured.emit(status({ isLoaded: true, playing: false, isBuffering: false, currentTime: 3.6 }))
    expect(stops).toBe(1)
    expect(playback.getSnapshot()).toMatchObject({
      status: 'paused',
      progress: 0.36,
      ownerId: 'card-1',
    })

    captured.emit(status({ isLoaded: true, playing: false, isBuffering: false, currentTime: 3.8 }))
    expect(stops).toBe(1)

    playback.toggle(clip, 'card-1', 'scope-a', undefined, () => {
      stops += 1
    })
    await act(async () => {})
    expect(playback.getSnapshot()).toMatchObject({ status: 'playing', progress: 0.36 })
    expect(stops).toBe(1)

    captured.emit(status({ isLoaded: true, playing: false, currentTime: 9.92 }))
    expect(stops).toBe(2)
    expect(playback.getSnapshot()).toEqual({ status: 'idle' })
  })

  it('shows playing again when the player resumes without a tap', async () => {
    const captured = capturePlayer({ isLoaded: true })
    const transport = createExpoAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    let starts = 0
    let stops = 0
    const clip = {
      url: 'https://example.test/chapter.mp3',
      startSeconds: 0,
      endSeconds: 10,
    }

    playback.toggle(
      clip,
      'card-1',
      'scope-a',
      () => {
        starts += 1
      },
      () => {
        stops += 1
      },
    )
    await act(async () => {})
    captured.emit(status({ isLoaded: true, playing: true, currentTime: 2.5 }))
    expect(starts).toBe(1)
    expect(playback.getSnapshot()).toMatchObject({ status: 'playing', progress: 0.25 })

    captured.emit(status({ isLoaded: true, playing: false, currentTime: 2.5 }))
    expect(stops).toBe(1)
    expect(playback.getSnapshot()).toMatchObject({
      status: 'paused',
      progress: 0.25,
      ownerId: 'card-1',
    })

    captured.emit(status({ isLoaded: true, playing: true, currentTime: 7.5 }))
    expect(starts).toBe(2)
    expect(playback.getSnapshot()).toMatchObject({ status: 'playing', progress: 0.75 })

    playback.toggle(
      clip,
      'card-1',
      'scope-a',
      () => {
        starts += 1
      },
      () => {
        stops += 1
      },
    )
    expect(starts).toBe(2)
    expect(stops).toBe(2)
    expect(playback.getSnapshot()).toMatchObject({
      status: 'paused',
      progress: 0.75,
      ownerId: 'card-1',
    })
  })

  it('seeks to a mid-chapter start only after the file is loaded', async () => {
    const captured = capturePlayer({ isLoaded: false })
    const transport = createExpoAudioTransport()
    const pending = transport.load('https://example.test/chapter.mp3', 10, 13)

    await flush()
    expect(captured.seekTo).not.toHaveBeenCalled()

    captured.emit(status({ isLoaded: false, currentTime: 0, didJustFinish: true }))
    await flush()
    expect(captured.seekTo).not.toHaveBeenCalled()

    captured.emit(status({ isLoaded: true, currentTime: 0 }))
    await pending

    expect(captured.seekTo).toHaveBeenCalledTimes(1)
    expect(captured.seekTo).toHaveBeenCalledWith(10, 0, 0)
  })

  it('seeks a loaded file with zero tolerance, as load does', async () => {
    const captured = capturePlayer({ isLoaded: true })
    const transport = createExpoAudioTransport()
    await transport.load('https://example.test/chapter.mp3', 0, 30)

    await transport.seek(42)

    expect(captured.seekTo).toHaveBeenLastCalledWith(42, 0, 0)
  })

  it('ignores the old position the player reports while a seek is in flight', async () => {
    const captured = capturePlayer({ isLoaded: true })
    const transport = createExpoAudioTransport()
    await transport.load('https://example.test/chapter.mp3', 0, 30)
    const progress = hearProgress(transport)
    let finishSeek: () => void = () => {}
    captured.seekTo.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishSeek = resolve
        }),
    )

    const pendingSeek = transport.seek(12)
    captured.emit(status({ isLoaded: true, playing: true, currentTime: 5 }))
    finishSeek()
    await pendingSeek
    captured.emit(status({ isLoaded: true, playing: true, currentTime: 12.05 }))

    expect(progress).toEqual([12.05])
  })

  it('keeps ignoring old positions until the newest of overlapping seeks lands', async () => {
    const captured = capturePlayer({ isLoaded: true })
    const transport = createExpoAudioTransport()
    await transport.load('https://example.test/chapter.mp3', 0, 30)
    const progress = hearProgress(transport)
    const finishers: (() => void)[] = []
    const held = () =>
      new Promise<void>((resolve) => {
        finishers.push(resolve)
      })
    captured.seekTo.mockImplementationOnce(held).mockImplementationOnce(held)

    const first = transport.seek(12)
    const second = transport.seek(18)
    finishers[0]?.()
    await first
    captured.emit(status({ isLoaded: true, playing: true, currentTime: 12.05 }))
    finishers[1]?.()
    await second
    captured.emit(status({ isLoaded: true, playing: true, currentTime: 18.05 }))

    expect(progress).toEqual([18.05])
  })

  it('stays paused when a seek follows a pause from the player', async () => {
    const captured = capturePlayer({ isLoaded: true })
    const transport = createExpoAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    playback.playOwned(
      { url: 'https://example.test/chapter.mp3', startSeconds: 0, endSeconds: 10 },
      'reader',
      'reader',
      null,
      1,
    )
    await flush()
    await flush()
    captured.emit(status({ isLoaded: true, playing: true, currentTime: 3 }))
    captured.emit(status({ isLoaded: true, playing: false, currentTime: 3 }))
    expect(playback.getSnapshot().status).toBe('paused')

    playback.seekOwned('reader', 7)
    await flush()

    expect(playback.getSnapshot()).toMatchObject({ status: 'paused', progress: 0.7 })
  })

  it.each(['player', 'listener'] as const)(
    'does not complete when a paused seek lands on the end of the clip (paused by the %s)',
    async (pausedBy) => {
      const captured = capturePlayer({ isLoaded: true })
      const transport = createExpoAudioTransport()
      const heard = hear(transport)
      const playback = new BibleAudioPlayback(transport)
      playback.playOwned(
        { url: 'https://example.test/chapter.mp3', startSeconds: 0, endSeconds: 10 },
        'reader',
        'reader',
        null,
        1,
      )
      await flush()
      await flush()
      captured.emit(status({ isLoaded: true, playing: true, currentTime: 3 }))
      if (pausedBy === 'player') {
        captured.emit(status({ isLoaded: true, playing: false, currentTime: 3 }))
      } else {
        playback.pauseOwned('reader')
        await flush()
      }

      playback.seekOwned('reader', 10)
      await flush()
      captured.emit(status({ isLoaded: true, playing: false, currentTime: 10 }))

      expect(heard.ended).toBe(0)
      expect(playback.getSnapshot()).toMatchObject({ status: 'paused', progress: 1 })
    },
  )

  it('completes a paused end-of-clip seek once the listener presses Play', async () => {
    const captured = capturePlayer({ isLoaded: true })
    const transport = createExpoAudioTransport()
    const heard = hear(transport)
    await transport.load('https://example.test/chapter.mp3', 0, 10)
    await transport.seek(10)
    captured.emit(status({ isLoaded: true, playing: false, currentTime: 10 }))
    expect(heard.ended).toBe(0)

    await transport.play()
    captured.emit(status({ isLoaded: true, playing: true, currentTime: 10 }))
    expect(heard.ended).toBe(1)
  })

  it('completes on didJustFinish even without a play request', async () => {
    const transport = createExpoAudioTransport()
    const heard = hear(transport)

    const finished = capturePlayer({ isLoaded: true })
    await transport.load('https://example.test/chapter.mp3', 0, 10)
    finished.emit(status({ isLoaded: true, playing: false, didJustFinish: true, currentTime: 10 }))
    expect(heard.ended).toBe(1)
  })

  it('drops a seek that finishes after the next clip loads', async () => {
    const first = capturePlayer({ isLoaded: true })
    const transport = createExpoAudioTransport()
    await transport.load('https://example.test/first.mp3', 0, 30)
    let finishSeek: () => void = () => {}
    first.seekTo.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishSeek = resolve
        }),
    )
    const pendingSeek = transport.seek(42)

    capturePlayer({ isLoaded: true })
    await transport.load('https://example.test/second.mp3', 4, 8)
    const progress: number[] = []
    transport.subscribe({
      onProgress: (seconds) => progress.push(seconds),
      onPaused: () => {},
      onEnded: () => {},
      onFailed: () => {},
    })
    finishSeek()
    await pendingSeek

    expect(progress).not.toContain(42)
  })

  it('fails the load when the player errors before it is ready', async () => {
    const captured = capturePlayer({ isLoaded: false })
    const transport = createExpoAudioTransport()
    const heard = hear(transport)
    const pending = transport.load('https://example.test/chapter.mp3', 10, 13)

    await flush()
    captured.emit(status({ isLoaded: false, currentTime: 0, error: '404' }))
    await pending

    expect(captured.seekTo).not.toHaveBeenCalled()
    expect(heard.failed).toBe(1)
    expect(heard.ended).toBe(0)
  })

  it('fails the load when the file never becomes ready', async () => {
    jest.useFakeTimers()
    const captured = capturePlayer({ isLoaded: false })
    const transport = createExpoAudioTransport()
    const heard = hear(transport)
    const pending = transport.load('https://example.test/chapter.mp3', 10, 13)

    await jest.advanceTimersByTimeAsync(AUDIO_LOAD_TIMEOUT_MS)
    await pending

    expect(captured.seekTo).not.toHaveBeenCalled()
    expect(heard.failed).toBe(1)
    expect(heard.ended).toBe(0)
  })

  it('does not finish a superseded load on the stale player', async () => {
    const first = capturePlayer({ isLoaded: false })
    const transport = createExpoAudioTransport()
    const firstLoad = transport.load('https://example.test/first.mp3', 10, 12)
    await flush()

    const second = capturePlayer({ isLoaded: true })
    await transport.load('https://example.test/second.mp3', 4, 8)
    first.emit(status({ isLoaded: true, currentTime: 0 }))
    await firstLoad

    expect(first.seekTo).not.toHaveBeenCalled()
    expect(second.seekTo).toHaveBeenCalledWith(4, 0, 0)
  })
})

function createdPlayer(): AudioPlayer {
  const player = jest.mocked(createAudioPlayer).mock.results.at(-1)?.value
  if (player === undefined) {
    throw new Error('expected an audio player')
  }
  return player
}

function latestPlayer(): FakePlayer {
  const player = createdPlayer()
  const { play, pause } = player
  if (!jest.isMockFunction(play) || !jest.isMockFunction(pause)) {
    throw new Error('expected mocked play and pause')
  }
  return { play, pause }
}

function capturePlayer(options: { isLoaded: boolean }): CapturedPlayer {
  const implementation = jest.mocked(createAudioPlayer).getMockImplementation()
  if (implementation === undefined) {
    throw new Error('expected the expo-audio mock')
  }
  const seekTo = jest.fn(() => Promise.resolve())
  let listener: StatusListener | undefined
  jest.mocked(createAudioPlayer).mockImplementationOnce((source, playerOptions) => {
    const player = implementation(source, playerOptions)
    player.isLoaded = options.isLoaded
    player.seekTo = seekTo
    const addListener = player.addListener.bind(player)
    player.addListener = (event, nextListener) => {
      if (event === 'playbackStatusUpdate') {
        // SAFETY: playbackStatusUpdate listeners receive AudioStatus, not an audio sample.
        listener = nextListener as StatusListener
      }
      return addListener(event, nextListener)
    }
    return player
  })
  return {
    seekTo,
    emit(next) {
      if (listener === undefined) {
        throw new Error('expected a playback status listener')
      }
      listener(next)
    },
  }
}

function status(overrides: Partial<AudioStatus>): AudioStatus {
  const next: AudioStatus = {
    id: 'player',
    currentTime: 0,
    playbackState: 'ready',
    timeControlStatus: 'paused',
    reasonForWaitingToPlay: '',
    mute: false,
    duration: 30,
    playing: false,
    loop: false,
    didJustFinish: false,
    isBuffering: false,
    isLoaded: false,
    playbackRate: 1,
    shouldCorrectPitch: true,
    isLive: false,
    currentOffsetFromLive: null,
    error: null,
  }
  if (overrides.error !== undefined) {
    next.error = overrides.error
  }
  if (overrides.isLoaded !== undefined) {
    next.isLoaded = overrides.isLoaded
  }
  if (overrides.currentTime !== undefined) {
    next.currentTime = overrides.currentTime
  }
  if (overrides.didJustFinish !== undefined) {
    next.didJustFinish = overrides.didJustFinish
  }
  if (overrides.playing !== undefined) {
    next.playing = overrides.playing
  }
  if (overrides.isBuffering !== undefined) {
    next.isBuffering = overrides.isBuffering
  }
  return next
}

function hear(transport: AudioTransport): HeardPlayback {
  const heard = { failed: 0, ended: 0 }
  transport.subscribe({
    onProgress: () => {},
    onPaused: () => {},
    onEnded: () => {
      heard.ended += 1
    },
    onFailed: () => {
      heard.failed += 1
    },
  })
  return heard
}

function hearProgress(transport: AudioTransport): number[] {
  const progress: number[] = []
  transport.subscribe({
    onProgress: (seconds) => progress.push(seconds),
    onPaused: () => {},
    onEnded: () => {},
    onFailed: () => {},
  })
  return progress
}

async function flush(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
}
