import * as core from '../../index'
import type { GetVideosOptions, VideoCollection } from '../../index'

describe('video package exports', () => {
  it('exposes the video and playlist hooks', () => {
    expect(core.useVideos).toEqual(expect.any(Function))
    expect(core.usePlaylists).toEqual(expect.any(Function))
  })

  it('exports video pages and options for continuing after an empty page', () => {
    const page = {
      data: [],
      next_page_token: 'a+b',
      total_size: 0,
    } satisfies VideoCollection
    const options = {
      playlistIds: [17],
      acceptLanguage: 'es',
      pageToken: page.next_page_token,
    } satisfies GetVideosOptions

    expect(options.pageToken).toBe('a+b')
  })

  it('keeps the platform-core client and the factories internal', () => {
    const names = Object.keys(core)
    expect(names).not.toContain('VideosClient')
    expect(names).not.toContain('createVideosApi')
    expect(names).not.toContain('createPlaylistsApi')
    expect(names).not.toContain('searchVideos')
    expect(names).not.toContain('searchUnified')
  })
})
