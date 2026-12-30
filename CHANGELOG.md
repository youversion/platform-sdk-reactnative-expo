# Changelog

All notable changes to the YouVersion Platform React Native (Expo) SDK.

`@youversion/platform-react-native-expo-core` and
`@youversion/platform-react-native-expo-ui` are a `fixed` group in `.changeset/config.json`,
so they share a version number and release together. Each entry below notes which packages
it affected.

Generated from the per-package changelogs by `scripts/build-root-changelog.mjs`. Edit those,
or the changeset, rather than this file.

## 2.9.0

### Minor Changes

- _(@youversion/platform-react-native-expo-core)_ 03b347b: Browse licensed videos one page at a time with `useVideos().list()` without a search term or publisher. Filter by organization, playlist, language, or runtime. Typed `UseVideosResult` overrides now need a `list` method alongside `get`.

- _(@youversion/platform-react-native-expo-ui)_ f398c29: BibleReader marks the verse being narrated with a bar in the leading margin when audio plays in drawer mode (YPE-7191).

  On iOS, a reader with `toolbarPlacement="bottom"` leaves less blank space after the last verse of a chapter.

### Patch Changes

- _(all packages)_ 1713c20: chore: tidy internal error conversion, SDK log prefixes, and lint tooling (YPE-6554).

- _(@youversion/platform-react-native-expo-core)_ 78c9df7: `useSearch().videos` treats HTTP 424 as `transient` and keeps the status and message. The service is asking the app to try again. The query is still valid.

- _(all packages)_ 49450be: Latest callback and value refs that are safe to publish during render now do so, instead of in a follow-up effect (YPE-7110). Auth bootstrap and the highlight queue drain still update their refs after commit, so a suspended render cannot send work to a host the tree never committed. `useHighlights` comments and write-error paths are easier to read (YPE-6552).

- _(@youversion/platform-react-native-expo-ui)_ 4afdcbc: On Android, the system Back button now closes the open sheet instead of leaving the app. A sheet that can only be closed with its own buttons stays open, and Back in the note editor still returns to the previous view.

- _(@youversion/platform-react-native-expo-ui)_ d2501ba: On Android, highlight and selection backdrops in the native passage now stop at the last word of a wrapped line instead of running over its trailing space, in left-to-right and right-to-left text. A right-to-left last line that ends in a space keeps both edges of the words.

- _(@youversion/platform-react-native-expo-ui)_ 973d937: Fix a dark band along the bottom of the screen on iOS caused by closed native sheets casting shadows.

- _(@youversion/platform-react-native-expo-ui)_ cc93334: Keep the Bible Reader toolbar behind modal sheets so tapping over it dismisses the sheet instead of activating a toolbar button.

- _(@youversion/platform-react-native-expo-ui)_ 9abeac9: Highlights in the native reader, `BibleTextView`, and the cards now draw like Swift: one rounded shape per color that runs across lines and paragraphs with no gaps, stops before the next verse number, and puts its straight edge at the margin, on the right in RTL. Android scripture text now breaks lines greedily, as on iOS, so some Android lines wrap differently.

- _(@youversion/platform-react-native-expo-ui)_ 697e9e0: Sync localization from platform-localization (85b8208): update 27 keys in af, hu, ig.

- _(@youversion/platform-react-native-expo-ui)_ a4d3d91: Sync localization from platform-localization (ed1baac): update 4 keys in ru, tr, uk, vi.

- _(@youversion/platform-react-native-expo-ui)_ 5b30ea5: Keep sibling Selah lines separate, enlarge intro ending titles, show intro blank lines, and indent pi paragraphs like pi1 (YPE-7173, YPE-7179, YPE-7182, YPE-7185). A Selah that runs over a verse boundary keeps each part with its own verse.

- _(@youversion/platform-react-native-expo-ui)_ c395233: Fix native reader focus landing on the previous verse when a verse starts with a space before its words (YPE-6544).

- _(@youversion/platform-react-native-expo-ui)_ 6f266a0: chore: remove unused internal primitives and test-only DOM picker helpers (YPE-6445).

- _(@youversion/platform-react-native-expo-ui)_ 949c546: perf: share one highlight ghost per scripture block, clipping only lines that need a sample offset (YPE-6540).

- _(@youversion/platform-react-native-expo-ui)_ 752b99b: Render italic scripture markers in Inter instead of upright text (YPE-6773).

- _(@youversion/platform-react-native-expo-ui)_ 39809b8: Give saved Reader notes a dedicated Edit view inside the notes sheet, with Cancel and Save actions, and a list-only saved-notes view when opening a note marker.

- _(@youversion/platform-react-native-expo-ui)_ 1e6a960: Close a Bible Card or Verse of the Day footnote on the same render as a passage change, and drop deleted reader notes when the chapter changes (YPE-7109).

- _(@youversion/platform-react-native-expo-ui)_ e194269: Remember the Reader's explicitly chosen Audio Bible recording across relaunch when that recording is still available (YPE-7142).

- _(@youversion/platform-react-native-expo-ui)_ c387d08: Move BibleReader Search into the More menu when the audio Play button crowds a narrow phone toolbar (YPE-7148).

- _(@youversion/platform-react-native-expo-ui)_ 9f97e8d: BibleReader can open chapter audio in a bottom drawer over the text, and Play stays in place while the next chapter's audio is still being checked. `toolbarPlacement="bottom"` moves Play and the chapter and version pickers to a bottom bar (YPE-7190).

## 2.8.0

### Minor Changes

- _(@youversion/platform-react-native-expo-ui)_ b038349: Expose `useChapterNotes` so custom readers can load and refresh the signed-in user's notes for a chapter without mounting `BibleReader`.

- _(@youversion/platform-react-native-expo-ui)_ ef53ac1: Add Reader Lyrics. Play opens the spoken verse and starts audio. Back leaves Lyrics and stops playback. Play shows whenever the chapter has audio; pass `audioBibleSelection={() => []}` to hide it.

