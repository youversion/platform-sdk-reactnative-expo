# @youversion/platform-react-native-expo-core

## 2.9.0

### Minor Changes

- 03b347b: Browse licensed videos one page at a time with `useVideos().list()` without a search term or publisher. Filter by organization, playlist, language, or runtime. Typed `UseVideosResult` overrides now need a `list` method alongside `get`.

### Patch Changes

- 1713c20: chore: tidy internal error conversion, SDK log prefixes, and lint tooling (YPE-6554).
- 78c9df7: `useSearch().videos` treats HTTP 424 as `transient` and keeps the status and message. The service is asking the app to try again. The query is still valid.
- 49450be: Latest callback and value refs that are safe to publish during render now do so, instead of in a follow-up effect (YPE-7110). Auth bootstrap and the highlight queue drain still update their refs after commit, so a suspended render cannot send work to a host the tree never committed. `useHighlights` comments and write-error paths are easier to read (YPE-6552).

## 2.8.0

## 2.7.0

### Minor Changes

- e0f0790: Add `useAudioBibles` for Audio Bible catalog and playable chapter reads (YPE-6942).

## 2.6.0

### Minor Changes

- d0eeb16: Sign in with the `read_notes` and `write_notes` scopes, then list, read, create, update, and delete your notes with `useNotes`.

  A list page skips notes the SDK cannot read and keeps the rest of the page and its `next_page_token`. A note with an unreadable `passage` is kept without its passage.

  If your app sets version filters directly on `YouVersionPlatformConfiguration` from `@youversion/platform-core`, notes calls that name a Bible version check those filters first. They reject a blocked version before sending the request. Filters passed to `YouVersionProvider` do not affect notes.

- d0eeb16: `signIn` accepts extra OAuth scopes and merges them with the scopes already configured. Every `signIn` also requests `read_notes` and `write_notes` (including Reader and host sign-in). Defaults include those scopes. `useYVAuth()` exposes `grantedScopes` and `invalidateGrantedScopes` (used after a notes 401/403).
- d0eeb16: `BibleReader` marks verses that carry the signed-in user's notes (needs `read_notes`). Tap a marker to open the note composer with a Previously Saved list of every note on that verse. `BibleTextView` takes `onNoteIndicatorPress` to draw the same markers and receive the tapped verse with its notes. Core exports `onNotesChanged`, raised after a `useNotes` create, update, or delete; `useHighlights` re-fetches on it so a colored note repaints its highlight.

### Patch Changes

- 2dcd414: Share one in-flight Bible content request per path, so overlapping reads of the same version do not hit the network twice before the response is stored.
- d0eeb16: Update `@youversion/platform-core` and `@youversion/platform-react-ui` to 3.2.0. `useNotes().create` now accepts empty `content` when the note has a `passage`, so Save on a selection with no text sends the passage without note text. The Platform API does not accept that yet: it returns HTTP 400 until a server fix ships, and the composer shows its generic error.

## 2.5.0

### Minor Changes

- e77bcf0: Update `@youversion/platform-core` and `@youversion/platform-react-ui` to 3.1.0, and `zod` to 4.6.7. Apps now bundle one copy of each, and scanners no longer flag zod 4.1.12. Video, playlist, and video search requests now go through platform-core's `VideosClient` and `SearchClient`. The public hooks do not change.
- e77bcf0: Add video detail, organization playlists, dedicated video search, and ID-only video hits on unified search. Call `useVideos().get` for a video, `usePlaylists()` for a collection or one playlist, and `useSearch().videos` for video search. Unified search results now include a `videos` array of opaque ids. A typed `UseSearchResult` stub now needs a `videos` key.

### Patch Changes

- 0755daf: The Bible content cache no longer stores an empty response body. Before, one empty `200` for a version's books or index was served from disk for up to a day, and the chapter picker showed an error that Retry could not clear. Entries that an earlier version already stored empty are treated as missing and refetched.
- 171e2d3: Abort an auth token request that does not finish within 10 seconds, so a stalled network cannot leave auth loading forever.

## 2.4.0

