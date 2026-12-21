---
'@youversion/platform-react-native-expo-core': patch
---

`useSearch().videos` treats HTTP 424 as `transient` and keeps the status and message. The service is asking the app to try again. The query is still valid.
