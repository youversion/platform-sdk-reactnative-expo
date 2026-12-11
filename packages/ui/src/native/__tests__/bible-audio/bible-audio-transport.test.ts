import { createAudioPlayer, setAudioModeAsync } from 'expo-audio'

import { createExpoAudioTransport } from '../../bible-audio-transport'

type FakePlayer = {
  play: jest.Mock
  pause: jest.Mock
}

describe('createExpoAudioTransport', () => {
  beforeEach(() => {
    jest.mocked(setAudioModeAsync).mockResolvedValue(undefined)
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
})

function latestPlayer(): FakePlayer {
  const player = jest.mocked(createAudioPlayer).mock.results.at(-1)?.value
  if (player === undefined) {
    throw new Error('expected an audio player')
  }
  const { play, pause } = player
  if (!jest.isMockFunction(play) || !jest.isMockFunction(pause)) {
    throw new Error('expected mocked play and pause')
  }
  return { play, pause }
}
