---
'@youversion/platform-react-native-expo-ui': minor
---

Add opt-in BibleCard play/pause and clip progress (YPE-6945). `expo-audio` is a required peer dependency of the UI package (no longer optional in `peerDependenciesMeta`); add it and the config plugin when upgrading. A native module in this package stops playback at the end of the verse, so rebuild the dev client after upgrading.
