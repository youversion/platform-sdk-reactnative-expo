# React Native Expo SDK Composition

Language for the React Native Expo SDK. `BibleReader`, `BibleTextView`, footnote sheets, `BibleCard`, and `VerseOfTheDay` draw native text.

## Language

**React Web SDK Component**:
A component from `@youversion/platform-react-ui` that owns web-first Bible UI behavior and semantics.
_Avoid_: Web component, upstream component

**Expo DOM Component**:
A `'use dom'` wrapper that renders React Web SDK content inside Expo's DOM/WebView runtime on native. Native provider context does not cross the WebView — each wrapper keeps its own web `YouVersionProvider`.
_Avoid_: WebView component, DOM view

**Native Wrapper**:
A React Native component that owns the public API and native presentation. `BibleReader`, `BibleTextView`, footnote sheets, `BibleCard`, and `VerseOfTheDay` draw native text. Pickers, settings, search, and the auth button do not.
_Avoid_: Container, adapter

**Presentation Shell**:
The platform-specific surface that displays reusable content, such as a Radix Popover on web or a NativeSheet on mobile.
_Avoid_: Modal, popup

**Native Sheet**:
The React Native bottom-sheet presentation shell used for mobile interactions that should not use a web popover.
_Avoid_: Modal

**Inactive Sheet Inertness**:
A **Native Sheet** requirement: before a sheet-opening user action, an inactive sheet must not be visible, draggable, touch-blocking, or otherwise in the user's way. Keeping DOM content mounted for WebView pre-warming is acceptable only while this requirement holds.

Implementation note: inactive Gorhom hosts may remain mounted for pre-warming, but their native host is pushed below the visible viewport, with sheet chrome, gestures, pointer events, and accessibility exposure disabled until active.
_Avoid_: Treating a closed sheet host as harmless just because `index={-1}`

**Sheet Surface Parity**:
A **Native Sheet** requirement: when a sheet hosts scripture in a WebView, the sheet chrome (handle, rounded corners, header) and its footer must match the surfaces that WebView paints. The two are rendered by different engines but read as one continuous surface. The native color tokens therefore track the Web SDK's themed surfaces rather than being chosen independently.
_Avoid_: Theming the sheet chrome on its own; treating the footer as the same color as the rest of the sheet

**Native-Owned State**:
State kept outside the Expo DOM runtime so it can coordinate native wrappers, sheets, and multiple DOM components.
_Avoid_: Shared DOM state, WebView state

**Native Action**:
A top-level async function prop passed from React Native into an Expo DOM component across the WebView boundary, for a committed outcome such as a footnote press, not an in-sheet UI toggle.
_Avoid_: Nested action, callback object; bridging DOM-only visibility or animation state

**Picker Selection**:
The committed Bible location chosen from chapter picker content, represented as `book`, `chapter`, and `versionId`.
_Avoid_: Passage id, USFM ref

**Reader Location**:
The last committed Bible location (`book`, `chapter`, `versionId`) a **Native Wrapper** restores on launch for uncontrolled readers. Same shape as **Picker Selection**, but names the persisted snapshot rather than the commit event. Controlled `book` / `chapter` / `versionId` win and are not overwritten by the snapshot. Uncontrolled **BibleCard** persists committed `versionId` in MMKV, separate from this snapshot.
_Avoid_: **Reader Navigation** (the pending-request object); passage state

**Reader Navigation**:
The public pending-request object (`BibleReaderNavigation`) a host creates and passes into `BibleReader`. One object per mounted Reader. `request` queues a chapter jump. `focusReference` queues a chapter jump, scrolls to the verse, and dims the rest of the chapter. A newer call replaces an older one. The Reader consumes it once, including when submitted before mount. Goes through the existing `book` / `chapter` / `versionId` setters, so controlled props still notify the host and uncontrolled readers still persist **Reader Location**.
_Avoid_: Adding methods to **BibleReaderHandle**; new DOM / WebView props; treating this as **Reader Location** (that is the MMKV snapshot)

**Picker Press**:
The user action that requests opening chapter picker presentation from the current Bible location. Defaults to opening the built-in **Chapter Picker Sheet**; overridable via `onChapterPickerPress`.
_Avoid_: Picker selection

**Version Picker Press**:
The user action that requests opening version picker presentation from the current Bible version. Defaults to opening the built-in **Version Picker Sheet**; overridable via `onVersionPickerPress`. The payload contains `versionId` and `languageId`. On **BibleCard**, the flow requires `showVersionPicker` (default false, Web SDK parity).
_Avoid_: Picker press (use **Picker Press** for chapter picker)

**Chapter Picker Sheet**:
A **Native Wrapper** that hosts the **Native Bible Chapter Picker** inside a **Native Sheet** and closes after a successful **Picker Selection**. A rejected selection leaves the sheet open. Public export usable standalone (e.g., with `BibleTextView`).
_Avoid_: Picker modal, chapter popover

