import { createAudioPlayer, setAudioModeAsync } from 'expo-audio'

import { createExpoAudioTransport } from '../../bible-audio-transport'

describe('createExpoAudioTransport', () => {
  beforeEach(() => {
    jest.mocked(setAudioModeAsync).mockResolvedValue(undefined)
    jest.mocked(createAudioPlayer).mockImplementation(() => ({
      play: jest.fn(),
      pause: jest.fn(),
      seekTo: jest.fn(() => Promise.resolve()),
      remove: jest.fn(),
      addListener: jest.fn(() => ({ remove: jest.fn() })),
      currentTime: 0,
      duration: 0,
      isLoaded: true,
      playing: false,
    }))
  })

  it('does not call player.play when pause cancels a pending play', async () => {
    let releaseMode: () => void = () => {}
    const modeGate = new Promise<void>((resolve) => {
      releaseMode = resolve
    })
    jest.mocked(setAudioModeAsync).mockReturnValueOnce(modeGate)

    const transport = createExpoAudioTransport()
    await transport.load('https://example.test/chapter.mp3', 0, 10)
    const player = jest.mocked(createAudioPlayer).mock.results.at(-1)?.value
    expect(player).toBeDefined()

    const playPromise = transport.play()
    await Promise.resolve()
    await transport.pause()
    releaseMode()
    await playPromise

    expect(player!.play).not.toHaveBeenCalled()
    expect(player!.pause).toHaveBeenCalled()
  })
})