---
'@youversion/platform-react-native-expo-core': patch
'@youversion/platform-react-native-expo-ui': patch
---

Latest callback and value refs that are safe to publish during render now do so, instead of in a follow-up effect (YPE-7110). Auth bootstrap and the highlight queue drain still update their refs after commit, so a suspended render cannot send work to a host the tree never committed. `useHighlights` comments and write-error paths are easier to read (YPE-6552).