### Patch Changes

- _(@youversion/platform-react-native-expo-ui)_ 64b5cfc: Match the Reader Lyrics collapsed drawer play control to the React SDK: orange progress color, play glyph when paused, and equalizer bars while playing.

- _(@youversion/platform-react-native-expo-ui)_ 08b22b1: Sync localization from platform-localization (702c6eb): update 3 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ 6509617: Sync localization from platform-localization (de1e043): update 871 keys in af, ar, cs, cy, de, es, fi, fr, hu, ig, it, ja, ko, nl, no, pt, ro, ru, sr, sv, tr, uk, vi, zh.

- _(@youversion/platform-react-native-expo-ui)_ 5635a61: Delete unused Expo DOM scripture modules and DOM-only lib helpers, including the UI sdk-version re-export and the DOM font codec. No public API change.

- _(@youversion/platform-react-native-expo-ui)_ fa61b97: Version and chapter pickers follow their props without copying those props into state from an effect, so a pick in progress is not replaced a render later.

- _(@youversion/platform-react-native-expo-ui)_ c8136c0: Notes save-error and discard alerts fire once, including in development. Switching account or chapter still drops an open edit, and a swipe on a saved note no longer stays open after the list hides.

## 2.7.0

### Minor Changes

- _(@youversion/platform-react-native-expo-core)_ e0f0790: Add `useAudioBibles` for Audio Bible catalog and playable chapter reads (YPE-6942).

- _(@youversion/platform-react-native-expo-ui)_ e0f0790: Add opt-in BibleCard play/pause and clip progress (YPE-6945). `expo-audio` is a required peer dependency of the UI package (no longer optional in `peerDependenciesMeta`); add it and the config plugin when upgrading.

### Patch Changes

- _(@youversion/platform-react-native-expo-ui)_ a790206: Sync localization from platform-localization (86791d5): update 1 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ e2dc78f: Sync localization from platform-localization (ebee568): update 1 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ c97f187: Sync localization from platform-localization (f193780): update 2 keys in en.

## 2.6.0

### Minor Changes

- _(@youversion/platform-react-native-expo-core)_ d0eeb16: Sign in with the `read_notes` and `write_notes` scopes, then list, read, create, update, and delete your notes with `useNotes`.

  A list page skips notes the SDK cannot read and keeps the rest of the page and its `next_page_token`. A note with an unreadable `passage` is kept without its passage.

  If your app sets version filters directly on `YouVersionPlatformConfiguration` from `@youversion/platform-core`, notes calls that name a Bible version check those filters first. They reject a blocked version before sending the request. Filters passed to `YouVersionProvider` do not affect notes.

- _(@youversion/platform-react-native-expo-core)_ d0eeb16: `signIn` accepts extra OAuth scopes and merges them with the scopes already configured. Every `signIn` also requests `read_notes` and `write_notes` (including Reader and host sign-in). Defaults include those scopes. `useYVAuth()` exposes `grantedScopes` and `invalidateGrantedScopes` (used after a notes 401/403).

- _(all packages)_ d0eeb16: `BibleReader` marks verses that carry the signed-in user's notes (needs `read_notes`). Tap a marker to open the note composer with a Previously Saved list of every note on that verse. `BibleTextView` takes `onNoteIndicatorPress` to draw the same markers and receive the tapped verse with its notes. Core exports `onNotesChanged`, raised after a `useNotes` create, update, or delete; `useHighlights` re-fetches on it so a colored note repaints its highlight.

- _(@youversion/platform-react-native-expo-ui)_ d0eeb16: `BibleReader` lets the signed-in user edit and delete saved notes from the Previously Saved list. Tapping a saved note loads its text, visibility, and color into the composer, and Cancel returns the composer to a new note. Save stays disabled until a field changes, and it sends only the changed fields; removing the color clears it. Swipe a saved note to reveal Delete, which asks for confirmation first. Both need `write_notes` and ask to sign in when it is missing. A successful change reloads the notes, markers, and chapter highlights. With the keyboard up, the note sheets keep Save in reach: the note field and saved list shrink, and the sheet scrolls when it still does not fit.

- _(@youversion/platform-react-native-expo-ui)_ d0eeb16: The Reader's verse action sheet shows a round badge on Save with the number of saved notes on the selected verses. A note across several selected verses counts once. Counts above 99 read `99+`, and Save's screen reader label includes the count.

- _(@youversion/platform-react-native-expo-ui)_ d0eeb16: `BibleReader` takes `verseActions` to order, omit, or add buttons on the verse action sheet. A custom action has its own label and icon, and it receives the selected verses as merged ranges after the sheet closes. `BibleTextView` takes `verseIndicatorStyle` and `onVerseIndicatorPress` to put a tappable marker on a verse number. Without `verseActions`, the reader works as before except verse numbers use the theme's `mutedForeground` (Figma Reader spec) instead of ink at 50% opacity, and the verse action sheet scrolls highlight swatches, Copy, and Share together in one row.

- _(@youversion/platform-react-native-expo-ui)_ d0eeb16: The verse action sheet includes Save. It opens a composer for the selected passage, including a passage with gaps. Leave `'save'` out of `verseActions` to omit it.

### Patch Changes

- _(@youversion/platform-react-native-expo-core)_ 2dcd414: Share one in-flight Bible content request per path, so overlapping reads of the same version do not hit the network twice before the response is stored.

- _(all packages)_ d0eeb16: Update `@youversion/platform-core` and `@youversion/platform-react-ui` to 3.2.0. `useNotes().create` now accepts empty `content` when the note has a `passage`, so Save on a selection with no text sends the passage without note text. The Platform API does not accept that yet: it returns HTTP 400 until a server fix ships, and the composer shows its generic error.