### Patch Changes

- e77516a: Shrink the native bundle by importing only used Google Font faces and aligning zod with the Web SDK.
- 8712c43: Use the default API host when the provider receives an empty `apiHost`. Add internal `api-client` and `default-api-host` subpaths and consolidate duplicate request and helper plumbing.

## 2.3.0

### Minor Changes

- c4264e2: Add `useSearch().images` for paged image search, and `useVerseOfTheDay` for the public curated calendar.

  A typed `UseSearchResult` stub now needs an `images` key.

  Verse of the Day uses `GET /v1/verse-of-the-days` and `GET /v1/verse-of-the-days/{day}`. The shared client validates the day and the language ranges, and it sets a missing `image_id` to `null`.

  Both packages depend on `@youversion/platform-core` 2.17.0. The UI package depends on `@youversion/platform-react-ui` 2.17.0. Native Next still skips a book intro and opens chapter 1. Web reader behavior follows that upstream UI package. Update the Developer Hub only after this React Native SDK release is published.

### Patch Changes

- 3cadcdc: Send ReactNativeSDK on image and search requests.
- c971b07: Send ReactNativeSDK on highlight and data-exchange token requests.

## 2.2.0

### Minor Changes

- 4b87ab9: Add `useImages()` so apps can list and fetch verse images. Calls go to `/v1/images` (YPE-6189).
- 1b3ca57: Add `useUnifiedSearch` for one verse, topic, and image search. An image hit (`YouVersionImageSearchResult`) is `{ id, passageId }`. `fields` may include `images`. A change of app key, API host, or installation id drops the previous snapshot (YPE-6190). This depends on `@youversion/platform-core` 2.16.0.

  A search HTTP 404 is `not-found`. Any other 4xx except 401, 403, 408, and 429 is `invalid-parameter` and includes `status`. Input rejected before the request is `invalid-parameter` with no `status`. This applies to `useSearch` as well as `useUnifiedSearch`. An app that switches on every `SearchApiError` kind needs a `not-found` case. 408 and 429 stay `transient`.

## 2.1.0

### Minor Changes

- 862597e: No changes in core. This version matches `@youversion/platform-react-native-expo-ui` 2.1.0.

## 2.0.0

### Major Changes

- 8bb6a02: Require Expo SDK 57 (`expo >=57.0.0 <58.0.0`, `react-native >=0.86.0`). Expo 56 is no longer supported. Consumers must upgrade Expo and align native peers (`react-native-reanimated >=4.4.0`, `react-native-worklets >=0.9.1`) before installing this release.

### Minor Changes

- 7e7fcec: VerseOfTheDay is now hybrid: native chrome (share, attribution, Card surface) wrapping the DOM BibleTextView for scripture (YPE-5440 / RNV2-2). Public props are unchanged. Light/dark resolve on native before they cross the bridge. Share uses the native Share API. Native share and the header reference honor the provider version filter lists, so a refused version cannot leak through Share.
- 8bb6a02: feat: wrap platform-core SearchClient (YPE-5746). Public `useSearch` and `biblePassageAnchorFromPassageId`. A verse hit `id` is a passage id.
- dffc732: feat: draw a native Reader toolbar on iOS/Android instead of the in-WebView Web SDK toolbar (YPE-5712 / RNV2-9a). Avatar, chapter (with chevrons), version, and settings open the existing sheets.
- 8bb6a02: BibleCard is now hybrid: native Card chrome (reference, version control, copyright, logo) wrapping the DOM BibleTextView for scripture (YPE-5830 / RNV2-3). Public props are unchanged. maxWidth defaults to 700 on the native Card and no longer crosses the bridge.

## 1.6.0

## 1.5.0

### Minor Changes

