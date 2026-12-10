---
'@youversion/platform-react-native-expo-core': minor
---

Sign in with the `read_notes` and `write_notes` scopes, then list, read, create, update, and delete your notes with `useNotes`.

A list page skips notes the SDK cannot read and keeps the rest of the page and its `next_page_token`. A note with an unreadable `passage` is kept without its passage.

If your app sets version filters directly on `YouVersionPlatformConfiguration` from `@youversion/platform-core`, notes calls that name a Bible version check those filters first. They reject a blocked version before sending the request. Filters passed to `YouVersionProvider` do not affect notes.
