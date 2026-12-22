---
'@youversion/platform-react-native-expo-ui': patch
---

On Android, highlight and selection backdrops in the native passage now stop at the last word of a wrapped line instead of running over its trailing space, in left-to-right and right-to-left text. A right-to-left last line that ends in a space keeps both edges of the words.