- _(@youversion/platform-react-native-expo-ui)_ d0eeb16: Require `@gorhom/bottom-sheet` 5.2.14 or later. In 5.2.13, dragging a sheet while the keyboard is open crashes the app. The update is JavaScript only, so you do not need a native rebuild.

- _(@youversion/platform-react-native-expo-ui)_ ce161c2: Reader toolbar truncates book and version labels in the middle so the chapter number stays visible, uses Swift's label size, spacing, version capsule width, and search icon weight, with white capsules and a softer shadow from the Figma design.

- _(@youversion/platform-react-native-expo-ui)_ e0636a5: Sync localization from platform-localization (5f97d55): update 7 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ 36a3601: Sync localization from platform-localization (9f544c8): update 2 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ e375137: Sync localization from platform-localization (a8d473b): update 1 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ 45a1cdf: Sync localization from platform-localization (e1ea8f3): add Japanese (ja); update 293 keys in af, ar, cs, cy, de, en, es, fi, fr, hu, ig, it, ko, nl, no, pt, ro, ru, sr, sv, tr, uk, vi, zh.

- _(@youversion/platform-react-native-expo-ui)_ 1a43812: Align native scripture `imt4`, `io4`, and blank `b` stanza breaks with Phase 3 typography (YPE-6341).

- _(@youversion/platform-react-native-expo-ui)_ 14fa8b4: Keep highlight fills on the dimmed outgoing passage while the next chapter or reference loads (YPE-6539).

- _(@youversion/platform-react-native-expo-ui)_ 2dcd414: Show the Bible version's copyright under the verse on every `VerseOfTheDay` card, and honor `scriptureDirection` for the verse and that line (YPE-6849).

- _(@youversion/platform-react-native-expo-ui)_ 518df2d: Paint the words of Jesus in the footnote sheet's verse in the reader's words-of-Jesus red, matching Swift. Footnote notes keep the text color (YPE-6967).

## 2.5.0

### Minor Changes

- _(all packages)_ e77bcf0: Update `@youversion/platform-core` and `@youversion/platform-react-ui` to 3.1.0, and `zod` to 4.6.7. Apps now bundle one copy of each, and scanners no longer flag zod 4.1.12. Video, playlist, and video search requests now go through platform-core's `VideosClient` and `SearchClient`. The public hooks do not change.

- _(@youversion/platform-react-native-expo-core)_ e77bcf0: Add video detail, organization playlists, dedicated video search, and ID-only video hits on unified search. Call `useVideos().get` for a video, `usePlaylists()` for a collection or one playlist, and `useSearch().videos` for video search. Unified search results now include a `videos` array of opaque ids. A typed `UseSearchResult` stub now needs a `videos` key.

- _(@youversion/platform-react-native-expo-ui)_ 4a3c97b: Native reader code no longer imports Web SDK runtime values. Font size, line spacing, and settings handlers live in this package, and the public component types keep the same shape. Dropping the `@youversion/platform-react-ui` dependency itself remains YPE-6583.

### Patch Changes

- _(@youversion/platform-react-native-expo-core)_ 0755daf: The Bible content cache no longer stores an empty response body. Before, one empty `200` for a version's books or index was served from disk for up to a day, and the chapter picker showed an error that Retry could not clear. Entries that an earlier version already stored empty are treated as missing and refetched.

- _(@youversion/platform-react-native-expo-core)_ 171e2d3: Abort an auth token request that does not finish within 10 seconds, so a stalled network cannot leave auth loading forever.

- _(@youversion/platform-react-native-expo-ui)_ b154ed9: BibleCard and BibleReader use the version’s trimmed `promotional_content` for attribution when its `copyright` is blank or missing. A nonblank `copyright` still takes precedence.

- _(@youversion/platform-react-native-expo-ui)_ 6c20854: The verse action sheet now names each highlight swatch's color for screen readers, such as "Add yellow highlight" or "Remove yellow highlight". A saved highlight in a color outside the palette keeps the generic "Clear highlight" label.

- _(@youversion/platform-react-native-expo-ui)_ 770ef97: Sync localization from platform-localization (3b7e5a8): update 8 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ 6529d97: Sync localization from platform-localization (4bb808c): update 60 keys in af, ar, cy, en, es, ig, ko, no, pt, sr, vi.

- _(@youversion/platform-react-native-expo-ui)_ 8fff297: Sync localization from platform-localization (843ca3e): update 61 keys in es, ig.

## 2.4.0

### Minor Changes

- _(@youversion/platform-react-native-expo-ui)_ 801fdf0: `BibleTextView` and `BibleReader` draw scripture with native text. `dom` on both remains accepted but is deprecated and ignored — it will be removed in the next major. The view always sizes to its text, so `dom.matchContents: false` fill no longer applies. `highlightedVerses` is deprecated and ignored; cached highlights paint the passage. `BibleCard` and `VerseOfTheDay` draw native text too.

  Omitted `fontSize` on `BibleTextView` now defaults to 16 (reader/card parity), not 20 — hosts that omit it will see smaller text. CSS `fontFamily` values (stacks, `var()`, generic keywords) map to an SDK face instead of reaching React Native verbatim: `sans-serif` and `system-ui` (and stacks that end in them) draw Inter; the rest draw the SDK serif. `reference` must be a chapter, a verse, or a range within one chapter. Cross-chapter ranges and comma lists show the unavailable message.

  Footnote markers on `BibleTextView` open the SDK footnote sheet unless you pass `onFootnotePress`. On web, with no handler, the markers are not drawn.

- _(@youversion/platform-react-native-expo-ui)_ 5c91782: Footnote sheets render on native text. Marker taps still open the same sheet, with bold locators, verse superscripts, and right-to-left scripture direction (YPE-5832 / RNV2-5).

  `BibleReader` draws its chapter with native text. Its USFM styles follow the Swift reader: centred titles and intro headings, fixed 8pt block indents, and 0.75em first-line indents.