**Native Bible Chapter Picker**:
The public React Native book-and-chapter picker. It fetches the selected version's books through the core `fetchBibleContent` client, keeps controller state separate from presentation, and renders search, one-open book expansion, chapter controls, and a pinned order switch with native primitives. The current book starts expanded and highlighted. Search is local: one character is a strict title substring; longer input is typo-tolerant and diacritic-insensitive. The component is presentation-independent; **Chapter Picker Sheet** is only its built-in shell.
_Avoid_: Chapter picker DOM component, native chapter popover

**Traditional Book Order**:
The exact order of books in the selected Bible version's API response. It is the default whenever a **Native Bible Chapter Picker** mounts.
_Avoid_: Canonical order (the SDK does not impose one), API sort

**Alphabetical Book Order**:
The selected Bible version's books sorted by localized display title with a locale-aware collator. Search filters this order without replacing it with fuzzy-match rank.
_Avoid_: Search relevance order

**Intro Chapter**:
The optional informational chapter supplied separately by a book's API payload. It appears as an info control before numbered chapters and retains its API chapter id when selected.
_Avoid_: Chapter zero, book introduction

**Version Picker Sheet**:
A **Native Wrapper** that hosts the **Native Bible Version Picker** inside one **Native Sheet**. The native side passes the current `versionId` in and receives a new `versionId` via `onSelect`. Both panels stay mounted in React Native. The sheet no longer accepts a `dom` prop.
_Avoid_: Version modal, stacked picker sheets, treating the language panel as **DOM-Owned Sheet UI State**

**Version Filter**:
Optional allowlists on core `YouVersionProvider` — `permittedVersionIds`, `excludedVersionIds`, `permittedLanguageTags` — that restrict which Bible versions and languages the SDK may use. Unset permit list = no restriction; `[]` = permit nothing; exclusion wins; language tags are BCP 47. Native stores the lists. `BibleTextView`, `BibleCard`, and `VerseOfTheDay` refuse a version in native code and do not request the passage. Native VOTD chrome and Share apply the same permit, exclude, and language rules to the share payload and header reference. It still does not export a native `isUsableVersion` helper.
_Avoid_: Per-component filter props; a public native `isUsableVersion` helper; renaming to platform-configuration types

**Provider Locale**:
Resolved SDK language code (`useLocale().lng`, e.g. `es-MX` → `es`). Hosts set it on Expo `YouVersionProvider`. Native chrome and scripture errors use native strings. Nothing forwards it into a WebView. It is not Bible `languageId` / `versionId`.
_Avoid_: Putting locale on core `YouVersionContext`; mapping `locale` to a Bible translation; adding `defaultLanguageId` on BibleReader here

**Version Refuse**:
When a persisted or host `versionId` is not permitted, `BibleTextView`, `BibleCard`, and `VerseOfTheDay` show the native unavailable passage and do not request it. Native VOTD Share no-ops and the header reference stays empty. Native does not auto-pick another version, silently fall back to the default version id, or rewrite **Reader Location** / Bible Card version MMKV on refuse. First-open defaults when there is no stored or host id are unchanged.
_Avoid_: Silent 3034 swap; rewriting recents or persisted location on refuse; picker-only refuse while text still renders; sharing a refused version from native chrome

**Native Bible Version Picker**:
The React Native version list and language list. It is not a package export. **Version Picker Sheet** is the public shell. Controller state lives in `use-version-picker.ts`. Both panels stay mounted. Recents come from an on-device store. The language panel is native state. The catalog and each language's version list stay in a process-lifetime memory map keyed by API host and app key (plus language id for versions). A rejected load is dropped so Retry fetches again. This map is not **Bible Content Cache** and does not follow ADR 0020.
_Avoid_: Exporting the picker. Building new picker UI in `dom/bible-version-picker-content.tsx`. That file is deleted. Routing picker catalog traffic through **Bible Content Cache**.

**Version Picker Shell Layout**:
The previous Expo DOM wrapper (`dom/bible-version-picker-content.tsx`). That file is deleted. See **Native Bible Version Picker**.
_Avoid_: Treating this wrapper as the live sheet

**DOM-Owned Sheet UI State**:
UI visibility and animation state that applies only inside one sheet's WebView and must not be lifted to React Native. A **Native Action** round-trip for such state breaks synchronous CSS transitions on first paint. The version picker language panel is not an example of this. That panel is native.
_Avoid_: Shared WebView-only UI state on native. Putting the version picker language panel back behind a bridge prop.

**Sheet Reset Key**:
A serializable number the previous DOM version picker used to remount its WebView tree on each open. The native **Version Picker Sheet** does not pass one.
_Avoid_: Using `openKey` for this (reserve **openKey** for repeat-open while `isOpen` stays true, e.g. footnotes)

**Reader Controls**:
The visible controls around reader content, including chapter navigation, version selection, Search, and settings. On native, those triggers live in the **Native Reader Toolbar**. `showToolbar: false` omits that row and the built-in **Chapter Picker Sheet**, **Version Picker Sheet**, Search sheet, and settings sheet.
_Avoid_: Toolbar when referring to product behavior rather than the Web SDK component name

