![YouVersion Platform React Native Expo SDK](./assets/github-rn-sdk-banner.png)

# YouVersion Platform SDK for React Native (Expo)

![Platform](https://img.shields.io/badge/Platform-iOS%20%7C%20Android-blue) [![License](https://img.shields.io/badge/license-Apache-blue.svg)](LICENSE) ![Core coverage](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/youversion/platform-sdk-reactnative-expo/badges/core.json) ![UI coverage](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/youversion/platform-sdk-reactnative-expo/badges/ui.json)

A React Native SDK for displaying Bible content in Expo apps on iOS and Android. Toolbar, pickers, settings, sheets, the auth button, `BibleReader`, `BibleTextView`, `BibleCard`, and `VerseOfTheDay` are native. Those components draw scripture with native text. `@expo/dom-webview` and the Web SDK stay peer dependencies for any remaining DOM utilities.

## Table of Contents

- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Getting Started](#getting-started)
- [Usage](#usage)
  - [Displaying Scripture](#displaying-scripture)
  - [Bible Reader](#bible-reader)
  - [Verse of the Day](#verse-of-the-day)
  - [Sign In](#sign-in)
- [Sample App](#sample-app)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [Support](#support)
- [License](#license)

## Features

- **Scripture display**: React Native components for Bible passages with `BibleTextView` and `BibleCard`
- **Bible Reader**: a complete reading experience with `BibleReader`. The chapter is native text. The toolbar is native on iOS and Android (chapter, version, Search, More), with built-in chapter, version, Search, and settings sheets
- **Verse of the Day**: built-in `VerseOfTheDay` component
- **Sign in**: optional PKCE OAuth via `YouVersionProvider` and `useYVAuth` (`@youversion/platform-react-native-expo-core`)
- **Highlights**: `useHighlights` for optimistic highlight writes backed by an instant local cache (`@youversion/platform-react-native-expo-core`); a highlight made offline keeps its paint, survives a relaunch, and lands on its own
- **Verse actions**: selecting a verse in `BibleReader` opens a native bottom sheet with highlight colors, Save (note / saved passage), Copy, and Share
- **Theming**: `light` / `dark` / `system` themes, with per-component overrides and `useTokens()` for the SDK's own color tokens
- **Native presentation**: verse actions, footnotes, Search, and the chapter and version pickers open in native bottom sheets via `@gorhom/bottom-sheet`

## Requirements

- Expo SDK 57 (React Native 0.86)
- A YouVersion Platform API key ([register here](https://platform.youversion.com/))

> **Note:** This SDK requires a [dev build](https://docs.expo.dev/develop/development-builds/introduction/) (not Expo Go) due to native module dependencies.

## Installation

```bash
npx expo install @youversion/platform-react-native-expo-ui @youversion/platform-react-native-expo-core
```

The UI package depends on core at runtime; install both so TypeScript resolves `@youversion/platform-react-native-expo-core` when you use auth APIs.

Install the required peer dependencies (Expo will pick versions compatible with your SDK):

```bash
npx expo install @gorhom/bottom-sheet @react-native-masked-view/masked-view @expo/dom-webview \
  expo-application expo-audio expo-clipboard expo-crypto expo-font expo-network expo-secure-store expo-web-browser \
  react-dom \
  react-native-gesture-handler react-native-mmkv \
  react-native-nitro-modules react-native-reanimated@4.5.3 \
  react-native-safe-area-context react-native-svg \
  react-native-worklets
```

Expo, React, and React Native are also peer dependencies, but they are expected to be provided by your Expo app.

For Expo 57, the install command pins `react-native-reanimated` to `4.5.3`
(or use a compatible newer patch). Expo's recommended `4.5.1` contains a
settled-animation defect that can move native sheets offscreen after a delayed
React render. Version `4.5.3` includes the
[upstream correction](https://github.com/software-mansion/react-native-reanimated/pull/9987)
and supports the example's React Native `0.86.3` and Worklets `0.10.1`.
Rebuild the native app after installing. Do not let `expo install --fix`
downgrade it; keep the JS and native versions aligned.

See [`packages/ui/package.json`](./packages/ui/package.json) and [`packages/core/package.json`](./packages/core/package.json) `peerDependencies` for the canonical lists.

## Getting Started

1. **Get your app key**: register your app with [YouVersion Platform](https://platform.youversion.com/) to acquire one.
2. **Wrap your app root** with `YouVersionProvider`:

```tsx
import { YouVersionProvider } from '@youversion/platform-react-native-expo-ui'
import { GestureHandlerRootView } from 'react-native-gesture-handler'

export default function RootLayout() {
  const appKey = process.env.EXPO_PUBLIC_YOUVERSION_APP_KEY

  if (!appKey) return null

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <YouVersionProvider appKey={appKey} theme="system">
        {/* your app */}
      </YouVersionProvider>
    </GestureHandlerRootView>
  )
}
```

`GestureHandlerRootView` must wrap `YouVersionProvider` — the provider includes internal bottom-sheet support that depends on React Native Gesture Handler.

`YouVersionProvider` accepts `theme="light" | "dark" | "system"` and defaults to `"system"`, which follows the device color scheme (falling back to `"light"` when the device scheme is unavailable). Components below can override the provider theme for that instance.

The same resolved scheme drives the SDK's own native chrome through design tokens. `useTokens()` returns the token set for the active scheme (`getTokens("light" | "dark")` outside a component), so an app can paint its own screens in the colors the SDK is using. Contributors: [ADR 0021](./docs/adr/0021-native-design-tokens.md) covers the token architecture.

The provider also loads brand fonts (`Inter`, `Untitled Serif`, and `Source Serif 4`). There is no opt-out, no extra setup beyond `appKey`, and no public fonts-ready hook. Children wait for bundled Inter; Untitled Serif still loads in the background from the YouVersion Fonts API — the same license path as the [web SDK](https://github.com/youversion/platform-sdk-react/blob/main/docs/adr/0004-adopt-untitled-serif-via-fonts-api.md). Allow `api.youversion.com` and `cdn.youversion.com`. If those hosts are blocked, or that request fails, native serif falls back to Source Serif 4.

`BibleReader`, `BibleTextView`, `BibleCard`, and `VerseOfTheDay` set type on their own text.

Native and in-WebView SDK strings follow the device locale by default; see the [localization guide](https://developers.youversion.com/sdks/react-native-expo/guides/localization) for details and the `locale` override.

## Usage

### Displaying Scripture

Display a verse range or single verse with `BibleTextView`:

```tsx
import { BibleTextView } from '@youversion/platform-react-native-expo-ui'

function VerseScreen() {
  return (
    <BibleTextView
      reference="JHN.3.16" // passage id: BOOK.CHAPTER.VERSE (or VERSE-VERSE for a range)
      versionId={3034} // 3034 = Berean Standard Bible (BSB); find other IDs at platform.youversion.com
    />
  )
}
```

`BibleTextView` grows with its passage. Put it in a `ScrollView` when the passage can outgrow the screen. `showVerseNumbers` (default `true`) controls whether verse numbers render inline. Footnote markers open the SDK footnote sheet unless you pass `onFootnotePress`. On web, with no handler, the markers are not drawn.

Display a Bible card with a verse and reader controls:

```tsx
import { BibleCard } from '@youversion/platform-react-native-expo-ui'

// 3034 = Berean Standard Bible (BSB); find other IDs at platform.youversion.com
function CardScreen() {
  return <BibleCard reference="JHN.3.16" defaultVersionId={3034} />
}
```

Optional audio — pass `audioPlayback` (or an options object) when you want the play/pause control:

```tsx
<BibleCard reference="JHN.3.16" defaultVersionId={3034} audioPlayback />
```

`audioPlayback` adds an opt-in play/pause control. `audioBibleSelection` chooses a recording from the catalog. Wrap a list of cards in `BibleCardAudioPlaybackScope` so they share one playback session; audio stops when the playing card unmounts, the scope unmounts, or `active` becomes false (pass `active={useIsFocused()}` when tabs or stack screens stay mounted). Off-screen rows that stay mounted (for example in a `ScrollView`) keep playing until pause, natural end, or another card starts. Playback stops in JavaScript, so the clip can end a little early, and a busy app can let a bit of the next verse play. The UI package requires the `expo-audio` peer (listed above) and its config plugin in `app.json` / `app.config`, for example `["expo-audio", { "microphonePermission": false, "recordAudioAndroid": false, "enableBackgroundPlayback": false }]` — rebuild the native app after installing. Expo web does not show the control yet and skips catalog lookups.

See `BibleCard` in the [component reference](https://developers.youversion.com/sdks/react-native-expo/components) for its props.

### Bible Reader

`BibleReader` gives you a full Bible reading experience, ready to drop in as a tab or full screen:

```tsx
import { BibleReader } from '@youversion/platform-react-native-expo-ui'

// 3034 = Berean Standard Bible (BSB); find other IDs at platform.youversion.com
function ReaderScreen() {
  return <BibleReader defaultVersionId={3034} />
}
```

`BibleReader` is stateful — it owns the current `versionId` and coordinates its built-in chapter and version picker sheets. It also paints the signed-in user's highlights on its own, provided your `auth` config requests the `highlights` permission — there is no prop to pass.

The chapter is native text.

See `BibleReader` in the [component reference](https://developers.youversion.com/sdks/react-native-expo/components) for its native toolbar, Search, and built-in sheets.

`BibleTextView`, `BibleCard`, and `VerseOfTheDay` paint those same highlights from the same cache in native text. They do not create or remove highlights. A verse tap on `BibleTextView` calls `onVerseSelect`. Tapping a verse on the card or verse of the day does nothing.

#### Listening

The Reader toolbar shows Play when the chapter has audio for the current version. Unlike `BibleCard`, there is no prop to turn it on. Play opens Lyrics: the chapter's text follows the narration, with verse and chapter skips, speed, a sleep timer, and a narrator picker. Back leaves Lyrics and stops playback. Pass `audioMode="drawer"` to open a bottom drawer over the chapter instead. Closing that drawer keeps playback going. Omit `audioMode`, or pass `"lyrics"`, to keep Lyrics. `toolbarPlacement="bottom"` puts the chapter and version pickers on a bottom bar. It needs the same `expo-audio` peer and config plugin as `BibleCard` audio (see [Displaying Scripture](#displaying-scripture)), and Expo web does not show it.

`audioBibleSelection` chooses which recordings Lyrics can play, in preference order. Return an empty list to hide Play:

```tsx
<BibleReader defaultVersionId={3034} audioBibleSelection={() => []} />
```

#### Jumping to a passage

Create a `BibleReaderNavigation` object and pass it in. Use one object per Reader. You can call it before the reader mounts. A newer call replaces an older one; the reader consumes each request once.

```tsx
import { useMemo } from 'react'
import { BibleReader, createBibleReaderNavigation } from '@youversion/platform-react-native-expo-ui'

function ReaderScreen() {
  const navigation = useMemo(() => {
    const readerNavigation = createBibleReaderNavigation()
    readerNavigation.request({ versionId: 111, bookId: 'JHN', chapter: 3, verse: 16 })
    return readerNavigation
  }, [])

  return <BibleReader navigation={navigation} defaultVersionId={3034} />
}
```

`request` loads that version / book / chapter without focusing a verse. `focusReference` loads the chapter, scrolls to the verse, and dims the rest of the chapter.

#### Verse actions

Tapping a verse opens a native bottom sheet with the reference, Copy, and Share. When `auth` is configured on `YouVersionProvider`, the sheet also shows the highlight colors and Save. It is the same surface the [Swift](https://github.com/youversion/platform-sdk-swift) and [Kotlin](https://github.com/youversion/platform-sdk-kotlin) SDKs present. It is on by default and needs no props.

The sheet has no backdrop, so a second verse tap reaches the passage and extends the selection. To dismiss the sheet, swipe down, deselect the verses, or act on the sheet.

The highlight colors write through the same highlights service as `useHighlights`. They need an `auth` config that requests the `highlights` permission (see [Sign In](#sign-in)). Without that config the colors are omitted — there is no sign-in to offer, and a tap would do nothing. With `auth` configured, the sheet asks a signed-out user, or one without the permission, for exactly what is missing. It then applies their color choice, with no reselecting of the verse.

Save opens the note composer for the selected passage. Typed text creates a note. Empty text is meant to save the passage alone, but the Platform API rejects that until a server fix ships. It needs `auth` on `YouVersionProvider` with the `read_notes` and `write_notes` scopes (see [Sign In](#sign-in)). Without `auth`, Save is omitted — same idea as the highlight colors, because there is no sign-in to offer. With `auth` configured, a signed-out user or one missing those scopes is asked to sign in or grant them, then the composer opens.

With `read_notes`, the reader marks each verse that carries one of the user's notes: blue on a plain verse and a quiet neutral over a highlight. Tap a marker to open the composer for that verse with a Previously Saved list: every note on the verse, newest first, with its passage, text, visibility, and age. The list hides once the user starts typing. Tap a card to load that note into the composer and edit its text, visibility, or color; Cancel returns the composer to a new note. A long note shows More to expand it in place. Swipe a card toward its start to reveal Delete, which asks for confirmation first; screen readers delete through the card's own action. Edit and delete need `write_notes` and ask to sign in when it is missing. Markers reload after a note is saved and when the app returns to the foreground. They clear when the account changes or read access is lost.

Copy and Share fall back to `expo-clipboard` and React Native's `Share`. To handle either one yourself, pass `onCopy` or `onShare`:

```tsx
<BibleReader
  defaultVersionId={3034}
  onCopy={async ({ text, reference }) => {
    // text: verse text plus the reference line
  }}
  onShare={async ({ text }) => {
    // your own share sheet
  }}
/>
```

On web, `BibleReader` does not show a verse action sheet, and it does not mount the Web SDK verse action popover. A verse tap still reports the selection through `onVerseSelect` on every platform. Copy, Share, and highlight colors live on the native sheet, which renders on iOS and Android.

#### Highlights made offline

A highlight tapped without service keeps its paint rather than disappearing, is persisted through a force-quit, and reaches the user's account on its own once service returns — including while the reader is on a different chapter, or not mounted at all. Nothing is required of you for that to work.

To surface it, pass `onHighlightError`. It fires only for writes worth telling the user about — a parked write and a transient failure — and stays silent for `ok`, `noop`, and the auth and invalid cases the reader already handles itself:

```tsx
import { BibleReader, type HighlightWriteError } from '@youversion/platform-react-native-expo-ui'

function Reader() {
  return (
    <BibleReader
      defaultVersionId={3034}
      onHighlightError={(error: HighlightWriteError) => {
        // { status: 'queued', verses } — saved on the device, will sync
        // { status: 'error', reason: 'transient', verses, message } — the write did not stick
      }}
    />
  )
}
```

`queued` reports the write just made, not the verse's history, so it repeats on every tap of a verse that is still parked. Show "saved offline" once by holding that in your own state.

#### Refreshing highlights

`BibleReader` fetches highlights for the chapter on screen and refreshes when the app returns to the foreground. To pull in highlights made on another device or in the YouVersion app at some other moment — a screen refocus, a pull-to-refresh — call `refreshHighlights()` on the reader's ref:

```tsx
import { useCallback, useRef } from 'react'
import { useFocusEffect } from 'expo-router'
import { BibleReader, type BibleReaderHandle } from '@youversion/platform-react-native-expo-ui'

function ReaderScreen() {
  const reader = useRef<BibleReaderHandle>(null)

  useFocusEffect(
    useCallback(() => {
      void reader.current?.refreshHighlights()
    }, []),
  )

  return <BibleReader ref={reader} defaultVersionId={3034} />
}
```

It is safe to call at any time: it de-dupes against a fetch already in flight, no-ops when signed out, and never clears what is already painted.

#### Verse selection

`onVerseSelect` reports every selection change, so you can react to one however you like — analytics, your own action UI, a custom share flow. It fires alongside the verse action sheet, not instead of it. `clearSelectionSignal` dismisses the current selection from native: increment it, and note its value at mount is the baseline, so mounting never clears.

```tsx
const [clearSelectionSignal, setClearSelectionSignal] = useState(0)

<BibleReader
  defaultVersionId={3034}
  onVerseSelect={async (selection) => {
    // selection.reference ("John 3:16"), .verses, .passageIds, .shareData
  }}
  clearSelectionSignal={clearSelectionSignal}
/>
```

Clearing the selection also closes the verse action sheet. Clears arrive on `onVerseSelect` as well, as a selection with `verses: []`. Type a handler with `BibleReaderVerseSelection` / `BibleReaderShareData`, both re-exported from this package.

#### Verse actions

`verseActions` sets the buttons on the verse action sheet, in order. The default is `['highlight', 'save', 'copy', 'share']`. Omit an entry to drop that button. `'save'` opens the note composer for the selected passage and needs `auth` with `read_notes` / `write_notes` (see above). Add an object to add your own button. Each `id` must be unique. If two entries share an `id`, the reader keeps the first and warns in development.

```tsx
<BibleReader
  defaultVersionId={3034}
  verseActions={[
    'highlight',
    {
      id: 'bookmark',
      label: 'Bookmark', // localize it yourself
      icon: ({ color, size }) => <BookmarkIcon color={color} size={size} />,
      onPress: (references) => {
        // [{ versionId, book, chapter, verseStart, verseEnd, passageId: 'JHN.3.16-18' }]
      },
    },
    'copy',
    'share',
  ]}
/>
```

`onPress` runs after the sheet closes and the selection clears. `references` is sorted, and contiguous verses merge into one range. `'highlight'` and `'save'` show nothing when `auth` is not configured. An empty list opens no sheet, but `onVerseSelect` still reports the selection.

#### Verse indicators

`BibleTextView` takes `verseIndicatorStyle` to put a marker on a verse number. It is called once for each verse that shows a number. Return `null` to keep the plain number. `onVerseIndicatorPress` receives a tap on a marker. A marker tap does not select the verse. `BibleReader` does not take these props: reader markers are reserved for built-in Notes, as in the Swift and Kotlin SDKs.

```tsx
<BibleTextView
  reference="JHN.3"
  versionId={3034}
  verseIndicatorStyle={({ passageId }) =>
    bookmarked.has(passageId)
      ? {
          backgroundColor: '#9ebce1',
          foregroundColor: '#636161',
          inlinePadding: true,
          accessibilityLabel: 'Bookmarked',
        }
      : null
  }
  onVerseIndicatorPress={({ passageId }) => openBookmark(passageId)}
/>
```

The marker draws over a highlight. Its tap target is at least `minimumHitSize` points square (default 44), and the marker itself does not grow. `foregroundColor` defaults to the verse-number color. The screen reader label defaults to the verse number. When verse numbers are hidden, no markers show. Pass a stable function, for example from `useCallback`: a new function asks for every marker again.

To mark the signed-in user's notes instead, pass `onNoteIndicatorPress`. `BibleTextView` then loads the chapter's notes (it needs `read_notes`), draws the same markers as the reader, and reports a tap with every note on that verse, newest first. It replaces `verseIndicatorStyle` and `onVerseIndicatorPress`.

```tsx
<BibleTextView
  reference="JHN.3"
  versionId={3034}
  onNoteIndicatorPress={(target, notes) => openNotes(target.passageId, notes)}
/>
```

`useNotes` writes raise `onNotesChanged`. The markers and `useHighlights` both reload on it, so a colored note repaints its highlight. Each change carries the note's `passage`. Pass the note's passage to `delete(accessToken, noteId, passage)` as well; without it, `useHighlights` refreshes every verse in the chapter, not only the note's verses.

#### Chapter notes in a custom reader

Under `YouVersionProvider`, call `useChapterNotes` without mounting `BibleReader`. This example shows John 3 in the version your app selects:

```tsx
import { ActivityIndicator, Button, Text, View } from 'react-native'
import { useChapterNotes } from '@youversion/platform-react-native-expo-ui'

function JohnThreeNotes({ versionId }: { versionId: number }) {
  const { notes, loading, error, refresh } = useChapterNotes({
    versionId,
    book: 'JHN',
    chapter: '3',
  })
  return (
    <View>
      {loading && <ActivityIndicator />}
      {error && <Text>Could not load notes.</Text>}
      {notes.map((note) => (
        <Text key={note.id}>{note.content}</Text>
      ))}
      <Button title="Refresh" disabled={loading} onPress={() => void refresh()} />
    </View>
  )
}
```

The hook returns an empty list while signed out, without `read_notes`, or with `enabled: false`. It loads pages automatically and refreshes after successful `useNotes` writes and when the app becomes active. A refresh keeps the last good list through temporary errors. Changing the chapter, version, or account clears the list immediately, as does losing read access. The UI package also exports `UseChapterNotesOptions` and `UseChapterNotesResult`.

#### Custom picker flows

To present your own picker UI instead of the built-in sheets, pass `onChapterPickerPress` or `onVersionPickerPress`. The built-in sheet is suppressed and you receive the current selection. `languageId` is the Bible language tag (`en`, `es`), the same value the Web SDK picker uses. On native the trigger stays disabled until the version lookup settles, so the callback never fires mid-flight; if that lookup fails, `languageId` arrives as an empty string rather than a guess.

```tsx
<BibleReader
  defaultVersionId={3034}
  onVersionPickerPress={({ versionId, languageId }) => {
    // present your own version picker
  }}
/>
```

The standalone sheets are also exported (`BibleChapterPickerSheet`, `BibleVersionPickerSheet`, `BibleReaderSettingsSheet`) for advanced flows, along with `BibleChapterPicker`, which renders the native picker without a sheet. See the [component reference](https://developers.youversion.com/sdks/react-native-expo/components) for their props.

### Verse of the Day

```tsx
import { VerseOfTheDay } from '@youversion/platform-react-native-expo-ui'

// 3034 = Berean Standard Bible (BSB); find other IDs at platform.youversion.com
function VotdScreen() {
  return <VerseOfTheDay versionId={3034} />
}
```

`VerseOfTheDay` shows the day's passage. To read the calendar, or a day's curated `image_id`, call `useVerseOfTheDay` from `@youversion/platform-react-native-expo-core`. Pass a string `image_id` to `useImages().get`. Paged image search is `useSearch().images`. Both are documented in the [core package README](./packages/core/README.md).

### Sign In

Authentication is optional. Pass an `auth` config to `YouVersionProvider` to enable it. After the user signs in, the browser redirects back to your app at the `redirectUri` you configure below, so your app needs a route at that path to receive the redirect and finish sign-in. With Expo Router, that means a screen whose path matches the redirect (e.g. `app/callback.tsx`); the example app's implementation is a copyable reference: [`apps/example/app/callback.tsx`](./apps/example/app/callback.tsx).

The `redirectUri` is where the browser sends the user back after sign-in. Use `youversionauth://callback`, the callback URL the [Swift](https://github.com/youversion/platform-sdk-swift) and [Kotlin](https://github.com/youversion/platform-sdk-kotlin) SDKs use for the same purpose, and register that exact URI as the Callback URI for your app key in the [YouVersion Platform](https://platform.youversion.com/) console.

Two things have to line up, and they are the usual source of trouble:

1. **`redirectUri` must equal the Callback URI registered for your app key.** An app key has exactly one. If they disagree, sign-in fails with `invalid_request: redirect_uri does not match registered callback URL`.
2. **Android must be able to route it.** Add the scheme to `app.json` and rebuild the dev client (`npx expo prebuild --clean` — this is a native change):

   ```json
   { "expo": { "scheme": "youversionauth" } }
   ```

   iOS needs nothing extra. Because this scheme is shared by every app integrating the SDK, Android may show an app chooser if more than one is installed — the same tradeoff the Kotlin SDK's sample app makes.

```tsx
import { YouVersionProvider } from '@youversion/platform-react-native-expo-ui'
import { GestureHandlerRootView } from 'react-native-gesture-handler'

export default function RootLayout() {
  const appKey = process.env.EXPO_PUBLIC_YOUVERSION_APP_KEY
  const redirectUri = 'youversionauth://callback'

  if (!appKey) return null

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <YouVersionProvider
        appKey={appKey}
        auth={{
          redirectUri,
          scopes: ['profile', 'email', 'read_notes', 'write_notes'],
          permissions: ['highlights'],
        }}
      >
        {/* your app */}
      </YouVersionProvider>
    </GestureHandlerRootView>
  )
}
```

`permissions` lists YouVersion Platform permissions (`'bibles'`, `'highlights'`, `'votd'`, `'demographics'`, `'bible_activity'`) to ask for on the consent screen — these are not OIDC scopes, so keep them out of `scopes`. Every `signIn` also requests `'read_notes'` and `'write_notes'` (including Reader and host sign-in); listing them on `auth.scopes` is optional but keeps the example app explicit.

Requesting a permission is not the same as being granted it: the user can decline and sign-in still succeeds. Read back what they actually granted from `useYVAuth()` — `hasPermission('highlights')` for one check, or `grantedPermissions` for the whole list (`null` when nothing was requested or nothing is known yet, `[]` when the user declined). The grant is cached per user and survives a cold start. For note scopes, read `grantedScopes` the same way.

#### Asking for a permission later

A user who signed in before your app needed a permission — or who declined at the time — does not have to sign out to grant it. `requestPermissions` opens YouVersion's consent page and merges the result into the cached grant:

```tsx
const { hasPermission, requestPermissions } = useYVAuth()

async function ensureHighlights() {
  if (hasPermission('highlights')) return true

  const outcome = await requestPermissions(['highlights'])
  if (outcome.status === 'granted') return outcome.grantedPermissions.includes('highlights')
  if (outcome.status === 'failure' && outcome.reason === 'not-permitted') {
    // This app key is not enabled for the permission — a console setting, not a user choice.
  }
  return false
}
```

It resolves rather than throwing: `{ status: 'granted', grantedPermissions }`, `{ status: 'cancel' }`, or `{ status: 'failure', reason, message }` where `reason` is `'not-signed-in' | 'not-permitted' | 'user-changed' | 'in-progress' | 'transient'`. A granted permission makes `hasPermission` true on the next render.

Only one request runs at a time. Calling it again for the **same** permissions while a consent page is open returns the in-flight request rather than opening a second one, so a double-tap on one button needs no guarding from you.

A second call for **different** permissions cannot share that answer — the open consent page never mentioned them. It resolves to `{ status: 'failure', reason: 'in-progress' }`. Wait for the running request to settle before asking again; retrying straight away just hits the same branch.

> [!IMPORTANT]
> **This flow returns to your `redirectUri`** — the same callback URL sign-in uses. An app key has exactly one registered callback URL, and both browser round-trips come back through it. Nothing extra to register for data exchange beyond what sign-in already needs.
>
> If your `redirectUri` disagrees with the callback URL registered for your app key, the consent page opens, the user consents, and the return never reaches the SDK — reported as `{ status: 'cancel' }`, indistinguishable from a decline. Verify the two match before assuming users are declining.

For sign-in UI, drop in `YouVersionAuthButton` — it renders the branded Sign in with YouVersion button and handles sign-in/sign-out for you:

```tsx
import { YouVersionAuthButton } from '@youversion/platform-react-native-expo-ui'

function ProfileScreen() {
  return <YouVersionAuthButton />
}
```

See `YouVersionAuthButton` in the [component reference](https://developers.youversion.com/sdks/react-native-expo/components) for its props.

#### Signing out

Both SDK-owned sign-out surfaces — `YouVersionAuthButton` and `BibleReader`'s More menu — ask before signing out, matching the Swift SDK. Sign-out is destructive: it drops the access token, the cached profile, the granted permissions, the cached highlights, and every highlight write still waiting to reach the server. When the queue holds unsent work, the confirmation escalates to "Save your highlights?". Every string is localized through the SDK's own catalog, and there is nothing to enable.

On web the confirmation is skipped and sign-out runs immediately, because React Native Web's `Alert.alert` is a no-op and a prompt there would leave the button doing nothing.

For your own sign-out UI, `useSignOutGuard` gives you the same confirmation:

```tsx
import { useYVAuth } from '@youversion/platform-react-native-expo-core'
import { useSignOutGuard } from '@youversion/platform-react-native-expo-ui'

function SignOutButton() {
  const auth = useYVAuth()
  const signOut = useSignOutGuard(auth)

  return <Button title="Sign out" onPress={() => void signOut?.()} />
}
```

It returns `undefined` when auth is not configured, so it drops straight into an optional handler prop. Confirming calls `signOut()` and nothing else — the SDK clears the queue and the caches for you. Cancelling leaves the user signed in with the queue intact.

`useYVAuth().signOut()` is unguarded and signs out immediately, which is what your own confirmation flow wants. To decide between the two confirmation copies yourself, `hasQueuedHighlightWrites(userId)` from the core package answers whether anything is still waiting.

To build custom UI instead, use the `useYVAuth` hook:

```tsx
import { useYVAuth } from '@youversion/platform-react-native-expo-core'
import { Button } from 'react-native'

function SignInButton() {
  const { isAuthenticated, isLoading, signIn, signOut } = useYVAuth()

  if (isLoading) return null
  if (isAuthenticated) {
    return <Button title="Sign out" onPress={() => signOut()} />
  }
  return <Button title="Sign in with YouVersion" onPress={() => signIn()} />
}
```

Calling `useYVAuth()` requires that the surrounding `YouVersionProvider` received an `auth` config — without it the hook throws. Tokens are stored in `expo-secure-store`; profile metadata is cached in MMKV. See [`apps/example`](./apps/example) for a working callback route and Profile tab.

## Sample App

Explore the [`apps/example`](./apps/example) directory for a sample Expo Router app demonstrating:

- Bible reader integration
- Verse actions, including `onCopy` / `onShare` overrides
- Bible card and Scripture display
- Verse of the Day
- PKCE sign-in, OAuth callback handling, and the Profile tab
- Provider and native dependency setup

Set `EXPO_PUBLIC_YOUVERSION_APP_KEY` in your environment or an `.env` file before starting the example app.

To run it:

```bash
git clone https://github.com/youversion/platform-sdk-reactnative-expo.git
cd platform-sdk-reactnative-expo
pnpm install

# Build the dev client (first time)
cd apps/example
pnpm build:ios       # or: pnpm build:android

# Subsequent runs
pnpm exec expo start --dev-client
```

See the [Contributing Guide](./CONTRIBUTING.md) for additional local development setup.

## Documentation

- [React Native (Expo) SDK Guide](https://developers.youversion.com/sdks/react-native-expo/quick-start): quick start and integration guide for this SDK
- [API Documentation](https://developers.youversion.com/overview): REST API reference for advanced integration patterns and endpoints
- [Sample Code](./apps/example): working example app and provider setup

## Contributing

> [!NOTE]
> We are not yet accepting pull requests from external contributors. In the meantime, we welcome you to use the SDK, report bugs via [GitHub Issues](https://github.com/youversion/platform-sdk-reactnative-expo/issues), and share feedback.

For internal development, see the [Contributing Guide](./CONTRIBUTING.md).

## Support

- **Issues**: [GitHub Issues](https://github.com/youversion/platform-sdk-reactnative-expo/issues)
- **Platform Support**: [YouVersion Platform](https://platform.youversion.com/support)

## License

This SDK is licensed under the Apache License 2.0. See [LICENSE](./LICENSE) for details.

---

Made with ❤️ by [YouVersion](https://www.youversion.com)