- 80d3718: Bible content is cached on device (YPE-5262). The Bible Content Client reads a per-version MMKV store before fetching and writes each 2xx body back with the lifetime the response's `Cache-Control` declares — `max-age` less `Age`, seven days when no usable `max-age` is present, and no write at all for `no-cache`, `no-store`, or a lifetime of zero — so previously read chapters, pickers, and BibleCard content render without a network, including offline. Content is scoped to the app key and survives sign-out.
- 553757e: Native owns Bible content requests (YPE-5510). Core exposes a Bible Content Client and a required `fetchBibleContent` action on the provider context; the UI package weaves it under each DOM component's `fetch`, so eligible `/v1/bibles/*` requests cross the bridge and run natively with `X-YVP-Sdk: ReactNativeSDK=<version>` headers. The SDK version stamp moves from ui to core (`@youversion/platform-react-native-expo-core/sdk-version`).
- 5805e95: feat: replace the native highlight apply palette with the six YPE-5058 hexes, mix verse-action dots against `SHEET_SURFACE` via `mixSrgb`, and pin `@youversion/platform-react-ui` to 2.12.0 so reader fill and Words of Christ match that release (YPE-5059). Apply stays palette-only. Leftover `fffe00` still paints and clears. WOC stays unmixed `#94000C` / `#e4bfc2`.
- 3dfe296: feat: load Inter, Untitled Serif, and Source Serif 4 from `YouVersionProvider` (YPE-5266)

  `YouVersionProvider` registers brand fonts in the background with `expo-font`. Untitled Serif is fetched from the Fonts API (`GET /v1/fonts/1` with `X-YVP-App-Key`). Inter and Source Serif 4 come from Google Font packages. There is no opt-out and no public fonts-ready hook. Children still render while fonts load. If Untitled Serif cannot load, native serif falls back to Source Serif 4.

  ## Action required

  Install the new `expo-font` peer and rebuild the dev client. A JS-only reload shows `Cannot find native module`.

  ```bash
  npx expo install expo-font
  ```

## 1.4.0

### Minor Changes

- dd11c3f: Export `hookOverrides` on `YouVersionProvider` as a test seam, plus the `HookOverrides` and `AuthContextValue` types. Production apps leave `hookOverrides` unset.

## 1.3.1

## 1.3.0

### Minor Changes

- 7388cbe: feat: paint host highlights on BibleTextView, BibleCard, and VerseOfTheDay

  Subscribe those surfaces at chapter scope and always pass Highlight[] into the DOM so paint uses the native cache.

- f88fd12: Add optional version filter lists to `YouVersionProvider`: `permittedVersionIds`, `excludedVersionIds`, and `permittedLanguageTags`. The UI provider forwards them through native wrappers into each DOM web `YouVersionProvider`. Pin `@youversion/platform-react-ui` and `@youversion/platform-core` to 2.8.0 so the web SDK enforces those lists in Expo DOM WebViews (YPE-4657/YPE-4658).

## 1.2.0

### Minor Changes