- _(@youversion/platform-react-native-expo-ui)_ 4c761db: BibleCard and Verse of the Day draw scripture with native text, on the same passage path as BibleReader and BibleTextView (YPE-6224). Verse numbers now show on both cards. Footnotes and verse numbers match the reader. A missing passage, a failed request, and a lost connection use the reader messages. Failed and offline requests can be retried. `dom` on both remains accepted but is deprecated and ignored — it will be removed in the next major.

### Patch Changes

- _(all packages)_ e77516a: Shrink the native bundle by importing only used Google Font faces and aligning zod with the Web SDK.

- _(all packages)_ 8712c43: Use the default API host when the provider receives an empty `apiHost`. Add internal `api-client` and `default-api-host` subpaths and consolidate duplicate request and helper plumbing.

- _(@youversion/platform-react-native-expo-ui)_ 6429f24: `BibleCard` and `VerseOfTheDay` load the whole chapter and show only the requested verses, as the Swift SDK does. They now share the content cache with `BibleReader`. A Psalm title (for example "A psalm of David.") stays in a card that starts at verse 1, and in the shared and copied text of the verse beside it. `BibleCard` keeps a section heading when the next verse after it is in the range. `VerseOfTheDay` shows no section headings.

- _(@youversion/platform-react-native-expo-ui)_ 5d315c3: Right-to-left scripture in `BibleReader`, `BibleTextView`, and their footnote sheets starts at the right edge, on iOS and Android. A Selah pause sits at the end of its line. On Android, a paragraph that opens in the other direction's script now keeps the version's direction. The footnote heading in `BibleReader` reads the book title and chapter from the version. On Android, a verse underline no longer runs past a final footnote marker.

  Direction comes from the version's `text_direction`, so `BibleReader` and `BibleTextView` request `/v1/bibles/{id}/index` once per client and version (shared across mounts), about 198 KB gzipped and cached for its `max-age`. A host `scriptureDirection` skips that request. Until the index arrives, or if the request fails, the letters in the text decide.

- _(@youversion/platform-react-native-expo-ui)_ ce7d8a9: Scripture tables (for example NIV Ezra 2) render as a native grid in `BibleReader`, `BibleTextView`, and `BibleCard`, laid out like the Swift SDK: no borders, short rows padded to the widest row, and the last column at the trailing edge. Cells keep verse numbers and footnotes. A cell with no verse number of its own, such as a count, belongs to the verse before it, so it highlights and selects with that verse.

- _(@youversion/platform-react-native-expo-ui)_ 4df2500: Sync localization from platform-localization (2fa0cff): add Romanian (ro); update 319 keys in cs, it, ko, nl, sr, sv, tr.

- _(@youversion/platform-react-native-expo-ui)_ 5c91782: A Selah pause (`qs`) draws in italic on its own line, at the end of the line. The line reads the pause, then a footnote marker, then trailing punctuation. Poetry before the pause stays put. A pause already inside `qr` is unchanged (YPE-6405).

- _(@youversion/platform-react-native-expo-ui)_ c3db1b8: Keep the Bible version picker catalog in memory so choosing a language or opening the picker again does not download the full catalog.

## 2.3.0

### Minor Changes

- _(all packages)_ c4264e2: Add `useSearch().images` for paged image search, and `useVerseOfTheDay` for the public curated calendar.

  A typed `UseSearchResult` stub now needs an `images` key.

  Verse of the Day uses `GET /v1/verse-of-the-days` and `GET /v1/verse-of-the-days/{day}`. The shared client validates the day and the language ranges, and it sets a missing `image_id` to `null`.

  Both packages depend on `@youversion/platform-core` 2.17.0. The UI package depends on `@youversion/platform-react-ui` 2.17.0. Native Next still skips a book intro and opens chapter 1. Web reader behavior follows that upstream UI package. Update the Developer Hub only after this React Native SDK release is published.

### Patch Changes

- _(@youversion/platform-react-native-expo-core)_ 3cadcdc: Send ReactNativeSDK on image and search requests.

- _(@youversion/platform-react-native-expo-core)_ c971b07: Send ReactNativeSDK on highlight and data-exchange token requests.

- _(@youversion/platform-react-native-expo-ui)_ b93c760: Sync localization from platform-localization (70fd234): update 26 keys in af, ar, cy, de, es, fr, ig, no, pt, ru, uk, vi.

- _(@youversion/platform-react-native-expo-ui)_ 5342263: Sync localization from platform-localization (dc70b8b): update 3 keys in en.

## 2.2.0

### Minor Changes

- _(@youversion/platform-react-native-expo-core)_ 4b87ab9: Add `useImages()` so apps can list and fetch verse images. Calls go to `/v1/images` (YPE-6189).

- _(@youversion/platform-react-native-expo-core)_ 1b3ca57: Add `useUnifiedSearch` for one verse, topic, and image search. An image hit (`YouVersionImageSearchResult`) is `{ id, passageId }`. `fields` may include `images`. A change of app key, API host, or installation id drops the previous snapshot (YPE-6190). This depends on `@youversion/platform-core` 2.16.0.

  A search HTTP 404 is `not-found`. Any other 4xx except 401, 403, 408, and 429 is `invalid-parameter` and includes `status`. Input rejected before the request is `invalid-parameter` with no `status`. This applies to `useSearch` as well as `useUnifiedSearch`. An app that switches on every `SearchApiError` kind needs a `not-found` case. 408 and 429 stay `transient`.

### Patch Changes

- _(@youversion/platform-react-native-expo-ui)_ 1b3ca57: Pin `@youversion/platform-react-ui` to 2.16.0 so scripture views use the same platform-core 2.16.0 as the rest of the SDK.

## 2.1.0

### Minor Changes

