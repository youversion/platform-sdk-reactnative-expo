import {
  readerPlayCanPress,
  readerPlayPresentation,
  readerPlayShouldFadeOut,
} from '../reader-audio-availability'

describe('reader Play availability', () => {
  it('keeps Play hidden until the first lookup confirms audio', () => {
    expect(readerPlayPresentation({ confirmed: null, checking: true })).toBe('hidden')
    expect(readerPlayPresentation({ confirmed: null, checking: false })).toBe('hidden')
  })

  it('keeps Play hidden while checking when the previous chapter had no audio', () => {
    expect(readerPlayPresentation({ confirmed: false, checking: true })).toBe('hidden')
  })

  it('keeps Play in place and disabled while checking after a chapter that had audio', () => {
    expect(readerPlayPresentation({ confirmed: true, checking: true })).toBe('disabled')
  })

  it('enables Play when the lookup confirms audio', () => {
    expect(readerPlayPresentation({ confirmed: true, checking: false })).toBe('enabled')
  })

  it('hides Play when the lookup finds no audio', () => {
    expect(readerPlayPresentation({ confirmed: false, checking: false })).toBe('hidden')
  })

  it('fades a visible Play out only when the next state hides it', () => {
    expect(readerPlayShouldFadeOut('enabled', 'hidden')).toBe(true)
    expect(readerPlayShouldFadeOut('disabled', 'hidden')).toBe(true)
    expect(readerPlayShouldFadeOut('hidden', 'hidden')).toBe(false)
    expect(readerPlayShouldFadeOut('disabled', 'enabled')).toBe(false)
    expect(readerPlayShouldFadeOut('enabled', 'disabled')).toBe(false)
  })

  it('lets only an enabled Play start or reopen playback', () => {
    expect(readerPlayCanPress('enabled')).toBe(true)
    expect(readerPlayCanPress('disabled')).toBe(false)
    expect(readerPlayCanPress('hidden')).toBe(false)
  })
})