- 624d008: Bible highlights on native. The reader paints the highlights of the signed-in user. Verse actions are a native bottom sheet. Highlights made offline survive a relaunch and land on their own. A user who taps a color before sign-in or grant still gets that highlight.

  ## Action required

  Install three new peer modules and rebuild the dev client. A JS-only reload shows `Cannot find native module`.

  ```bash
  npx expo install expo-network expo-clipboard expo-application
  ```

  - `expo-network` is a core peer. It wakes parked writes when connectivity returns.
  - `expo-clipboard` is a UI peer. It is the Copy fallback in the verse action sheet.
  - `expo-application` is a UI peer. It supplies the app name on the sign-in sheet. Core no longer depends on it.

  CAUTION: The default serif font of the reader changes from Source Serif 4 to Untitled Serif. The WebView fetches a stylesheet from `api.youversion.com` and font files from `cdn.youversion.com`. There is no opt-out. If those hosts are blocked, serif text falls back to Source Serif 4. Readers who chose Source Serif are migrated. Any other `fontFamily` you pass is left untouched.

  ## BibleReader

  `BibleReader` owns highlights on native. It reads `useHighlights` for the current passage and passes the result as a controlled prop. The WebView does not fetch highlights, store them, or hold a token.

  A verse selection opens a native sheet with the reference, color swatches, Copy, and Share. No new prop turns this on.
  - Swatches: a remove circle for each color on the selection, then an apply circle for the palette colors not already covering the selection.
  - Sign-in and consent: the sheet asks for whatever is missing, then applies the chosen color. This needs `auth.permissions` to include `highlights`.
  - Copy and Share fall back to `expo-clipboard` and React Native `Share`. Optional `onCopy` and `onShare` take either over. Both receive `BibleReaderShareData`.

  The sheet has no backdrop. A backdrop blocks the next verse tap. The user dismisses the sheet with a swipe down, a deselect, or an action on the sheet. Themed sheets draw an upward drop shadow so the sheet still separates from the page.

  Selection across the bridge:
  - `onVerseSelect(selection)` fires on every change, including a clear (`verses: []`).
  - `clearSelectionSignal` dismisses the selection from native. The host increments the value. The value at mount is the baseline.

  `BibleReaderVerseSelection` and `BibleReaderShareData` are re-exported from this package.

  `ref.refreshHighlights()` re-fetches the current passage. A screen that regains focus can call it.

  `onHighlightError` reports `{ status: 'queued' }` and `{ status: 'error', reason: 'transient' }` only. Other outcomes stay silent. The `HighlightWriteError` type is exported.

  Sign-out from the reader menu and from `YouVersionAuthButton` asks first. If parked writes are still waiting, the alert is "Save your highlights?". The Confirm action calls `signOut()`. `useYVAuth().signOut()` still signs out at once. `useSignOutGuard` is exported for a host sign-out UI. `hasQueuedHighlightWrites(userId)` chooses the alert variant and never throws.

  On web, the Web SDK popover is the verse-action UI. Sign-out is unprompted because `Alert.alert` is a no-op on React Native Web.

  ## useHighlights

  `useHighlights({ versionId, book, chapter })` is the public surface for highlight data. It paints from an MMKV cache on the first render. `apply` and `remove` are optimistic. If the server refuses a write, the paint reverts.

  `apply` and `remove` resolve a `HighlightWriteOutcome`: `ok`, `noop`, `queued`, or `error`. `queued` is new. It is a `minor` because no existing status changed meaning. An exhaustive `switch` with no `default` is the only consumer branch that breaks. An `error` carries `reason` (`not-signed-in` / `auth` / `invalid` / `transient`) plus `failedVerses` and `succeededVerses`. The hook `error` is fetch-only.

  Also exported: `deriveServerColors`, `HIGHLIGHT_COLORS`, `isHighlightColor`, `refresh()`, and the `Highlight` / `HighlightColor` / `HighlightScope` / `ServerColors` types.

  `apply` accepts only the five palette colors. A valid non-palette hex already on the account paints and clears by exact value. An unparseable hex is dropped.

  `isRefreshing` means a GET is in flight. `highlights` is always safe to render. Mounted subscriptions also refresh when the app becomes active.

  The GET runs only for an app that requested the `highlights` permission on `YouVersionProvider`. The gate reads the requested list, not a grant.

  ## Offline writes

  A tap with no service keeps its paint and parks the write. The write is stored per user and chapter. It survives a relaunch. When service returns, the write lands.
  - Unreachable or 5xx: paint stands. Outcome is `{ status: 'queued', verses }`.
  - 401, 403, or any other 4xx: paint reverts. Outcome reports the refusal.

  `queued` repeats on every tap of a verse that is still parked. If you show "saved offline" once, hold that copy in your own state.

  Sign-out drops every parked write with the highlights cache and the grant cache. A write parked on one account cannot land on the next account.

  A 401 or 403 on the drain earns one forced refresh and one retry. Only a second auth refusal under a minted token drops the entry. A failed force drops nothing.

  ## Highlighting before sign-in

  `useHighlightPermissionFlow` wraps `useHighlights` and guards `apply`. It holds the pending highlight, runs sign-in and/or consent, then applies. `remove` passes through.

  It returns the `useHighlights` result plus `isConfirming`, `confirm()`, `decline()`, and `flowError`. A cancel or decline resolves `noop`. `BibleReader` already wires the prompts. This hook is for a custom highlight UI.

  This needs `auth` on `YouVersionProvider` and the `highlights` permission. With no `auth`, the flow behaves as signed out.

  ## Permissions and tokens

  `useYVAuth()` now reports `grantedPermissions`, `hasPermission()`, `invalidatePermissions()`, and `requestedPermissions`. `grantedPermissions` is `null` (unknown), `[]` (denied), or a list (granted). The grant is read from the OAuth app redirect and cached per user.

  `requestPermissions(permissions)` asks a signed-in user for a grant without sign-out. It resolves a `DataExchangeOutcome` and never throws: `granted`, `cancel`, or `failure` (`not-signed-in` / `not-permitted` / `user-changed` / `in-progress` / `transient`). The grant merges. The consent page returns to your `redirectUri`. If that URI does not match the registered callback, the outcome is `cancel`.

  The cached grant is a hint. A privileged action gates on the pre-flight, not on a cached `true`.

  `getAccessToken(options?)` resolves `{ status: 'ok', token, userId }` or `{ status: 'unavailable', reason: 'signed-out' | 'refresh-failed' }`. It refreshes only near expiry unless you pass `{ force: true }`. It never rejects. `refresh-failed` keeps the session. Highlights writes and `requestPermissions` treat `refresh-failed` as `transient` and do not send the request.

  ## Dependencies

  `@youversion/platform-core` and `@youversion/platform-react-ui` move to 2.6.2. That release supplies controlled highlights, data-exchange primitives, and a fix that reads an empty-body 2xx DELETE as success.

