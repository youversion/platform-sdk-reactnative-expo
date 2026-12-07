---
'@youversion/platform-react-native-expo-core': patch
'@youversion/platform-react-native-expo-ui': patch
---

Update `@youversion/platform-core` and `@youversion/platform-react-ui` to 3.2.0. `useNotes().create` now accepts empty `content` when the note has a `passage`, so Save on a selection with no text sends the passage without note text. The Platform API does not accept that yet: it returns HTTP 400 until a server fix ships, and the composer shows its generic error.
