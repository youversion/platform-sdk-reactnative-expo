---
'@youversion/platform-react-native-expo-core': minor
---

`signIn` accepts extra OAuth scopes and merges them with the scopes already configured. Every `signIn` also requests `read_notes` and `write_notes` (including Reader and host sign-in). Defaults include those scopes. `useYVAuth()` exposes `grantedScopes` and `invalidateGrantedScopes` (used after a notes 401/403). `useNotes().create` accepts empty `content`, which saves a passage without note text.