- _(@youversion/platform-react-native-expo-core)_ 862597e: No changes in core. This version matches `@youversion/platform-react-native-expo-ui` 2.1.0.

- _(@youversion/platform-react-native-expo-ui)_ 862597e: **Action required:** update `react-native-reanimated` to 4.5.3 or newer, then rebuild the native app. A JavaScript-only update is not enough.
  - Verse of the Day and Bible Card draw the Bible App wordmark as an image. The translated "Bible App" text is gone. The `verse-of-the-day-attribution` and `bible-card-attribution` testIDs now point to that image, and their accessibility label is always the English "Bible App". Tests that look for the text or a translated label must change.
  - Chapter numbers in the book picker stay the same size at every system text size.
  - Reader bar labels (book and chapter, version, and the menu) do not grow past their normal size.

### Patch Changes

- _(@youversion/platform-react-native-expo-ui)_ 245646d: Require React Native Reanimated 4.5.3 or newer to include the upstream fix for
  settled animations reverting to their initial position after a delayed React
  render. Update the example app to 4.5.3. Consumers must update their compatible
  Reanimated dependency and rebuild the native app; a JavaScript-only update is
  not sufficient. The configured fixed release group keeps core and UI aligned.

- _(@youversion/platform-react-native-expo-ui)_ db682e2: Reader settings show the font names Inter and Untitled Serif in every language.

- _(@youversion/platform-react-native-expo-ui)_ 7b0c7b8: A failed Bible search shows the same neutral message and Try again button as the web reader. A search with no verses still says there are no Bible results, with no retry.

- _(@youversion/platform-react-native-expo-ui)_ 9357d01: Sync localization from platform-localization (13a6914): update 1020 keys in af, ar, cy, de, es, fr, ig, nl, no, pt, ru, sr, tr, uk, vi, zh.

- _(@youversion/platform-react-native-expo-ui)_ a27f1a4: Sync localization from platform-localization (237cba4): update 1 keys in es.

- _(@youversion/platform-react-native-expo-ui)_ 04bce0e: Sync localization from platform-localization (2b7ad89): update 1 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ a9f8040: Sync localization from platform-localization (c9807be): update 178 keys in en, es, ig, sr.

- _(@youversion/platform-react-native-expo-ui)_ ab980fa: Chapter chips in the book picker use a 4-point corner, sit closer together, and show an 18-point bold number. The selected book uses the same corner, and the Traditional and Alphabetical switch has space above it.

- _(@youversion/platform-react-native-expo-ui)_ 78f638d: Verse of the Day and Bible Card show the Bible App wordmark. Light theme uses black text. Dark theme uses white text. The translated name is no longer drawn as text beside the icon.

## 2.0.0

### Major Changes

- _(all packages)_ 8bb6a02: Require Expo SDK 57 (`expo >=57.0.0 <58.0.0`, `react-native >=0.86.0`). Expo 56 is no longer supported. Consumers must upgrade Expo and align native peers (`react-native-reanimated >=4.4.0`, `react-native-worklets >=0.9.1`) before installing this release.

### Minor Changes

- _(all packages)_ 7e7fcec: VerseOfTheDay is now hybrid: native chrome (share, attribution, Card surface) wrapping the DOM BibleTextView for scripture (YPE-5440 / RNV2-2). Public props are unchanged. Light/dark resolve on native before they cross the bridge. Share uses the native Share API. Native share and the header reference honor the provider version filter lists, so a refused version cannot leak through Share.

- _(@youversion/platform-react-native-expo-core)_ 8bb6a02: feat: wrap platform-core SearchClient (YPE-5746). Public `useSearch` and `biblePassageAnchorFromPassageId`. A verse hit `id` is a passage id.

- _(all packages)_ dffc732: feat: draw a native Reader toolbar on iOS/Android instead of the in-WebView Web SDK toolbar (YPE-5712 / RNV2-9a). Avatar, chapter (with chevrons), version, and settings open the existing sheets.

- _(all packages)_ 8bb6a02: BibleCard is now hybrid: native Card chrome (reference, version control, copyright, logo) wrapping the DOM BibleTextView for scripture (YPE-5830 / RNV2-3). Public props are unchanged. maxWidth defaults to 700 on the native Card and no longer crosses the bridge.

- _(@youversion/platform-react-native-expo-ui)_ 8bb6a02: feat: add BibleReaderNavigation for chapter jumps (YPE-5745). Host can request a version/book/chapter before the Reader mounts. Scroll-to-verse and focus are not in this release.

- _(@youversion/platform-react-native-expo-ui)_ 8bb6a02: feat: focus a verse from Reader Search

  Search taps and `focusReference` scroll to the verse through the Web SDK. A chapter `request` still opens the chapter without focusing.

- _(@youversion/platform-react-native-expo-ui)_ 8bb6a02: feat: add native Reader Search (YPE-5748). Search sheet and a Search icon in the native toolbar. The header has the field and Cancel, the snippet sits above the title, and suggestions use the version language. A result tap loads the chapter; scroll-to-verse stays with YPE-5747.

- _(@youversion/platform-react-native-expo-ui)_ 8bb6a02: Replace the version picker's Expo DOM content with a native React Native picker that keeps both the versions and language panels mounted on device (YPE-5834).

  `BibleVersionPickerSheet` no longer accepts a `dom` prop. The picker is native, so there is no Expo DOM surface to configure. This ships in the same major release as the Expo SDK 57 peer requirement.

- _(@youversion/platform-react-native-expo-ui)_ 8bb6a02: Replace the chapter picker's Expo DOM content with a native React Native picker and export `BibleChapterPicker` for custom presentation (YPE-5836).

  `BibleChapterPickerSheet` no longer accepts a `dom` prop. The picker is native, so there is no Expo DOM surface to configure. This ships in the same major release as the Expo SDK 57 peer requirement.

