---
'@youversion/platform-react-native-expo-ui': minor
---

`BibleReader` lets the signed-in user edit and delete saved notes from the Previously Saved list. Edit opens the note in a second sheet, stacked on the first, with its text, visibility, and color. Save stays disabled until a field changes, and it sends only the changed fields; removing the color clears it. Swipe a saved note to reveal Delete, which asks for confirmation first. Both need `write_notes` and ask to sign in when it is missing. A successful change reloads the notes, markers, and chapter highlights. With the keyboard up, the note sheets keep Save in reach: the note field and saved list shrink, and the sheet scrolls when it still does not fit.
