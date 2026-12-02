---
'@youversion/platform-react-native-expo-ui': minor
'@youversion/platform-react-native-expo-core': minor
---

`BibleReader` marks verses that carry the signed-in user's notes (needs `read_notes`). Tap a marker to open the note composer with a Previously Saved list of every note on that verse. `BibleTextView` takes `onNoteIndicatorPress` to draw the same markers and receive the tapped verse with its notes. Core exports `onNotesChanged`, raised after a `useNotes` create, update, or delete; `useHighlights` re-fetches on it so a colored note repaints its highlight.