- _(@youversion/platform-react-native-expo-ui)_ 8bb6a02: feat: match native Reader chrome to Swift PR 268 chapter and version capsules (YPE-5953). Previous and next sit in the chapter capsule. The avatar is gone. Fonts and settings, sign-in, and sign-out are in the More menu. `onSettingsPress`, `onSignInPress`, and `onSignOutPress` are unchanged. Open `reader-toolbar-menu`, then `reader-toolbar-settings`, `reader-toolbar-sign-in`, or `reader-toolbar-sign-out`. `reader-toolbar-avatar` and `reader-toolbar-user` are removed. Search is a separate change.

### Patch Changes

- _(@youversion/platform-react-native-expo-ui)_ 8bb6a02: Search results scroll inside the sheet. A drag on the list no longer moves the sheet. The handle, the backdrop, and Cancel still close it.

- _(@youversion/platform-react-native-expo-ui)_ 8bb6a02: Untitled Serif from the Fonts API registers on iOS and Android. The bundled Source Serif 4 fallback registers under its own names instead of the Untitled Serif names, because native Expo Font cannot replace a loaded face. When the Fonts API request or one of its font files fails, native serif text uses Source Serif 4, and a later request that succeeds after an `appKey` or `apiHost` change still registers Untitled Serif.

- _(@youversion/platform-react-native-expo-ui)_ 8bb6a02: Search suggestions and trending wait for the Bible version language. A missing language no longer sends `language_ranges[]=*`, which the Search API rejects.

- _(@youversion/platform-react-native-expo-ui)_ b583fc6: Sync localization from platform-localization (1fe6b5d): update 3 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ ea09740: Sync localization from platform-localization (21c52c1): update 7 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ 9b95630: Sync localization from platform-localization (413e2e7): update 1 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ a9ebfe4: Sync localization from platform-localization (b767ef1): update 10 keys in en, es.

- _(@youversion/platform-react-native-expo-ui)_ 5586004: Sync localization from platform-localization (c99c472): update 1 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ 7b5bf5c: Sync localization from platform-localization (d8ad211): update 5 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ 6fd7a23: Sync localization from platform-localization (e4c7700): update 3 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ 4ad729d: Sync localization from platform-localization (ee03e27): update 49 keys in es.

- _(@youversion/platform-react-native-expo-ui)_ a4184af: Sync localization from platform-localization (f7a8ff2): update 5 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ 8bb6a02: YouVersionAuthButton now composes the design-system Button `outline` look for press, radius, type, 1px border, and label color. Fill stays the forced scheme `background` so the Bible App logo stays readable in dark. Padding, logo gap, and logo size match the Swift sign-in button (20 / 12, 8px gap, 24px logo). The pill hugs its content. The host places it. The label can wrap to two lines. `outline`, `radius`, and `size` are no longer public props (YPE-5833 / RNV2-6).

- _(@youversion/platform-react-native-expo-ui)_ 8bb6a02: Render Bible reader font settings as native controls inside the settings sheet (YPE-5835).

## 1.6.0

### Minor Changes

- _(@youversion/platform-react-native-expo-ui)_ 040d231: feat: name `tokens.radius` by role — `surface` (16, web `rounded-2xl`) and `full` (pill) — and drop the `sm`/`md`/`lg`/`xl` steps ported from web's shadcn calc ramp, which only Button read and which rendered as a pill anyway. Adds the internal `Card` compound primitive on `radius.surface`.

  ## Migration

  `tokens.radius.md` (and `sm` / `lg` / `xl`) maps to `tokens.radius.full`. Surfaces use `tokens.radius.surface`.

  ## Released as minor, not major

  `radius` reaches consumers through the public `getTokens` / `useTokens` / `Tokens`
  surface, so dropping the size keys is technically a breaking type change. It ships
  as `minor` deliberately: the ramp went public one release ago in 1.5.0, the design
  system is still being built out, and no consumer reads `tokens.radius` yet.

### Patch Changes

- _(@youversion/platform-react-native-expo-ui)_ 233dc86: fix: YouVersionProvider holds children until bundled Inter registers, then native text always draws Inter. First paint waits on that local load. Theme toggles must not ellipsize button labels or drop a line from multi-line text.

- _(@youversion/platform-react-native-expo-ui)_ a32975d: Sync localization from platform-localization (0ae8cca): update 29 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ cd9b2ff: Sync localization from platform-localization (5225dbc): update 1 keys in en.

- _(@youversion/platform-react-native-expo-ui)_ 2dc28cc: fix: derive native sheet chrome from design tokens (YPE-5271). Handle, muted labels, stroke, and shadows now resolve from palette / semantic tokens instead of copied hex. A small shift on the handle and supporting labels is expected where the old hex sat off-palette.

- _(@youversion/platform-react-native-expo-ui)_ b57174d: Replace auth-button hex with design tokens (YPE-5272). Border, fill, and label colors resolve from border/background/foreground for the background prop's scheme. Borders and white surfaces stay byte-identical; pure-black values move to #121212.

- _(@youversion/platform-react-native-expo-ui)_ 52b742e: feat: add internal Tabs, Accordion, and Popover primitives (YPE-5439 / RNV2-1). Token-styled wrappers around `@rn-primitives` 1.4.0 (same line as the existing portal). Picker/chrome use only; not public API.

- _(@youversion/platform-react-native-expo-ui)_ 3247134: fix: resolve BibleTextView light/dark on native and pass that scheme into the in-WebView provider (YPE-5442 / RNV2-4). Font size and family stay consumer props; `fontFamily` still crosses as an ADR 0009 token, not a `getTokens` value.

  Standalone `BibleTextView` now uses the same content-sized embed defaults as `BibleCard` / `VerseOfTheDay` (`matchContents`, `flex: 0`, scroll off). Pass `dom={{ matchContents: false }}` to opt out and size with flex styles.