**Native Reader Toolbar**:
The native Reader chrome on iOS and Android. A chapter capsule holds previous, book and chapter, and next, and grows into leftover space. A separate version capsule sits beside it. Search sits between the version capsule and a More control. More opens Fonts and Settings, and sign in or sign out when auth is on. Previous and next stay in the chapter capsule while a verse is selected. They hide when `showToolbar` is false. There is no avatar. Presses open the existing sheets. Search opens a native sheet. A result tap loads that chapter, scrolls to the verse, and dims the rest of the chapter. Changing books looks up the new name at once. Changing versions drops the last catalog so Next cannot walk it, and covers the last short name with a spinner until the new ones land. Previous can still step back inside the book using the chapter number. A version seen before paints at once. When the short name never arrives, the version button shows Select version, not the id. Change Bible version is the accessibility label, not visible text. Next stays off until that list lands. Chapter and version presses open sheets. They do not retry a settled lookup. At the last chapter of a book it opens chapter 1 of the next book. Previous from chapter 1 opens the last chapter of the previous book and skips intros. Both stay off at the ends of the list. A title with no chapter list still opens the next book on Next. The version press sends `language_tag` as `languageId` (`en`, `es`), matching the Web SDK picker. A custom `onVersionPickerPress` waits until that tag lands, and gets an empty string when the lookup fails. The Web SDK `BibleReader.Toolbar` stays on web only.
_Avoid_: In-WebView toolbar on iOS/Android; a spare Search bar above the WebView

**Compiled Distribution**:
Published packages ship compiled `build/` (`tsc` preserves `'use dom'`). Dev resolves `src/`; `publishConfig` swaps at `pnpm publish`. See [ADR 0011](docs/adr/0011-compiled-distribution.md).
_Avoid_: Source-only, "a compiled build strips the directive"

**Dependency Boundary**:
`@youversion/platform-react-ui` and `@youversion/platform-react-hooks` are `dependencies`. `react-dom` is a `peerDependency` so web-capable consumers do not get a second React. Native modules stay peers.
_Avoid_: Bundled deps, vendored web SDK

**SDK Attribution Header**:
`X-YVP-Sdk: ReactNativeSDK=<version>` on native API calls. `/auth/token`, `/auth/callback`, and the fonts request do not send it yet. Source builds report `{version}-dev`; published builds report `{version}`. See [ADR 0012](docs/adr/0012-sdk-version-stamp-on-publish.md).
_Avoid_: Treating the `-dev` suffix as a bug to remove; a bare `Dev` sentinel; matching `-dev` to detect the channel; a CI-only rewrite invisible from source

**Highlight Scope**:
The chapter a highlights flow is operating on: `versionId` + `book` + `chapter`. Same shape as the web highlights machine (for reuse) and the same Bible-location triple as **Reader Location** — without a user. Per-user isolation for persistent cache is a separate axis at the storage boundary, not part of this type.
_Avoid_: Folding `userId` into this type; Reader Location (restore snapshot for uncontrolled readers, different purpose); cache key (implementation detail)

**Server Colors**:
The verse→color map for a **Highlight Scope**: `Record<number, string>` where keys are verse numbers and values are 6-char hex colors with no `#`. A _derived_ projection of **Cached Highlights** onto the displayed scope — not something we persist. A verse appears at most once: one color at a time, so a recolor replaces rather than accumulates. Range passage ids expand to one entry per verse and colors are normalized to lowercase during projection. Entries whose version, book, or chapter does not match the scope are ignored, so stale data cannot mispaint.
_Avoid_: Persisting this shape (it destroys passage ids — see **Cached Highlights**); highlight colors (ambiguous with UI state), highlightedVerses (Web SDK render prop; often boolean-keyed)

**Cached Highlights**:
The raw core API shape (`Highlight[]`: `version_id` + `passage_id` + `color`) persisted on native per `userId` + **Highlight Scope**. Passage ids may be verse ranges (`JHN.3.16-18`), so this is the only shape that can feed the web reader's controlled `highlights` prop on a cold start and that supports passage-id-targeted deletes. Reads are synchronous and validated; a valid empty array is a real snapshot (“none”), not a cache miss, and any corrupt or legacy payload reads as a miss. What the reader paints, not raw server truth: a **Queued Write** is folded in, which is what lets an unsent highlight survive a relaunch before anything touches the network. MMKV is written queue first, cache second; mount re-applies the queue over the cache.
_Avoid_: Flattening to **Server Colors** before writing; treating an empty array as a miss; merging unsent writes into it

**Highlights Refresh**:
A GET that updates **Cached Highlights** for the current **Highlight Scope**. Same operation whether triggered by mount, a scope change, the app returning to `active`, or a host calling `refresh`. Overlapping calls coalesce onto one in-flight request. It asks the server again; it does not promise the server returns every highlight the user has elsewhere. The GET mounts only when the app **requested** the `highlights` permission on its auth config — not when a grant is known.
_Avoid_: Revalidation, refetch, sync; treating a refresh as proof of cross-app completeness; gating the fetch on `hasPermission('highlights')`

