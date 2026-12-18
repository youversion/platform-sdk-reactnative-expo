import { BibleAudioPlayback } from '../../bible-audio-playback'
import type { BibleAudioClip } from '../../bible-audio-types'
import { FakeAudioTransport } from '../../../test-utils/fake-audio-transport'

const clip: BibleAudioClip = {
  url: 'https://example.test/chapter.mp3',
  startSeconds: 0,
  endSeconds: 10,
}

describe('BibleAudioPlayback', () => {
  it('cancels a prior request when another owner takes over', async () => {
    const transport = new FakeAudioTransport()
    let releaseLoad: () => void = () => {}
    transport.loadGate = new Promise((resolve) => {
      releaseLoad = resolve
    })
    const playback = new BibleAudioPlayback(transport)
    const firstCard = 'card-1'
    const secondCard = 'card-2'
    let starts = 0
    let stops = 0
    const onStarted = () => {
      starts += 1
    }
    const onStopped = () => {
      stops += 1
    }

    playback.toggle(clip, firstCard, 'scope-1', onStarted, onStopped)
    expect(playback.getSnapshot().status).toBe('playing')
    expect(transport.loadCalls).toBe(1)

    playback.toggle(clip, secondCard, 'scope-2', onStarted, onStopped)
    playback.stopScope('scope-1')
    playback.stopOwner(firstCard)
    expect(playback.getSnapshot()).toMatchObject({
      status: 'playing',
      ownerId: secondCard,
    })

    releaseLoad()
    await Promise.resolve()
    await Promise.resolve()

    expect(starts).toBe(0)
    expect(stops).toBe(0)

    playback.stopScope('scope-2')
    expect(playback.getSnapshot()).toEqual({ status: 'idle' })
    expect(starts).toBe(0)
    expect(stops).toBe(0)
  })

  it('pauses and resumes without seeking again', async () => {
    const transport = new FakeAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    const ownerId = 'card-1'
    let starts = 0
    let stops = 0

    playback.toggle(
      clip,
      ownerId,
      ownerId,
      () => {
        starts += 1
      },
      () => {
        stops += 1
      },
    )
    await flush()
    expect(starts).toBe(1)
    transport.setPosition(3)
    expect(playback.getSnapshot()).toMatchObject({ status: 'playing', progress: 0.3 })

    playback.toggle(clip, ownerId, ownerId, undefined, () => {
      stops += 1
    })
    expect(stops).toBe(1)
    expect(playback.getSnapshot()).toMatchObject({ status: 'paused', progress: 0.3, ownerId })
    expect(transport.loadCalls).toBe(1)

    playback.toggle(
      clip,
      ownerId,
      ownerId,
      () => {
        starts += 1
      },
      () => {
        stops += 1
      },
    )
    await flush()
    expect(starts).toBe(2)
    expect(transport.loadCalls).toBe(1)
    expect(transport.playCalls).toBe(2)
    expect(playback.getSnapshot()).toMatchObject({ status: 'playing', progress: 0.3 })
  })

  it('resumes when the player starts again without a tap', async () => {
    const transport = new FakeAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    const ownerId = 'card-1'
    let starts = 0
    let stops = 0

    playback.toggle(
      clip,
      ownerId,
      ownerId,
      () => {
        starts += 1
      },
      () => {
        stops += 1
      },
    )
    await flush()
    transport.setPosition(3)
    expect(starts).toBe(1)
    expect(playback.getSnapshot()).toMatchObject({ status: 'playing', progress: 0.3 })

    transport.pauseFromPlayer()
    expect(stops).toBe(1)
    expect(transport.pauseCalls).toBe(0)
    expect(playback.getSnapshot()).toMatchObject({
      status: 'paused',
      progress: 0.3,
      ownerId,
    })

    transport.setPosition(3.5)
    expect(starts).toBe(2)
    expect(transport.playCalls).toBe(1)
    expect(playback.getSnapshot()).toMatchObject({ status: 'playing', progress: 0.35 })

    playback.toggle(
      clip,
      ownerId,
      ownerId,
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
      progress: 0.35,
      ownerId,
    })
  })

  it('pauses once when the player pauses, then the next tap resumes', async () => {
    const transport = new FakeAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    const ownerId = 'card-1'
    let stops = 0

    playback.toggle(clip, ownerId, ownerId, undefined, () => {
      stops += 1
    })
    await flush()
    transport.setPosition(3)
    expect(playback.getSnapshot()).toMatchObject({ status: 'playing', progress: 0.3 })

    transport.pauseFromPlayer()
    transport.pauseFromPlayer()
    expect(stops).toBe(1)
    expect(playback.getSnapshot()).toMatchObject({ status: 'paused', progress: 0.3, ownerId })
    expect(transport.loadCalls).toBe(1)

    playback.toggle(clip, ownerId, ownerId, undefined, () => {
      stops += 1
    })
    await flush()
    expect(stops).toBe(1)
    expect(transport.playCalls).toBe(2)
    expect(transport.loadCalls).toBe(1)
    expect(playback.getSnapshot()).toMatchObject({ status: 'playing', progress: 0.3 })
  })

  it('reloads when the same owner resumes a different clip', async () => {
    const transport = new FakeAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    const ownerId = 'card-1'
    const otherClip: BibleAudioClip = {
      url: 'https://example.test/other.mp3',
      startSeconds: 1,
      endSeconds: 8,
    }

    playback.toggle(clip, ownerId, ownerId, undefined, undefined)
    await flush()
    expect(transport.url).toBe(clip.url)

    playback.toggle(clip, ownerId, ownerId, undefined, undefined)
    expect(playback.getSnapshot().status).toBe('paused')

    playback.toggle(otherClip, ownerId, ownerId, undefined, undefined)
    await flush()

    expect(transport.loadCalls).toBe(2)
    expect(transport.url).toBe(otherClip.url)
    expect(transport.startSeconds).toBe(otherClip.startSeconds)
    expect(transport.endSeconds).toBe(otherClip.endSeconds)
  })

  it('ignores stopScope for an inactive scope', async () => {
    const transport = new FakeAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    playback.toggle(clip, 'card-1', 'scope-a', undefined, undefined)
    await flush()
    playback.stopScope('scope-b')
    expect(playback.getSnapshot()).toMatchObject({
      status: 'playing',
      ownerId: 'card-1',
      scopeId: 'scope-a',
    })
  })

  it('calls onPlaybackError when the transport fails', async () => {
    const transport = new FakeAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    let errors = 0
    playback.toggle(clip, 'card-1', 'scope-a', undefined, undefined, () => {
      errors += 1
    })
    await flush()
    transport.fail()
    expect(errors).toBe(1)
    expect(playback.getSnapshot()).toEqual({ status: 'idle' })
  })

  it('calls onPlaybackError when load throws', async () => {
    const transport = new FakeAudioTransport()
    transport.load = async () => {
      throw new Error('load failed')
    }
    const playback = new BibleAudioPlayback(transport)
    let errors = 0
    playback.toggle(clip, 'card-1', 'scope-a', undefined, undefined, () => {
      errors += 1
    })
    await flush()
    expect(errors).toBe(1)
    expect(playback.getSnapshot()).toEqual({ status: 'idle' })
  })

  it('applies a seek requested while the clip is still loading', async () => {
    const transport = new FakeAudioTransport()
    let releaseLoad: () => void = () => {}
    transport.loadGate = new Promise((resolve) => {
      releaseLoad = resolve
    })
    const playback = new BibleAudioPlayback(transport)
    playback.playOwned(clip, 'reader', 'reader', null, 1)
    playback.seekOwned('reader', 7)
    expect(playback.getOwnerPosition('reader')).toBe(7)

    releaseLoad()
    await flush()
    await flush()

    expect(transport.positionSeconds).toBe(7)
    expect(playback.getOwnerPosition('reader')).toBe(7)
    expect(playback.getSnapshot()).toMatchObject({ status: 'playing', progress: 0.7 })
  })

  it('ends playback when a quick resume fails', async () => {
    const transport = new FakeAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    playback.playOwned(clip, 'reader', 'reader', null, 1)
    await flush()
    await flush()
    playback.pauseOwned('reader')
    transport.play = () => Promise.reject(new Error('audio session refused'))

    playback.playOwned(clip, 'reader', 'reader', null, 1)
    await flush()

    expect(playback.isOwnerPlaying('reader')).toBe(false)
    expect(playback.getSnapshot()).toEqual({ status: 'idle' })
  })

  it('ends playback when a resume fails after a later seek succeeds', async () => {
    const transport = new FakeAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    playback.playOwned(clip, 'reader', 'reader', null, 1)
    await flush()
    await flush()
    playback.pauseOwned('reader')
    let rejectPlay: () => void = () => {}
    transport.play = () =>
      new Promise<void>((_, reject) => {
        rejectPlay = () => reject(new Error('audio session refused'))
      })

    playback.playOwned(clip, 'reader', 'reader', null, 1)
    playback.seekOwned('reader', 7)
    await flush()
    rejectPlay()
    await flush()

    expect(playback.getSnapshot()).toEqual({ status: 'idle' })
  })

  it('ends playback when a seek on a ready clip fails', async () => {
    const transport = new FakeAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    playback.playOwned(clip, 'reader', 'reader', null, 1)
    await flush()
    await flush()
    transport.seek = () => Promise.reject(new Error('seek failed'))

    playback.seekOwned('reader', 7)
    await flush()

    expect(playback.getSnapshot()).toEqual({ status: 'idle' })
  })

  it('ignores a failed seek once a pause supersedes it', async () => {
    const transport = new FakeAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    playback.playOwned(clip, 'reader', 'reader', null, 1)
    await flush()
    await flush()
    let rejectSeek: () => void = () => {}
    transport.seek = () =>
      new Promise<void>((_, reject) => {
        rejectSeek = () => reject(new Error('seek failed'))
      })

    playback.seekOwned('reader', 7)
    playback.pauseOwned('reader')
    rejectSeek()
    await flush()

    expect(playback.getSnapshot()).toMatchObject({ status: 'paused', ownerId: 'reader' })
  })

  it('does not carry a Reader playback rate into the next BibleCard play', async () => {
    const transport = new FakeAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    playback.playOwned(clip, 'reader', 'reader', null, 1)
    playback.setOwnedRate('reader', 2)
    await flush()
    expect(transport.rate).toBe(2)

    playback.stopOwner('reader')
    playback.toggle(clip, 'card', 'card', undefined, undefined)
    await flush()
    await flush()
    expect(transport.rate).toBe(1)
  })

  it('clears the owner on natural end', async () => {
    const transport = new FakeAudioTransport()
    const playback = new BibleAudioPlayback(transport)
    let stops = 0
    playback.toggle(clip, 'card-1', 'scope-a', undefined, () => {
      stops += 1
    })
    await flush()
    transport.end()
    expect(playback.getSnapshot()).toEqual({ status: 'idle' })
    expect(stops).toBe(1)
  })
})

async function flush(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
}