## 1.5.0

### Minor Changes

- _(@youversion/platform-react-native-expo-core)_ 80d3718: Bible content is cached on device (YPE-5262). The Bible Content Client reads a per-version MMKV store before fetching and writes each 2xx body back with the lifetime the response's `Cache-Control` declares — `max-age` less `Age`, seven days when no usable `max-age` is present, and no write at all for `no-cache`, `no-store`, or a lifetime of zero — so previously read chapters, pickers, and BibleCard content render without a network, including offline. Content is scoped to the app key and survives sign-out.

- _(all packages)_ 553757e: Native owns Bible content requests (YPE-5510). Core exposes a Bible Content Client and a required `fetchBibleContent` action on the provider context; the UI package weaves it under each DOM component's `fetch`, so eligible `/v1/bibles/*` requests cross the bridge and run natively with `X-YVP-Sdk: ReactNativeSDK=<version>` headers. The SDK version stamp moves from ui to core (`@youversion/platform-react-native-expo-core/sdk-version`).

- _(all packages)_ 5805e95: feat: replace the native highlight apply palette with the six YPE-5058 hexes, mix verse-action dots against `SHEET_SURFACE` via `mixSrgb`, and pin `@youversion/platform-react-ui` to 2.12.0 so reader fill and Words of Christ match that release (YPE-5059). Apply stays palette-only. Leftover `fffe00` still paints and clears. WOC stays unmixed `#94000C` / `#e4bfc2`.

- _(all packages)_ 3dfe296: feat: load Inter, Untitled Serif, and Source Serif 4 from `YouVersionProvider` (YPE-5266)

  `YouVersionProvider` registers brand fonts in the background with `expo-font`. Untitled Serif is fetched from the Fonts API (`GET /v1/fonts/1` with `X-YVP-App-Key`). Inter and Source Serif 4 come from Google Font packages. There is no opt-out and no public fonts-ready hook. Children still render while fonts load. If Untitled Serif cannot load, native serif falls back to Source Serif 4.

  ## Action required

  Install the new `expo-font` peer and rebuild the dev client. A JS-only reload shows `Cannot find native module`.

  ```bash
  npx expo install expo-font
  ```

- _(@youversion/platform-react-native-expo-ui)_ a1f5751: feat: export `getTokens` with locally owned light/dark design tokens ported from the web theme (YPE-5264). Palette and semantic maps stay internal. Does not change live sheet or auth-button colors.

- _(@youversion/platform-react-native-expo-ui)_ 3758182: feat: export `useTokens` from YouVersionProvider theme context (YPE-5265).

- _(@youversion/platform-react-native-expo-ui)_ 9c8003b: feat: expose `typography` size scale on `Tokens` via `useTokens` (YPE-5268).

## 1.4.0

### Minor Changes

- _(all packages)_ dd11c3f: Export `hookOverrides` on `YouVersionProvider` as a test seam, plus the `HookOverrides` and `AuthContextValue` types. Production apps leave `hookOverrides` unset.

