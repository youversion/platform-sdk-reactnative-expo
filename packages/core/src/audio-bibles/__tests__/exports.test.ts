import * as core from '../../index'

describe('audio bibles package exports', () => {
  it('exposes the audio bibles hook', () => {
    expect(core.useAudioBibles).toEqual(expect.any(Function))
  })

  it('keeps the interim client and factories internal', () => {
    const names = Object.keys(core)
    expect(names).not.toContain('AudioBiblesClient')
    expect(names).not.toContain('createAudioBiblesApi')
  })
})