**Reconcile Entry**:
A write the server has accepted, held in memory until a fetch agrees with it. Without it a read replica one step behind repaints a highlight that was just deleted ("vapor"); the color-aware retirement rule is in [ADR 0013](docs/adr/0013-native-highlights-optimistic-layer.md) and reads like a bug in both directions. In memory only — persisting it would make the drain re-send a write the server already has.
_Avoid_: Highlight Overlay (the separate optimistic layer this replaced — **Cached Highlights** now hold the paint), ownership token / write intent (retired with it; a settling write finds its entries by value)

**Controlled Highlights Latch**:
The **Native Wrapper** always supplying a `highlights` array to its **Expo DOM Component**, never `undefined`. The native reader, `BibleTextView`, `BibleCard`, and `VerseOfTheDay` paint highlights themselves and do not pass this array into a WebView. The Web SDK reader decides at first mount whether its highlight slice is controlled, and only the controlled branch makes no network calls, keeps no local store, and exposes no auth surface. So the array's _presence on the mount render_ is the guarantee, and `[]` is a legitimate value meaning "controlled, nothing highlighted". Missing it on that first render is what hands the WebView back the ability to write highlights with the token native gave it; dropping it later only un-paints, because the SDK reads `highlights ?? []` after the latch is set. Both are bugs — the first is unrecoverable and silent, which is why the DOM wrapper coerces a non-array to `[]` rather than trusting the type alone.
_Avoid_: Treating an empty highlights array as "nothing to pass"; a conditional or optional `highlights` prop; "controlled mode" alone (names the Web SDK's state, not our obligation)

**Verse Selection**:
The serializable payload the reader emits on every selection change, cleared selections included (`verses: []`). The native reader builds this payload in React Native. Carries the **Highlight Scope** triple plus `verses`, per-verse `passageIds`, a localized `reference` for display, and `shareData`. This payload raises the **Verse Action Sheet**. **Selection Clear Signal** is the only way native dismisses one.
_Avoid_: Verse press, tap event; keying off the payload's location fields when `verses` is empty (a clear from navigation carries the _destination_)

**Selection Clear Signal**:
A serializable counter the **Native Wrapper** increments to clear the reader's current **Verse Selection** from outside the chapter text. Mount value is the baseline, so mounting never clears. Same nonce idiom as **Sheet Reset Key** and `openKey`, and for the same reason: an imperative ref handle cannot cross the DOM bridge.
_Avoid_: `ref.clearSelection()`; a boolean "is selected" prop; **Sheet Reset Key** (that remounts a picker tree; this one clears a selection)

**Verse Action Sheet**:
The **Native Sheet** the reader raises over a live **Verse Selection**: the localized reference, then one horizontally scrolling action row in the host's order. Copy and Share sit in that row; the **Verse Action Swatches** join them when `auth` is configured on `YouVersionProvider` — a missing config omits swatches, not the sheet, and there is no sign-in to offer so a color tap would no-op. It replaces the Web SDK's in-WebView verse action **Presentation Shell** on iOS and Android, matching what Swift and Kotlin present. Alone among our sheets it is **non-modal**. It has no backdrop, because a backdrop intercepts the second verse tap that extends a selection. The cost is that backdrop-tap-to-dismiss does not exist. The compensation is an upward drop shadow on every themed **Native Sheet**. It is internal, not exported: the reader owns it. A host orders the row and adds **Custom Verse Actions** through `verseActions`; a host building its own action UI has **Verse Selection** plus `useHighlights`. Every exit from it increments the **Selection Clear Signal**, so the selection and the sheet cannot disagree about whether one exists. It yields to the sign-in and consent sheets — displacement would close it and clear the selection a **Pending Highlight** is waiting on. See [ADR 0017](docs/adr/0017-native-verse-action-sheet.md).
_Avoid_: Verse popover, verse menu; "tap outside to dismiss" (there is nothing outside to tap); giving another sheet `modal={false}` for looks; treating the highlight swatches as always present

**Custom Verse Action**:
A host-defined button in the **Verse Action Sheet** row: an `id`, a localized `label`, an `icon` drawn in the sheet's foreground, and `onPress`. It receives the **Verse Selection** as sorted, contiguous-merged ranges after the sheet closes and the selection clears. A duplicate `id` keeps the first entry. Built-ins are named by string (`'highlight'`, `'save'`, `'copy'`, `'share'`) in the same list. Save opens the reader's note composer for that passage. Hosts omit it by leaving `'save'` out of `verseActions`.
_Avoid_: Verse menu item; calling `onPress` before the sheet closes; crashing on a duplicate `id` (Swift traps; we warn)

**Verse Indicator**:
A host-styled marker on a printed verse number in `BibleTextView`, with its own tap. `BibleReader` has no host hook: its markers are reserved for built-in Notes, matching Swift and Kotlin. The host resolves a style per verse; `null` keeps the plain number. Only a verse with a printed number can carry one, so hidden verse numbers mean no indicators. A marker tap goes to `onVerseIndicatorPress` and never selects the verse; the rest of the verse still selects. The marker draws over a highlight. Its tap target is an invisible square centered on the marker, 44pt by default, because `hitSlop` did not catch taps on iOS. The marker does not grow. Every `Passage` layer draws the same padded text, so the selection underline and highlight fills keep their line breaks.
_Avoid_: Note dot, badge (names a feature, not the hook); a `BibleReader` indicator prop (Notes owns reader markers); padding the marker only in the text layer (the ghost layers would break lines differently)

**Note Indicator**:
A **Verse Indicator** the SDK draws for the signed-in user's saved notes, in `BibleReader` and in `BibleTextView` when the host passes `onNoteIndicatorPress`. It needs `read_notes`. The SDK loads every page of the chapter's notes for the current version; single verses, ranges, and gapped (`+`) passages each mark the verses they cover. Blue on a plain verse, a translucent neutral over a highlight. A refresh keeps the last good list; a new chapter, version, or account starts empty, and lost read access clears it. A note write raises `onNotesChanged`, which reloads the markers and re-fetches highlights. In the reader a tap opens the note composer with that verse's saved notes, newest first. Tapping a card loads that note into the composer to edit, as in Swift; Cancel returns the composer to a new note. Swiping a card deletes it. Both need `write_notes`.
_Avoid_: Bookmark (a different feature); loading only the first page; a second sheet for editing (the composer edits in place)

**Verse Action Swatches**:
The highlight circles in a **Verse Action Sheet**. Absent when `auth` is unconfigured — the sheet still opens, with Copy and Share only. A pure function projects them from the current **Verse Selection** and its **Server Colors**. They render as one tile in the sheet's single horizontally scrolling action row alongside Copy, Share, and **Custom Verse Actions** — not in a separate scroll. Within that tile, _remove_ circles come first for every palette color present on **any** selected verse, then _apply_ circles for each palette color offered in the current state, left to right. The ANY rule is ported verbatim from the Web SDK popover, and it matches what Swift and Kotlin filter on. A color covering some but not all of the selection therefore appears as both remove and apply circles, which is intended: remove clears it, and apply extends it across the whole selection. Apply is palette-only; a valid non-palette hex already on the account still earns a remove circle.
_Avoid_: Re-deriving the rule from the sheet's UI; an ALL rule (a color on one verse of three still earns a remove circle); counting colors the palette does not contain; showing swatches with no `auth` (a tap would no-op)

**Highlight Write Outcome**:
What an `apply` or `remove` resolves to: `ok` with the verses that landed, `queued` with the verses parked as **Queued Writes**, `noop` when there was nothing to write, or `error` carrying a `reason` (`not-signed-in` / `auth` / `invalid` / `transient`), a diagnostic `message`, and both `failedVerses` (reverted) and `succeededVerses` (landed — non-empty means a partial batch). The only channel a write failure reports on; the hook's `error` state is for fetches alone, so a failed write can never evict a fetch error that is still true. `queued` is a point-in-time signal at the tap, not a standing state — nothing in the API reports on a **Queued Write** afterwards.
_Avoid_: Branching on `message` (generic outside development builds); routing write failures through the hook's `error`; a separate `partial` status (the two verse arrays already say it); reading `ok` as "saved" and `queued` as a failure (both mean the paint stays)

**Access Token Result**:
What `getAccessToken()` resolves to — the only accessor that can tell a refresh that worked from one that did not. Either `ok` with the `token` and the `userId` that owns it, or `unavailable` with a `reason`. The two reasons are different situations: `signed-out` means there is no session; `refresh-failed` means the session is intact and only the token endpoint is unreachable. Without `{ force: true }`, `ok` may be an unexpired leftover. With `force: true`, `ok` means minted on this call. Non-force callers are single-flight by promise — do not put the join back to a boolean flag; the app foregrounding starts a refresh, and a tap a moment later would read the stale token and 401. The `userId` is read in the same synchronous block as the token; `userInfo` through a render lags it.
_Avoid_: Collapsing `refresh-failed` into `signed-out`; treating an unforced `ok` token as freshly minted; reading the owner from `userInfo` alongside a token from here; a boolean in-flight flag (it cannot join)

**Granted Permissions**:
What the user actually granted at sign-in, read off the OAuth **app redirect** and cached per user. A three-state signal, not a list: `null` = no `granted_permissions` key at all, so nothing was requested and nothing is known; `[]` = requested and **denied**; populated = granted. Requesting a permission (`AuthConfig.permissions`) is a separate thing from being granted it. Values the SDK does not recognize are kept verbatim rather than narrowed to the known permission union.
_Avoid_: Scopes (permissions travel as `requested_permissions[]`, never in `scope`); collapsing `[]` into `null` (it erases "the user said no"); "requested permissions" when you mean the grant

**Granted Scopes**:
The OAuth `scope` string from the token response, split on spaces and cached per user. `null` means the response omitted `scope`. An empty list means it sent an empty scope. A refresh that omits `scope` leaves the list in place. `signIn({ scopes })` merges those scopes with `auth.scopes` for that attempt. This is not **Granted Permissions**.
_Avoid_: Putting `read_notes` or `write_notes` in `auth.permissions`; treating a missing `scope` on refresh as a revocation

**Data Exchange**:
YouVersion's just-in-time permission grant: a signed-in user grants a permission on the spot through a hosted consent page, without signing out. Mint a short-lived token, run the consent page in an auth session, parse the return, and **merge** the result into **Granted Permissions**. Resolves to a granted / cancel / failure outcome and never throws. The consent page returns to the app's `redirectUri` — the same callback URL sign-in uses, because an app key has exactly one — see [ADR 0015](docs/adr/0015-data-exchange-return-scheme.md).
_Avoid_: Treating the return URL as a separate, SDK-owned thing from the app's OAuth `redirectUri`; replacing the cached grant with what one consent reported; "re-authenticating" (the user never signs out)

**Permission Flow**:
The two-branch journey guarding a highlight `apply`: not signed in → sign-in → re-check → apply (or fall through to consent); signed in without the permission → confirmation → **Data Exchange** → apply on grant. The branch point is a pre-flight **Granted Permissions** read after a token refresh, never a write's 401/403 — a `reason: 'auth'` write is the corrective path for a stale cache and re-prompts exactly once. State is a pure hand-rolled reducer (`permission-flow.ts`); events invalid for the current step are no-ops, which is what stops a late browser return from resurrecting a discarded intent. Guards `apply` only; `remove` passes through. Offline with no grant produces no **Queued Write** — the mint fails and the **Pending Highlight** is discarded.
_Avoid_: Branching on a write failure first (burns a round-trip before every first highlight); re-prompting in a loop; running `remove` through the flow; `xstate` (Swift's equivalent is ~60 lines of view-model state)

**Pending Highlight**:
The in-memory `{ color, verses, scope }` a **Permission Flow** stashes when the user taps a color before they can write, and applies when sign-in or consent succeeds. Lives only inside reducer state — `openAuthSessionAsync` returns to the same live process, so web's `sessionStorage` stash and TTL solve a problem native does not have. Discarded cleanly on every cancel, decline, failure, or scope change. Its `scope` is the passage the intent was formed in and governs it: verse numbers replayed into another chapter would paint text the user never selected, so anything resumed after an await is checked against the scope it was claimed under.
_Avoid_: Persisting it (a **Queued Write** is the persisted thing, and it is a different thing); keeping it across a scope change (the user has left the passage); reading the current **Highlight Scope** at replay time instead of the claimed one; treating a discard as an error

**Queued Write**:
One verse's unsent write, persisted per `userId` + **Highlight Scope**, written before the request goes out. Two sides: `local` is where the user wants the verse (a hex color, or `null` for none) and `server` is where the server had it before the user started editing, kept so a rejected write can be put back exactly — offline, and after a relaunch. Desired state, not an operation: a second tap overwrites `local` rather than appending, `server` survives that overwrite, and an entry whose two sides agree asks for nothing and is dropped. Retired when the server accepts or refuses it, never on a failure to reach it. Wins over disagreeing server truth (`Highlight` carries no id or timestamp). A write superseded before it is sent is dropped rather than sent and overwritten.
_Avoid_: **Pending Highlight** (an in-memory permission-flow intent, discarded rather than persisted); a write log or op journal; "offline write" (a 5xx from a reachable server parks here too)

**Highlight Write Queue**:
The durable store of **Queued Writes** and the drain over them, owned by core's `YouVersionProvider` rather than any one `useHighlights`. Connectivity is a trigger, never a gate. Unbounded — no size cap, no TTL, no attempt budget — with a single drop path: a 401/403 that survives a forced token refresh and one retry. Purged on sign-out. See [ADR 0018](docs/adr/0018-highlight-write-queue.md).
_Avoid_: Offline queue (5xx entries park here too); a per-scope or per-hook queue; gating a drain attempt on the connectivity answer; treating a stuck entry as something the SDK will eventually clean up

**Bible Content**:
A response body from the `/v1/bibles/{versionId}` subtree — the version itself, its books, chapters, verses and passages. Public per app key, not per user, so it is never purged on sign-out. The `/v1/bibles` list and verse of the day are not Bible Content.
_Avoid_: Chapter cache (the version and books count too); user data

**Bible Content Cache**:
The SDK-owned store of **Bible Content** that lets a reader mount without a network call while each entry's **Content Lifetime** is unexpired. Two tiers: a per-**Expo DOM Component** memory tier that dies with its WebView, and a native tier that survives WebView and app restarts. The native tier is the tier that matters — the memory tier only dedupes within one WebView's life. Mirrors the Swift and Kotlin SDKs' memory and disk caches; there is no downloads tier.
_Avoid_: Offline Bibles / downloads (a user-owned, non-expiring thing this SDK does not have); HTTP cache (the WebView's own cache is not consulted); persisting the memory tier

**Content Lifetime**:
How long a **Bible Content** entry may be served without asking the server, taken from the response's `Cache-Control: max-age` less its `Age`, clamped at zero. A response with no usable `max-age` lives seven days. A response carrying `no-cache` or `no-store` never enters the native tier. `Expires` and `Date` are ignored. Same rules as Swift and Kotlin.
_Avoid_: TTL (implies SDK-chosen); freshness (implies stale-while-revalidate — there is none)

**Content Expiry**:
What happens when a **Bible Content Cache** entry is read past its **Content Lifetime**: the entry is deleted and the read misses, so the caller refetches and waits. Nothing stale is ever shown.
_Avoid_: Revalidation; stale-while-revalidate; background refresh

**Content Sweep**:
The pass over the whole native **Bible Content Cache** that deletes every entry past its **Content Lifetime**. Runs once per core `YouVersionProvider` mount, without waiting for auth or connectivity, and never blocks a render. Reclaims space for entries no reader will ask for again; **Content Expiry** already guarantees correctness without it.
_Avoid_: Cache invalidation (nothing outside the lifetime rule triggers it); permission eviction (a separate, not-yet-built pass)

**Bible Content Client**:
The native-side owner of every **Bible Content** request. Composes the request headers from core's own configuration (app key, installation id, SDK stamp), reads the native **Bible Content Cache** first, fetches on a miss, stores the response by its **Content Lifetime**, and returns the status, body and content type. It is the piece that survives a native-only SDK unchanged; it never depends on anything a WebView sent.
_Avoid_: Forwarding headers from the WebView (native is authoritative); `BibleClient` from platform-core (it hides response headers, so it cannot see `Cache-Control`)

**Content Read-Through**:
The interception of the Web SDK's `fetch` inside an **Expo DOM Component** that hands an eligible request's URL to the **Bible Content Client** through one **Native Action** and rebuilds a `Response` from what comes back. The WebView never performs an eligible request itself. The Web SDK and its query cache are unaware of it. Throwaway by design: it exists only while content renders in a WebView. See [ADR 0020](docs/adr/0020-bible-content-cache-below-fetch.md).
_Avoid_: Query persistence (the Web SDK's query client is private and its persister has no per-entry lifetime); a WebView-side network fallback; read/write cache actions (the bridge carries requests, not cache entries)

**Text direction**:
The reading direction of a Bible version, `ltr` or `rtl`, from `text_direction` on `/v1/bibles/{id}/index`. It controls the native reader's scripture and its footnote sheets, not SDK chrome. A letter vote over the text stands in while the index loads or when it fails. It belongs to the version, not the language: `ur` is `rtl`, but version 1887 is `ltr`. Under RTL, `textAlign` is start-relative on iOS and Android, so `left` is the start edge in both directions. RN Android ignores `writingDirection` and follows the first strong letter, so each Android paragraph opens with an invisible direction mark. See [ADR 0023](docs/adr/0023-version-text-direction-source-of-truth.md).
_Avoid_: Deriving it from the language; treating the vote as the answer when the index has one; a physical `right` for RTL start alignment

**Search**:
`createSearchApi` wraps `@youversion/platform-core` `SearchClient` the way highlights wraps `HighlightsClient`. Public operations on `useSearch`: `suggestedQueries`, `trendingQueries`, `verses`, `images`, `topics`. `images` calls `SearchClient.searchImages` on `GET /v1/search-images`. `SearchImagesParams` is `query` and `bibleId` from verse search, plus `SearchImagesOptions` (`pageSize`, `pageToken`). `YouVersionImageSearchResults` aliases `SearchImagesResponse`. Repeat the same `query`, `bibleId`, and `pageSize`, and pass the previous `nextPageToken`. Only a `null` token stops paging. An empty string token is kept. Image `id` values stay opaque and pass unchanged to Images `get`. The SDK does not store the query or rebuild a page. Thrown client errors become RN `Result` (`auth` / `not-found` / `transient` / `invalid-parameter`). `not-found` is an HTTP 404. A 400, and any other 4xx except 401, 403, 404, 408, and 429, is `invalid-parameter` and includes `status`. Input rejected before the request is `invalid-parameter` with no `status`. 408 and 429 stay `transient`. `useUnifiedSearch` reads one verse, topic, and image snapshot from `GET /v1/search-unified` and returns `{ data, loading, error, refetch }`. Its `error` uses those same kinds. Video search (`useSearch().videos`) treats HTTP 424 as `transient` and keeps `status` and `message`. Other search calls do not. `fields` may be `verses`, `topics`, or `images`. `YouVersionImageSearchResult` aliases `SearchImageHit` (`{ id, passageId }`). A snapshot stays with the app key, API host, and installation id that loaded it. Types alias the shared Search DTOs (`id` is a passage id on verse hits; query lists are `{ queries }`). The wrapper stays internal. Search is a normal JSON API, not **Bible Content Cache** / [ADR 0020](docs/adr/0020-bible-content-cache-below-fetch.md).
_Avoid_: Exporting the HTTP wrapper; treating Search as Bible Content; a parallel Search HTTP client or DTO layer

**Images**:
`createImagesApi` wraps `@youversion/platform-core` `ImagesClient` the way highlights wraps `HighlightsClient`. Public operations: `list`, `get`. Requests go to `/v1/images`. `YouVersionImage` aliases `VerseImage` (`image_url`, `passage_id`, and a `Collection`). Thrown client errors become RN `Result` (`auth` / `not-found` / `transient` / `invalid-parameter`). `not-found` is an HTTP 404. A 400, and any other 4xx except 401, 403, 404, 408, and 429, is `invalid-parameter` and includes `status`. Input rejected before the request is `invalid-parameter` with no `status`. 408 and 429 stay `transient`. The wrapper stays internal. Images are a normal JSON API, not **Bible Content Cache**.
_Avoid_: Exporting the HTTP wrapper; treating Images as Bible Content; a parallel Images HTTP client or DTO layer

**Audio Bibles**:
`createAudioBiblesApi` wraps `@youversion/platform-core` `AudioBiblesClient` on `/v1/audio-bibles`. `useAudioBibles` exposes `list`, `get`, `getIndex`, `getBooks`, `getBook`, `getChapters`, and `getChapter` on the Audio Bibles catalog and nested routes. Catalog and playback work signed out with the app key. When auth is configured, `useAudioBibles` awaits `getAccessToken` on the send path and sends `Authorization: Bearer` for request telemetry only when the result is `ok`; it omits the header when the token is unavailable. Playback is not required to read audio. Recording ids and page tokens are opaque — pass them back unchanged from the listing that returned them. `stable_id` is the durable recording key for catalog filters; use the listing's `id` for playback routes. Reader saves an explicit narrator choice as that `stable_id` in app-local storage and restores it on the next catalog load when the recording is available; automatic selection and fallback leave the saved choice unchanged. A later pick whose recording has no `stable_id` stays in the current session without replacing the saved choice. `list` accepts `bible_id`, `language_ranges` (normalized to `language_ranges[]`), `page_size` (1–99), and `page_token`. HTTP 204 on the catalog maps to an empty page. `getChapter` returns `{ ok: true, value: null }` when the chapter route responds with HTTP 404, including when no playable audio exists for that chapter. Other routes map HTTP 404 to `{ kind: 'not-found' }`. Thrown client errors otherwise become the same four-kind RN `Result` as Images (`auth` / `not-found` / `transient` / `invalid-parameter`). `getChapters` returns index chapters (`BibleChapter`); `getChapter` returns playable payload (`AudioBibleChapter`) or `null`. `AudioBiblesClient` and `createAudioBiblesApi` stay off the package barrel.
_Avoid_: Exporting `AudioBiblesClient` or the factory; treating a chapter 404 as `not-found` in app UI when the hook intentionally returns `null`; editing locale JSON for BibleCard audio copy (platform-localization)

**Verse of the Day**:
`useVerseOfTheDay` reads the public curated calendar through `@youversion/platform-core` `BibleClient`. `get(day, options?)` calls `getVOTD` at `GET /v1/verse-of-the-days/{day}`. `list(options?)` calls `getAllVOTDs` at `GET /v1/verse-of-the-days`. `YouVersionVerseOfTheDay` aliases `VOTDResponse` (`day`, `passage_id`, `image_id` as `string | null`), not the input type `VOTD`. `YouVersionVerseOfTheDayPage` aliases `Collection` of that day. `languageRanges` maps to repeated `language_ranges` parameters. Omitted ranges add no query. The shared client validates a day as an integer from 1 to 366, rejects an empty range list before the request, and sets a missing image to `null` while keeping `day` and `passage_id`. `list` takes no page token, even though the collection includes `next_page_token`. A string `image_id` passes unchanged to `useImages().get`. Thrown client errors become the same four-kind RN `Result` as Images, through this module's own adapter. `createVerseOfTheDayApi`, `ApiClient`, and `BibleClient` stay off the package barrel. Verse of the day is a normal JSON API, not **Bible Content Cache**. Native `VerseOfTheDay` still loads `passage_id` with the current one-argument `getVOTD(day)` call.
_Avoid_: Exporting the factory; treating Verse of the Day as Bible Content; rendering, downloading, or caching the image; a `useVerseOfTheDay` stub on UI `defaultHookOverrides`; aliasing the input `VOTD` type

**Search Sheet**:
The native Reader Search UI. Internal, like **BibleVerseActionSheet** — not on the package namespace. The Search icon lives on the **Native Reader Toolbar**. Suggestions and trending use the active Bible version `language_tag`, or `*` when that tag is missing — not the app UI locale. A result tap dismisses the sheet and uses **Reader Navigation** to load that chapter, scroll to the verse, and dim the rest of the chapter.
_Avoid_: WebView Search; a second chrome row above the WebView; exporting the sheet; using Provider Locale for Search language ranges
