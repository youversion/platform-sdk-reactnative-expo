---
'@youversion/platform-react-native-expo-core': patch
---

Share one in-flight Bible content request per path, so overlapping reads of the same version do not hit the network twice before the response is stored.
