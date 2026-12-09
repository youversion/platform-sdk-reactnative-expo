import { fetchUrl } from './stub-fetch'

const VERSE_HTML =
  '<div><div class="p">' +
  '<span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>In the beginning' +
  '<span class="yv-n f"><span class="ft">Or At first</span></span>' +
  '<span class="yv-v" v="16"></span><span class="yv-vlbl">16</span>For God so loved' +
  '</div></div>'

type StubOptions = {
  html?: string
  /** Status for `/passages/` requests. Other Bible requests stay 200. */
  passageStatus?: number
  /** Status for non-passage `/v1/bibles/` requests. Defaults to 200. */
  versionStatus?: number
  /** Reject `/passages/` requests so the embed reports offline. */
  failPassage?: boolean
  /** `copyright` on the version body. Omitted when undefined. */
  copyright?: string | null
  /** `promotional_content` on the version body. Omitted when undefined. */
  promotionalContent?: string | null
}

export type BibleContentFetchStub = {
  urls: string[]
  appKeys: string[]
  html: string
  passageStatus: number
  versionStatus: number
  failPassage: boolean
  copyright?: string | null
  promotionalContent?: string | null
  /** When set, non-passage Bible requests wait on it before responding. */
  versionHold: Promise<void> | null
  restore: () => void
}

/**
 * Intercept Bible content requests. The provider captures `fetch` at mount, so
 * later tests change `passageStatus` and `failPassage` on the returned object.
 * Font and other fetches keep the previous `fetch`.
 */
export function installBibleContentFetch(options: StubOptions = {}): BibleContentFetchStub {
  const state: BibleContentFetchStub = {
    urls: [],
    appKeys: [],
    html: options.html ?? VERSE_HTML,
    passageStatus: options.passageStatus ?? 200,
    versionStatus: options.versionStatus ?? 200,
    failPassage: options.failPassage ?? false,
    copyright: options.copyright,
    promotionalContent: options.promotionalContent,
    versionHold: null,
    restore: () => {
      globalThis.fetch = previous
    },
  }
  const previous = globalThis.fetch
  // SAFETY: the stub returns the Response members the content client reads (ok, status, headers, text).
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = fetchUrl(input)
    if (!url.includes('/v1/bibles/')) {
      return previous(input, init)
    }
    state.urls.push(url)
    const header = new Headers(init?.headers).get('X-YVP-App-Key')
    if (header !== null) {
      state.appKeys.push(header)
    }
    if (state.failPassage && url.includes('/passages/')) {
      throw new TypeError('Network request failed')
    }
    if (!url.includes('/passages/') && state.versionHold !== null) {
      await state.versionHold
    }
    const status = url.includes('/passages/') ? state.passageStatus : state.versionStatus
    const body = url.includes('/passages/')
      ? JSON.stringify({ content: state.html, reference: 'John 3' })
      : JSON.stringify({
          abbreviation: 'NIV',
          language_tag: 'en',
          copyright: state.copyright,
          promotional_content: state.promotionalContent,
        })
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: () => 'no-store' },
      text: async () => body,
    }
  }) as typeof fetch
  return state
}
