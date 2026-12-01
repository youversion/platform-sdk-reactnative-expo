---
'@youversion/platform-react-native-expo-core': minor
---

Add video detail, organization playlists, dedicated video search, and ID-only video hits on unified search. Call `useVideos().get` for a video, `usePlaylists()` for a collection or one playlist, and `useSearch().videos` for video search. Unified search results now include a `videos` array of opaque ids. A typed `UseSearchResult` stub now needs a `videos` key.
