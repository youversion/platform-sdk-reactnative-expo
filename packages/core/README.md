![License](https://img.shields.io/badge/license-Apache%202.0-blue)

# @youversion/platform-react-native-expo-core

Auth, highlights, notes, search, images, audio bibles, verse of the day, and storage primitives for the YouVersion Platform React Native (Expo) SDK. It covers installation id, optional PKCE OAuth, token storage, Bible search, and the Bible highlights hooks.

## When to use this package

Use `@youversion/platform-react-native-expo-core` when you need:

- ✅ Sign-in via optional PKCE OAuth (`useYVAuth`, `auth` config on the provider)
- ✅ Token storage handled for you (`expo-secure-store` + MMKV)
- ✅ Bible highlights with optimistic writes and an instant local cache (`useHighlights`)
- ✅ Highlights made offline that survive a relaunch and land on their own
- ✅ A guarded highlight flow for users who are not signed in yet (`useHighlightPermissionFlow`)
- ✅ Bible search (`useSearch`, `useUnifiedSearch`) and `biblePassageAnchorFromPassageId` for turning a hit into a book, chapter, and verse
- ✅ Paged image search (`useSearch().images`), image records (`useImages`), and Verse of the Day reads (`useVerseOfTheDay`)
- ✅ Signed-in notes (`useNotes`): list, read, create, update, and delete
- ✅ Videos (`useVideos`), organization playlists (`usePlaylists`), and video search (`useSearch().videos`)
- ✅ Audio Bible catalog and playable chapters (`useAudioBibles`)

❌ Want ready-made Bible UI instead? Use [@youversion/platform-react-native-expo-ui](https://www.npmjs.com/package/@youversion/platform-react-native-expo-ui).

Install this package directly alongside the UI package. The UI package already depends on core, but a direct dependency is what lets TypeScript resolve the auth APIs, so add it any time your app touches auth. Import Bible components from the UI package. Import `useYVAuth`, `useSearch`, `useImages`, `useAudioBibles`, `useVerseOfTheDay`, and `useNotes` from core.

## Install

```bash
npx expo install @youversion/platform-react-native-expo-core
```

Requires Expo SDK 57 (React Native 0.86), React 19, and a [development build](https://docs.expo.dev/develop/development-builds/introduction/) (not Expo Go — the SDK relies on native modules). Peer dependencies are listed in [`package.json`](./package.json).

Get your App Key at [platform.youversion.com](https://platform.youversion.com/).

## Documentation and API Reference

- [React Native (Expo) SDK Quick Start](https://developers.youversion.com/sdks/react-native)

## Usage

Configure `auth` on the provider, then read auth state with `useYVAuth`:

```tsx
import { Text } from 'react-native'
import { YouVersionProvider, useYVAuth } from '@youversion/platform-react-native-expo-core'

function Profile() {
  const { isAuthenticated, userInfo, signIn, signOut } = useYVAuth()
  return <Text>{isAuthenticated ? userInfo?.name : 'Signed out'}</Text>
}

export default function App() {
  return (
    <YouVersionProvider appKey="YOUR_APP_KEY" auth={{ redirectUri: 'yourapp://callback' }}>
      <Profile />
    </YouVersionProvider>
  )
}
```

### Version filter

Optional lists on `YouVersionProvider` restrict which Bible versions and languages the SDK may use. They are stored on the provider context and forwarded into each DOM component's web `YouVersionProvider` for the web SDK to enforce.

- `permittedVersionIds?: number[]` — unset means no restriction; `[]` means permit nothing
- `excludedVersionIds?: number[]` — exclusion wins over permits
- `permittedLanguageTags?: string[]` — BCP 47 tags (e.g. `en`, `zh-Hans`)

Native chrome does not auto-pick another version or rewrite persisted reader location when a stored or host `versionId` is refused. The id is still passed into the WebView; the web SDK handles version refuse. Native Verse of the Day share and the header reference also refuse, so a restricted version cannot leak through Share. First-open defaults when there is no stored or host id are unchanged.

```tsx
<YouVersionProvider
  appKey="YOUR_APP_KEY"
  permittedVersionIds={[111, 206]}
  excludedVersionIds={[3034]}
  permittedLanguageTags={['en']}
>
  {/* ... */}
</YouVersionProvider>
```

### Permissions

`auth.permissions` asks for YouVersion Platform permissions (e.g. `'highlights'`) at sign-in; the user can decline. Read the grant back with `useYVAuth()`: `hasPermission(permission)`, or `grantedPermissions` for the list (`null` = nothing requested or nothing known yet, `[]` = declined).

OAuth scopes are separate from those permissions. `signIn({ scopes })` adds scopes for that attempt and merges them with `auth.scopes`. `grantedScopes` is the `scope` string from the token response, split on spaces (`null` when the response omitted it).

`requestedPermissions` is the other side of that pair — what your app **asked for**, straight from this config, always an array (`[]` when `auth` is unconfigured). Some SDK behavior gates on the request rather than the grant: `useHighlights` issues no network request at all unless `'highlights'` is in this list, so an app that never asks pays nothing.

To ask an already signed-in user — without making them sign out — call `requestPermissions`:

```tsx
const { hasPermission, requestPermissions } = useYVAuth()

if (!hasPermission('highlights')) {
  const outcome = await requestPermissions(['highlights'])
  // { status: 'granted', grantedPermissions } | { status: 'cancel' }
  // | { status: 'failure', reason: 'not-signed-in' | 'not-permitted' | 'user-changed' | 'in-progress' | 'transient', message }
}
```

A granted permission makes `hasPermission` true on the next render, and merges into the cached grant rather than replacing it.

The flow returns to your `redirectUri` — the same callback URL sign-in uses, because an app key has exactly one. Nothing extra to register beyond sign-in's own setup.

If `redirectUri` disagrees with the callback URL registered for your app key, the return never reaches the SDK and the outcome is `cancel`, indistinguishable from a decline.

### Highlights

`useHighlights` gives you a chapter's highlights, cached locally so they paint on the first frame, and write functions that apply optimistically — parking the write when the server cannot be reached, and rolling back only when the server refuses it.

**You do not need this hook to show highlights in `BibleReader`.** That component subscribes to it internally for its own version / book / chapter and paints the result itself — highlights are not a prop you pass. Reach for `useHighlights` when you are building your own reading surface, or when you need the highlight data alongside the reader (a count, a summary, your own verse-action UI).

```tsx
import { useHighlights, HIGHLIGHT_COLORS } from '@youversion/platform-react-native-expo-core'

function HighlightSummary() {
  const { highlights, apply, remove, isRefreshing, refresh } = useHighlights({
    versionId: 111,
    book: 'JHN',
    chapter: '3',
  })

  async function highlightVerse() {
    const outcome = await apply(HIGHLIGHT_COLORS[0], [16, 17])
    if (outcome.status === 'error' && outcome.reason === 'not-signed-in') {
      // Prompt for sign-in, then retry outcome.failedVerses.
    }
  }

  return <Text>{highlights.length} highlighted verses in John 3</Text>
}
```

`highlights` is one entry per verse and is always safe to render — `isRefreshing` only means a network refresh is in flight, so pair it with `RefreshControl` rather than gating a spinner on it. Mounted subscriptions also refresh automatically when the app returns to the foreground (`AppState` → `active`), using the same path as `refresh()`.

Writes resolve to a typed outcome rather than throwing:

- `{ status: 'ok', verses }` — the server took it.
- `{ status: 'queued', verses }` — the server could not be reached. **The highlight is on screen and is owed to the server**, so treat this as a success. See [Highlights made offline](#highlights-made-offline).
- `{ status: 'noop' }` — there was nothing to write.
- `{ status: 'error', reason, message, failedVerses, succeededVerses }` where `reason` is `'not-signed-in' | 'auth' | 'invalid' | 'transient'`. Only this one un-paints.

Branch on `reason`, not `message` — the message is generic outside development builds. `failedVerses` is what to retry; `succeededVerses` being non-empty alongside it means the batch partly landed. `error` on the hook itself is **fetch-only** — writes report through the outcome they resolve to, never through it.

Requires an `auth` config on the provider plus the `highlights` permission. Signed out, `highlights` is empty and writes return `reason: 'not-signed-in'` without touching state.

`apply` accepts only the six colors in `HIGHLIGHT_COLORS` and rejects anything else as `reason: 'invalid'` before painting or issuing a request. That bounds what you can create, not what you can see or clear: a valid non-palette hex already on the account paints normally, and `remove` clears by exact hex whether or not it is in the palette. Only an unparseable hex is dropped from what you see.

#### Highlights made offline

A write that cannot reach the server, or that comes back 5xx, **keeps its paint** and resolves `{ status: 'queued' }`. It is persisted per user and chapter before it is sent, so it is still there after a force-quit, and it reaches the account on its own once service returns — with no user action, and even if the user never goes back to that chapter. Only a server refusal (401, 403, or any other 4xx) reverts the verse.

`queued` reports the write you just made, not the verse's history, so **it repeats**: tapping a verse that is still parked resolves `queued` again. To say "saved offline" only once, hold that in your own state.

Signing out drops every write still waiting, in the same routine that clears the highlights and permission caches. Before offering sign-out, ask whether that will lose anything:

```tsx
import { hasQueuedHighlightWrites, useYVAuth } from '@youversion/platform-react-native-expo-core'

const { userInfo } = useYVAuth()
const willLoseHighlights = hasQueuedHighlightWrites(userInfo?.id ?? null)
```

It reads the queue directly rather than subscribing, and never throws — an unreadable store answers `false`. The UI package's `useSignOutGuard` wires this into a ready-made confirmation.

### Highlighting before signing in

`useHighlightPermissionFlow` wraps `useHighlights` and guards **only `apply`** behind whatever the user is missing — sign-in, the `highlights` permission, or both. It holds the tapped highlight in memory, runs what is needed, and applies it on the way back, so the user never has to reselect the verse. `remove` and everything else pass through untouched.

```tsx
import { useHighlightPermissionFlow } from '@youversion/platform-react-native-expo-core'

const { highlights, apply, isConfirming, confirm, decline, flowError } = useHighlightPermissionFlow(
  { versionId: 111, book: 'JHN', chapter: '3' },
)

// `highlights` is the whole useHighlights result, unmodified —
// render highlights.highlights, and use its remove / refresh / isRefreshing.
```

Drive a consent prompt from `isConfirming`, and route **every** dismissal path — button, backdrop, pan-down — to `decline()`, or the flow is left waiting on an answer that never comes. The hook renders no UI of its own and runs no sign-in prompt; it calls `signIn()` directly, so a sign-in prompt in front of it is yours to add (`BibleReader` in the UI package ships both prompts already wired).

`apply` resolves the write's own `HighlightWriteOutcome` when a write was issued, `{ status: 'noop' }` when the user abandoned the flow, and an `error` only when the flow itself failed — a cancel or a decline is a user choice, not an error, and never appears in `flowError`. A `queued` write passes straight back to you rather than re-prompting: a user who signs in, grants, and then taps with no service gets their paint.

### Search

`useSearch()` returns suggested queries, trending queries, verse search, topic search, and paged image search for the current provider. Call it under `YouVersionProvider`. Each call returns `{ ok: true, value }` or `{ ok: false, error }`. `error.kind` is `auth` for HTTP 401 and 403, `not-found` for 404, and `invalid-parameter` for any other 4xx except 408 and 429. A server `invalid-parameter` includes `status`. The same kind with no `status` is input the SDK rejects before the request, such as an empty query or a bad language tag. `transient` is 408, 429, any 5xx, a malformed body, or a transport failure. Video search also treats HTTP 424 as `transient` and keeps the status and message. A verse hit's `id` is a passage id. `biblePassageAnchorFromPassageId(passageId, versionId)` parses that id into `{ versionId, bookId, chapter, verse? }` and returns `null` when the string is not a chapter, a verse, or a verse range. A range keeps the start verse. `createSearchApi` is not a package export.

```tsx
import {
  biblePassageAnchorFromPassageId,
  useSearch,
} from '@youversion/platform-react-native-expo-core'

function useFindVerse() {
  const search = useSearch()

  return async (query: string) => {
    const result = await search.verses({ query, bibleId: 111 })
    return result.ok ? biblePassageAnchorFromPassageId(result.value.verses[0]?.id ?? '', 111) : null
  }
}
```

`search.images` reads one page from `GET /v1/search-images`. Send the same `query`, `bibleId`, and `pageSize` on every page. Set `pageToken` to the previous page's `nextPageToken`. A `null` token ends pagination. Tokens are opaque, so an empty string is preserved rather than interpreted as the end. If you load pages in a loop, reject repeated tokens and set a request limit to protect against a malformed server response. The SDK requests only one page per call and never loops automatically.

`YouVersionImageSearchResults` is `{ images, nextPageToken }`. Each hit is `{ id, passageId }`. `id` is opaque. Pass that same string to `useImages().get`. Do not decode it, and do not build an image URL from it.

```tsx
import { useImages, useSearch } from '@youversion/platform-react-native-expo-core'

function useImageSearch() {
  const search = useSearch()
  const images = useImages()

  return async () => {
    const params = { query: 'hope', bibleId: 111, pageSize: 20 }
    const first = await search.images(params)
    if (!first.ok) return first

    const hit = first.value.images[0]
    if (hit) await images.get(hit.id)

    if (first.value.nextPageToken === null) return first
    return search.images({ ...params, pageToken: first.value.nextPageToken })
  }
}
```

Image IDs belong to the API response. Do not persist or reconstruct them.

A blank query, a query longer than 100 characters, or a `pageSize` outside 1 to 99 returns `invalid-parameter` with no `status`. That input does not call the network.

`useUnifiedSearch` reads verses, topics, images, and videos together. The request is `GET /v1/search-unified`. It returns `{ data, loading, error, refetch }`.

```tsx
import {
  useUnifiedSearch,
  type YouVersionImageSearchResult,
} from '@youversion/platform-react-native-expo-core'

function ImageHits({ query }: { query: string }) {
  const { data, loading, error, refetch } = useUnifiedSearch(
    { query, bibleId: 111, languageRanges: ['en'], fields: ['images'] },
    { keepPreviousData: true },
  )
  const image: YouVersionImageSearchResult | undefined = data?.images[0]

  return { image, loading, error, refetch }
}
```

`query`, `bibleId`, and `languageRanges` are required. `languageRanges` is one tag or a readonly list, and `en_US` is sent as `en-us`. A blank query, a query longer than 100 characters, an empty language list, a language tag the client rejects, or `fields: []` leaves the hook idle: `data` is null, `loading` is false, and `error` is null. That case does not call the network.

`fields` is optional. Leave it out and the service picks the collections. Pass any of `verses`, `topics`, `images`, and `videos`. `['images']` asks for images only. Repeated names are sent once. `userIntent` is optional too. Leave it out and the service uses `unknown`. The request accepts `reference`, `text`, `topical`, and `unknown`. A response can carry a newer intent string, and that string is kept on `data.userIntent`.

`data` always includes `verses`, `topics`, `images`, `videos`, `didYouMean`, and `searchInsteadFor`. A video hit is `{ id }` only. Pass `id` to `useVideos().get` for the full record. A collection the response leaves out comes back as `[]`. `searchInsteadFor` is `null` when the response leaves it out. `YouVersionImageSearchResult` is `{ id, passageId }`. `id` is an opaque string. `passageId` is a verse or a verse range such as `1CO.13.4-7`. The hit has no image URL. Pass `passageId` to `biblePassageAnchorFromPassageId`.

The response has no total. A verse whose reference is not a USFM passage is left out. A topic that leaves out `id` is left out. An image with an empty id, a non-string id, or a passage that is not USFM is left out. `verses.length`, `topics.length`, and `images.length` count only the rows that remain.

`keepPreviousData` defaults to true, so the previous snapshot from this same app key, API host, and installation id stays up while the next query loads. A change of any of those three drops that snapshot. `enabled: false` skips the request.

`loading` is true while the first request for the current query is in flight, and while `refetch` follows an error. After a success, `refetch` keeps the last results and leaves `loading` false.

`error.kind` is `auth` for HTTP 401 and 403, `not-found` for 404, and `invalid-parameter` for any other 4xx except 408 and 429. A server `invalid-parameter` includes `status`. The same kind with no `status` is input the SDK rejects before the request, such as a bible id of 0, an unknown field, or an unknown request intent. `transient` is 408, 429, any 5xx, a malformed body, or a transport failure.

`hookOverrides.useUnifiedSearch` replaces the hook. Return `{ data, loading, error, refetch }` from it. While the override is set, the hook returns that value and skips the network.

### Images

`useImages()` returns `{ list, get }` for the current provider. Call it under `YouVersionProvider`. Each call returns `{ ok: true, value }` or `{ ok: false, error }`. Requests go to `/v1/images`. A list item includes `image_url` and `passage_id`. Pass `page_token` from the previous page's `next_page_token`, and set `page_size` for the page length. `total_size` can be larger than `data.length` because records that break the contract are dropped. A request cannot be aborted. Ignore a result that arrives after unmount or after the inputs change. `error.kind` is `auth` for HTTP 401 and 403, `not-found` for 404, and `invalid-parameter` for any other 4xx except 408 and 429. A server `invalid-parameter` includes `status`. The same kind with no `status` is input the SDK rejects before the request, such as a blank id or a `page_size` outside 1 to 99. `transient` is 408, 429, any 5xx, a malformed body, or a network failure.

```tsx
import { useImages } from '@youversion/platform-react-native-expo-core'

function usePassageImages(passageId: string) {
  const { list } = useImages()

  return async () => {
    const result = await list({ passage_id: passageId, page_size: 10 })
    if (result.ok === false) {
      return result.error
    }
    return result.value
  }
}
```

### Videos and playlists

`useVideos()` and `usePlaylists()` each return `{ list, get }` for the current provider. Call them under `YouVersionProvider`. Each call returns `{ ok: true, value }` or `{ ok: false, error }`. Error kinds match Images. Call again to retry.

`videos.list()` returns one page of licensed videos without a search term or publisher. Pass `GetVideosOptions` to combine `organizationIds`, `playlistIds`, `languageRanges`, and `runtimeRanges` (seconds, such as `['0-300', '900-']`). `acceptLanguage` defaults to English. `pageSize` accepts 1 to 99.

Read full videos from `value.data`. Keep the same filters and language on each call to `videos.list({ ...options, pageToken: value.next_page_token })` until `next_page_token` is `null`. Empty or short pages can have another token, so ignore `total_size` when deciding whether to continue. A 204 returns an empty final page. When filters or language change, discard earlier pages and omit `pageToken` to start over.

`videos.get(id, options?)` requests `GET /v1/videos/{id}`. `id` is an opaque string, such as an id from a search hit. Do not build or decode it. The video has `title`, `description`, `references`, `passage_id`, `passage_ids`, `organization_id`, a thumbnail, playback and preview sources, and `share_url`. `options.thumbnailSize` is `thumb`, `card`, or `full`. `options.acceptLanguage` sets the language. Leave it out to send no language preference, so the service default applies.

`playlists.list(organizationId, options?)` requests `GET /v1/organizations/{organizationId}/playlists`. `organizationId` is a UUID. Options are `fields`, `pageSize` (1 to 99, or `'*'`), `pageToken`, and `acceptLanguage`. `pageSize: '*'` needs one to three `fields`, otherwise it returns `invalid-parameter` with no `status` and does not call the network. Pass `pageToken` from the previous page's `next_page_token`. A `null` token ends pagination. `playlists.get(organizationId, playlistId, options?)` reads one full playlist. Playlists default to English when `acceptLanguage` is left out.

`search.videos({ query, organizationIds?, acceptLanguage?, pageSize?, pageToken? })` requests `GET /v1/search-videos`. The result is `{ videos, didYouMean, searchInsteadFor, userIntent?, nextPageToken }`. An empty `organizationIds` list is the same as leaving it out. Paginate the same way as `search.images`. HTTP 424 from this call is `transient` and keeps the status and message. Other statuses follow the search rules above.

```tsx
import { usePlaylists, useVideos } from '@youversion/platform-react-native-expo-core'

function useFirstPlaylistVideo(organizationId: string) {
  const playlists = usePlaylists()
  const videos = useVideos()

  return async () => {
    const page = await playlists.list(organizationId, { pageSize: 10 })
    if (!page.ok) return page

    const videoId = page.value.data[0]?.videos?.[0]
    return videoId ? videos.get(videoId, { thumbnailSize: 'card' }) : null
  }
}
```

`createVideosApi` and `createPlaylistsApi` are not package exports.

### Audio Bibles

`useAudioBibles()` returns `{ list, get, getIndex, getBooks, getBook, getChapters, getChapter }` for the current provider. Call it under `YouVersionProvider`. Each call returns `{ ok: true, value }` or `{ ok: false, error }`. Catalog and playback work signed out with the app key. When the user is signed in, the hook awaits `getAccessToken` on the send path and sends `Authorization: Bearer` for request telemetry only; it is not required to read audio.

`getChapters` returns index chapters (`BibleChapter`: titles and passage ids). `getChapter` returns playable audio (`AudioBibleChapter`: `playback_sources`, optional `timings`) or `null` when the chapter has no audio.

Recording ids and page tokens are opaque. Pass them back unchanged from the listing that returned them. `list(options?)` returns `YouVersionAudioBiblePage` and accepts `bible_id`, `language_ranges` (sent as normalized `language_ranges[]`), `page_size` (1 to 99), and `page_token`. HTTP 204 on the catalog maps to an empty page. `getChapter(audioBibleId, bookId, chapterId)` returns `{ ok: true, value: null }` when the chapter route responds with HTTP 404, including when no playable audio exists for that chapter. Other routes map HTTP 404 to `{ ok: false, error: { kind: 'not-found' } }`. Error kinds otherwise match Images.

```tsx
import {
  useAudioBibles,
  type AudioBibleChapter,
  type AudioBiblesApiResult,
} from '@youversion/platform-react-native-expo-core'

function useEnglishRecordingForVersion(bibleId: number) {
  const audio = useAudioBibles()

  return async (): Promise<AudioBiblesApiResult<AudioBibleChapter | null>> => {
    const catalog = await audio.list({ bible_id: bibleId, language_ranges: ['en'] })
    if (!catalog.ok) return catalog

    const recording = catalog.value.data[0]
    if (recording === undefined) {
      return { ok: true, value: null }
    }

    return audio.getChapter(recording.id, 'JHN', '3')
  }
}
```

`createAudioBiblesApi` and `AudioBiblesClient` are not package exports.

### Verse of the day

`useVerseOfTheDay()` returns `get` and `list` for the current provider. Call it under `YouVersionProvider`. Each call returns `{ ok: true, value }` or `{ ok: false, error }`. `get(day, options?)` requests `GET /v1/verse-of-the-days/{day}`. `day` is an integer from 1 to 366. `list(options?)` requests `GET /v1/verse-of-the-days`, which returns the entire calendar without pagination. It accepts no page token. The shared collection type includes `next_page_token`, but the endpoint omits it and the client normalizes it to `null`.

Leave out `languageRanges` and the request has no language query. The client sends each range as its own `language_ranges[]` parameter. `en_US` goes out as `en-us`. An empty list returns `invalid-parameter` and does not call the network. For example, call `verseOfTheDay.get(15, { languageRanges: ['es', 'en'] })` or `verseOfTheDay.list({ languageRanges: ['es', 'en'] })`.

A day is `{ day, passage_id, image_id }`. `image_id` is a string or `null`. The client turns a missing image into `null` and keeps `day` and `passage_id`. When `image_id` is a string, pass that same string to `useImages().get`. This package does not render, download, or cache the image.

`error.kind` matches Search. Day `0` and day `367` are `invalid-parameter` with no `status`. `createVerseOfTheDayApi` is not a package export.

```tsx
import { useImages, useVerseOfTheDay } from '@youversion/platform-react-native-expo-core'

function useCuratedImage(day: number) {
  const verseOfTheDay = useVerseOfTheDay()
  const images = useImages()

  return async () => {
    const dayResult = await verseOfTheDay.get(day)
    if (dayResult.ok === false || dayResult.value.image_id === null) {
      return null
    }
    return images.get(dayResult.value.image_id)
  }
}
```

### Notes

`useNotes()` lists, reads, creates, updates, and deletes the signed-in user's notes on `/v1/notes`. Call it under `YouVersionProvider`. `list` returns a page, `get`, `create`, and `update` return a note, and `delete` resolves to `undefined`. A failure throws.

Pass the access token from `useYVAuth().getAccessToken()`. Reads need the `read_notes` scope and writes need `write_notes`. Put those on `auth.scopes`, or pass them to `signIn({ scopes })`. That call merges them with the scopes already configured. Read the grant with `grantedScopes`. They are OAuth scopes, not data-exchange permissions, so they do not belong in `auth.permissions`.

`list` accepts `version_id`, `passage_id`, `page_size` (1–99), and `page_token`. `version_id` is sent as `bible_id`. An empty page can still include `next_page_token`. Keep the same filters when you follow that token. A 204 is an empty page. A page of notes uses `NotePage`: `{ data, next_page_token }`.

`create` sends the `request_id` you pass. Reuse that same UUID to retry the same note. `content` may be empty when the note has a `passage`, to save the passage without note text. The Platform API does not accept that yet and returns HTTP 400 until a server fix ships. `update` changes only the fields you pass. Pass `null` to clear `title`, `color`, `passage`, `language_tag`, or `tags`. Omit a field to leave it as it is. `color` is six hex digits without `#`. Writes send it lowercase. A read keeps the case the API returned.

A missing token throws before the request. A bad id, color, page size, or empty update throws before the request. A deleted note's next read throws, and that error's HTTP status is 404.

```tsx
import { useNotes, useYVAuth } from '@youversion/platform-react-native-expo-core'

function useChapterNotes(versionId: number, passageId: string) {
  const notes = useNotes()
  const { getAccessToken } = useYVAuth()

  return async () => {
    const token = await getAccessToken()
    if (token.status !== 'ok') return token
    try {
      return await notes.list(token.token, {
        version_id: versionId,
        passage_id: passageId,
      })
    } catch (error) {
      // HTTP failures carry a numeric `status` (e.g. 404 on get after delete).
      const status = error instanceof Error && 'status' in error ? error.status : undefined
      if (status === 401 || status === 403) {
        // Prompt for sign-in or re-authorize with note scopes, then retry.
      }
      throw error
    }
  }
}
```

## License

This SDK is licensed under [Apache 2.0](./LICENSE).

Licensing information for the Bible versions is available at the [YouVersion Platform](https://platform.youversion.com/) site.
