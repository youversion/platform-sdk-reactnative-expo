---
'@youversion/platform-react-native-expo-ui': patch
---

Version and chapter pickers follow their props without copying those props into state from an effect, so a pick in progress is not replaced a render later.
