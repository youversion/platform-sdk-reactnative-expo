import {
  BibleCard,
  BibleCardAudioPlaybackScope,
} from '@youversion/platform-react-native-expo-ui'
import { useIsFocused } from 'expo-router'
import { ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native'

const NIV = 111

export default function BibleCardScreen() {
  const isDark = useColorScheme() === 'dark'
  const isFocused = useIsFocused()

  return (
    <BibleCardAudioPlaybackScope active={isFocused}>
      <ScrollView
        style={[styles.container, { backgroundColor: isDark ? '#000000' : '#f2f2f7' }]}
        contentContainerStyle={styles.content}
      >
        <BibleCard reference="JHN.1.1" versionId={NIV} audioPlayback />

        <View style={styles.labeled}>
          <Text style={[styles.caption, { color: isDark ? '#ebebf5' : '#3c3c43' }]}>
            Anglicised NIV audio
          </Text>
          <BibleCard
            reference="JHN.1.1"
            versionId={NIV}
            showVersionPicker
            audioPlayback
            audioBibleSelection={(passage, recordings) => {
              if (passage.versionId !== NIV) {
                return recordings
              }
              return recordings.filter(
                (recording) =>
                  !recording.dramatized &&
                  recording.title.toLowerCase().includes('anglicised'),
              )
            }}
          />
        </View>

        <BibleCard reference="MAT.1.23" versionId={NIV} showVersionPicker audioPlayback />

        <BibleCard
          reference="MAT.1.24"
          versionId={NIV}
          showVersionPicker
          audioPlayback={{
            buttonBackgroundColor: 'teal',
            progressColor: '#FFC551',
            progressTrackColor: 'gray',
          }}
        />

        <BibleCard reference="GEN.1.8-9" versionId={NIV} showVersionPicker audioPlayback />
      </ScrollView>
    </BibleCardAudioPlaybackScope>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  labeled: {
    gap: 8,
  },
  caption: {
    fontSize: 12,
  },
})