- _(@youversion/platform-react-native-expo-ui)_ de27302: feat: expose BibleCard `maxWidth` (`number | '100%'`) and forward it to the web card (YPE-5197). Pin `@youversion/platform-react-ui` to 2.10.0 so the WebView runs the published card (platform-sdk-react#354). Native only forwards the prop; scripture fill (`--yv-reader-max-width: none` on the painted section) stays web-owned.

## 1.3.1

### Patch Changes

- _(@youversion/platform-react-native-expo-ui)_ f5501f8: fix: omit verse-action highlight colors when `auth` is not configured, so a kids app without sign-in still gets Copy and Share instead of dead swatches.

- _(@youversion/platform-react-native-expo-ui)_ 9d90e75: fix: forward resolved provider locale into DOM WebViews so in-WebView copy matches native SDK language.

## 1.3.0

### Minor Changes

- _(all packages)_ 7388cbe: feat: paint host highlights on BibleTextView, BibleCard, and VerseOfTheDay

  Subscribe those surfaces at chapter scope and always pass Highlight[] into the DOM so paint uses the native cache.

- _(all packages)_ f88fd12: Add optional version filter lists to `YouVersionProvider`: `permittedVersionIds`, `excludedVersionIds`, and `permittedLanguageTags`. The UI provider forwards them through native wrappers into each DOM web `YouVersionProvider`. Pin `@youversion/platform-react-ui` and `@youversion/platform-core` to 2.8.0 so the web SDK enforces those lists in Expo DOM WebViews (YPE-4657/YPE-4658).

## 1.2.0

### Minor Changes

- _(all packages)_ 624d008: Bible highlights on native. The reader paints the highlights of the signed-in user. Verse actions are a native bottom sheet. Highlights made offline survive a relaunch and land on their own. A user who taps a color before sign-in or grant still gets that highlight.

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

- _(@youversion/platform-react-native-expo-core)_ 2902934: Installation IDs are now a random UUID persisted in MMKV, not the device identifier (iOS IDFV / Android `ANDROID_ID`). Kids' apps that ship this SDK must not transmit persistent device IDs under COPPA; this matches the Swift, Kotlin, and React web SDKs. Existing stored installation IDs are left unchanged. `expo-application` is no longer a peer dependency of core. `YouVersionProvider` resolves the installation ID synchronously, so the `fallback` prop is unused.

## 1.1.1

### Patch Changes

- _(@youversion/platform-react-native-expo-ui)_ 0726f7a: Sync localization from platform-localization (15b2da1): add French (fr); update 15 keys in en.

## 1.1.0

### Minor Changes

- _(@youversion/platform-react-native-expo-core)_ 89a4e50: Partners can now request YouVersion Platform permissions at sign-in. `AuthConfig` gains an optional `permissions` field typed by the new exported `AuthPermission` union (`'bibles' | 'highlights' | 'votd' | 'demographics' | 'bible_activity'`), and the PKCE flow appends each requested value to `/auth/authorize` as a repeated `requested_permissions[]` param — deduped and sorted, and omitted entirely when no permissions are configured. Permissions are deliberately kept separate from `scopes`: they are not OIDC scopes, and the auth server silently drops unknown values from `scope`, so requesting one there would grant nothing. This ships the request side only — reading back which permissions the user actually granted arrives in a later release.

### Patch Changes

- _(@youversion/platform-react-native-expo-ui)_ f0057ca: Syncs additional native UI locales from platform-localization (Czech, Finnish, Hungarian, Italian, Dutch, Norwegian, Serbian, Ukrainian) and registers them in the SDK locale catalog. Norwegian device tags (`nb` / `nn`) now resolve to the bundled `no` resource.

## 1.0.0

### Major Changes

- _(all packages)_ ce283a0: Release 1.0.0 — the first stable release of the YouVersion Platform React Native Expo SDK.

  This is a milestone version bump marking the SDK's official 1.0 launch. There are no breaking API changes from 0.9.1; the major bump signifies the transition to a stable, publicly supported release line.

## 0.9.1

_(@youversion/platform-react-native-expo-core)_ Initial release. Installation id, optional PKCE authentication, and storage adapters for the YouVersion Platform React Native (Expo) SDK.

_(@youversion/platform-react-native-expo-ui)_ Initial release. Drop YouVersion Bible content into an Expo app on iOS and Android, with native bottom sheets, theming, and optional sign-in. Built on the [React Web SDK](https://github.com/youversion/platform-sdk-react) wrapped as [Expo DOM Components](https://docs.expo.dev/guides/dom-components/), with native affordances layered on top.

### Added

- _(@youversion/platform-react-native-expo-core)_ `YouVersionProvider` — installation id plus optional `auth` config (forwarded by the UI provider), and the `useYouVersion` hook

- _(@youversion/platform-react-native-expo-core)_ PKCE OAuth via `useYVAuth`, with auth types `AuthConfig`, `AuthScope`, and `YVUserInfo`

- _(@youversion/platform-react-native-expo-core)_ Token storage in `expo-secure-store`; token expiry and cached user info in MMKV via `mmkvStorage`

**Auth hardening**

- _(@youversion/platform-react-native-expo-core)_ User info drops placeholder and non-`https` avatar URLs (blocked by iOS ATS and Android cleartext defaults anyway), so consumers never receive a broken picture URL

- _(@youversion/platform-react-native-expo-core)_ Canceling sign-in (`access_denied` callback) is treated as a clean cancel rather than an error

- _(@youversion/platform-react-native-expo-core)_ Cached user info is validated with a zod schema on read, so a corrupt or legacy cache entry can't surface wrong-typed fields

**Scripture display**

- _(@youversion/platform-react-native-expo-ui)_ `BibleTextView` — render a verse or verse range from a USFM reference

- _(@youversion/platform-react-native-expo-ui)_ `BibleCard` — a verse with built-in reader controls

- _(@youversion/platform-react-native-expo-ui)_ `VerseOfTheDay` — the daily verse, ready to drop in

**Bible reader**

- _(@youversion/platform-react-native-expo-ui)_ `BibleReader` — a full reading experience with built-in chapter and version pickers; bring your own picker UI via `onChapterPickerPress` / `onVersionPickerPress`

- _(@youversion/platform-react-native-expo-ui)_ Standalone sheets for advanced flows: `BibleChapterPickerSheet`, `BibleVersionPickerSheet`, `BibleReaderSettingsSheet`

Every prop and option for these components is documented at [developers.youversion.com/sdks/react-native](https://developers.youversion.com/sdks/react-native).

**Provider & theming**

- _(@youversion/platform-react-native-expo-ui)_ `YouVersionProvider` — single root provider supplying your `appKey`, resolved theme, and native sheet support

- _(@youversion/platform-react-native-expo-ui)_ `light` / `dark` / `system` themes, with per-component overrides

**Authentication (optional)**

- _(@youversion/platform-react-native-expo-ui)_ `YouVersionAuthButton` and the `auth` prop on `YouVersionProvider` for PKCE OAuth (auth primitives and storage live in `@youversion/platform-react-native-expo-core`)

**Native presentation**

- _(@youversion/platform-react-native-expo-ui)_ Footnotes, chapter, and version pickers open in native bottom sheets via `@gorhom/bottom-sheet`

- _(@youversion/platform-react-native-expo-ui)_ WebView pre-warming so sheets open without a cold-start flash

- _(@youversion/platform-react-native-expo-ui)_ Sheets cap at 640 wide and center on large screens like iPad; full-width below that breakpoint

**Types**

- _(@youversion/platform-react-native-expo-ui)_ Prop types are exported for each component, e.g. `BibleCardProps`, `BibleReaderProps`, `BibleTextViewProps`

**Attribution**

- _(@youversion/platform-react-native-expo-ui)_ SDK traffic is identified to YouVersion in the `x-yvp-sdk` header as `ReactNativeSDK={version}`; builds running from source report `{version}-dev`, matching the Web SDK's format

### Package surface

- _(@youversion/platform-react-native-expo-core)_ Imports are restricted to the package root via an `exports` map — import everything from `@youversion/platform-react-native-expo-core`. Deep imports (e.g. into `build/`) are not part of the public API.

- _(@youversion/platform-react-native-expo-ui)_ Only the package root is importable — import everything from `@youversion/platform-react-native-expo-ui`. If you want to see how it all works, read the source on [GitHub](https://github.com/youversion/platform-sdk-reactnative-expo).

- _(@youversion/platform-react-native-expo-ui)_ Runtime dependencies ship pinned to exact versions, so an install resolves exactly what was published and tested rather than silently picking up a newer release. Peer dependency ranges are unchanged.