### Patch Changes

- 2902934: Installation IDs are now a random UUID persisted in MMKV, not the device identifier (iOS IDFV / Android `ANDROID_ID`). Kids' apps that ship this SDK must not transmit persistent device IDs under COPPA; this matches the Swift, Kotlin, and React web SDKs. Existing stored installation IDs are left unchanged. `expo-application` is no longer a peer dependency of core. `YouVersionProvider` resolves the installation ID synchronously, so the `fallback` prop is unused.

## 1.1.1

## 1.1.0

### Minor Changes

- 89a4e50: Partners can now request YouVersion Platform permissions at sign-in. `AuthConfig` gains an optional `permissions` field typed by the new exported `AuthPermission` union (`'bibles' | 'highlights' | 'votd' | 'demographics' | 'bible_activity'`), and the PKCE flow appends each requested value to `/auth/authorize` as a repeated `requested_permissions[]` param — deduped and sorted, and omitted entirely when no permissions are configured. Permissions are deliberately kept separate from `scopes`: they are not OIDC scopes, and the auth server silently drops unknown values from `scope`, so requesting one there would grant nothing. This ships the request side only — reading back which permissions the user actually granted arrives in a later release.

## 1.0.0

### Major Changes

- ce283a0: Release 1.0.0 — the first stable release of the YouVersion Platform React Native Expo SDK.

  This is a milestone version bump marking the SDK's official 1.0 launch. There are no breaking API changes from 0.9.1; the major bump signifies the transition to a stable, publicly supported release line.

## 0.9.1

Initial release. Installation id, optional PKCE authentication, and storage adapters for the YouVersion Platform React Native (Expo) SDK.

### Added

- `YouVersionProvider` — installation id plus optional `auth` config (forwarded by the UI provider), and the `useYouVersion` hook
- PKCE OAuth via `useYVAuth`, with auth types `AuthConfig`, `AuthScope`, and `YVUserInfo`
- Token storage in `expo-secure-store`; token expiry and cached user info in MMKV via `mmkvStorage`

**Auth hardening**

- User info drops placeholder and non-`https` avatar URLs (blocked by iOS ATS and Android cleartext defaults anyway), so consumers never receive a broken picture URL
- Canceling sign-in (`access_denied` callback) is treated as a clean cancel rather than an error
- Cached user info is validated with a zod schema on read, so a corrupt or legacy cache entry can't surface wrong-typed fields

### Package surface

- Imports are restricted to the package root via an `exports` map — import everything from `@youversion/platform-react-native-expo-core`. Deep imports (e.g. into `build/`) are not part of the public API.
