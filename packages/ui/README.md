![License](https://img.shields.io/badge/license-Apache%202.0-blue)

# @youversion/platform-react-native-expo-ui

Drop-in YouVersion Bible components for React Native (Expo) apps. Chrome, `BibleReader`, `BibleTextView`, footnote sheets, `BibleCard`, and `VerseOfTheDay` draw native text. `BibleTextView` grows with its passage.

## When to use this package

Use `@youversion/platform-react-native-expo-ui` when you need:

- ✅ Pre-built Bible components for Expo: `BibleCard`, `BibleReader`, `BibleChapterPicker`, `BibleTextView`, `VerseOfTheDay`
- ✅ A native Reader toolbar and chapter picker on iOS/Android (chapter, version, Search, settings), version/chapter picker and reader-settings bottom sheets, plus `YouVersionAuthButton`
- ✅ Native verse actions in `BibleReader`: a bottom sheet with Copy and Share (plus highlight colors when `auth` is configured), and `onCopy` / `onShare` overrides
- ✅ Highlights the reader paints for you, including ones made offline — surface them with `onHighlightError`, refetch them with `refreshHighlights()` on the reader's ref
- ✅ A native sign-out confirmation on `YouVersionAuthButton` and the reader, warning when unsent highlights would be lost (`useSignOutGuard` for your own UI)
- ✅ Light/dark theming across every component, from one `YouVersionProvider` at your app root
- ✅ Minimal setup: install, wrap, render

❌ Only need auth or storage APIs, with no UI? Use [@youversion/platform-react-native-expo-core](https://www.npmjs.com/package/@youversion/platform-react-native-expo-core) directly.

## Install

```bash
npx expo install @youversion/platform-react-native-expo-ui @youversion/platform-react-native-expo-core
```

Requires Expo SDK 57 (React Native 0.86), React 19, and a [development build](https://docs.expo.dev/develop/development-builds/introduction/) (not Expo Go — the SDK relies on native modules). Peer dependencies are listed in [`package.json`](./package.json).

Get your App Key at [platform.youversion.com](https://platform.youversion.com/).

## Usage

Keep `GestureHandlerRootView` outside `YouVersionProvider`, then render components inside:

```tsx
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { YouVersionProvider, BibleCard } from '@youversion/platform-react-native-expo-ui'

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <YouVersionProvider appKey="YOUR_APP_KEY">
        <BibleCard reference="JHN.3.16" versionId={3034} />
      </YouVersionProvider>
    </GestureHandlerRootView>
  )
}
```

`audioPlayback` shows a play/pause control once a timed recording exists for the passage. Catalog chapter audio uses MP3 when offered, otherwise HLS. Pass `true` or an options object (`onPlaybackStart`, `onPlaybackStop`, `onPlaybackError`). `audioBibleSelection` picks and orders catalog recordings; changing the selected recordings re-resolves the clip and stops playback on that card. Wrap a list of cards in `BibleCardAudioPlaybackScope` so they share one playback session; audio stops when the playing card unmounts, the scope unmounts, or `active` becomes false (pass screen focus when tabs keep screens mounted). Off-screen rows that stay mounted keep playing until pause, natural end, or another card starts. Playback stops in JavaScript, so the clip can end a little early, and a busy app can let a bit of the next verse play. Install the `expo-audio` peer and add its config plugin to your Expo app (required — see root README peer list), for example `["expo-audio", { "microphonePermission": false, "recordAudioAndroid": false, "enableBackgroundPlayback": false }]`; rebuild native after installing. Expo web does not show the control yet and skips catalog lookups.

The UI `YouVersionProvider` forwards the same optional version filter lists as core (`permittedVersionIds`, `excludedVersionIds`, `permittedLanguageTags`). See the core package README for unset vs `[]`, exclusion wins, and native refuse behavior.

## Documentation and API Reference

- [React Native (Expo) SDK Quick Start](https://developers.youversion.com/sdks/react-native)

## License

This SDK is licensed under [Apache 2.0](./LICENSE).

Licensing information for the Bible versions is available at the [YouVersion Platform](https://platform.youversion.com/) site.
