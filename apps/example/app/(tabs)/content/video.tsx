import { useVideos, type ContentLibraryVideo } from '@youversion/platform-react-native-expo-core'
import { useTokens } from '@youversion/platform-react-native-expo-ui'
import { Stack, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { LibraryVideoPlayer } from '../../../src/components/library-video-player'
import { openedPlaylistVideo } from '../../../src/lib/opened-videos'
import {
  formatRuntime,
  playbackSourceUrl,
  videoDisplayAspect,
  videoFrameWidth,
  visibleText,
} from '../../../src/lib/playlist-videos'
import { shareImageUrl } from '../../../src/lib/share-image'
import { useContentLanguage } from '../../../src/lib/use-content-language'

const PLAYER_INSET = 20
const PLAYER_MAX_HEIGHT = 0.5

function routeId(value: string | string[] | undefined): string | null {
  if (value === undefined) return null
  if (Array.isArray(value)) return value[0] ?? null
  return value
}

export default function ContentVideoScreen() {
  const tokens = useTokens()
  const { bottom } = useSafeAreaInsets()
  const windowSize = useWindowDimensions()
  const params = useLocalSearchParams<{
    id?: string | string[]
    collection?: string | string[]
  }>()
  const id = routeId(params.id)
  const collectionTitle = visibleText(routeId(params.collection))
  const language = useContentLanguage()
  const videos = useVideos()
  const stored = id === null ? undefined : openedPlaylistVideo(id, language)
  const [fetched, setFetched] = useState<ContentLibraryVideo | null>(null)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [fetching, setFetching] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  useEffect(() => {
    setFetched(null)
    setFetchError(null)
    if (id === null) {
      setFetching(false)
      setFetchError('Video unavailable')
      return
    }
    if (openedPlaylistVideo(id, language) !== undefined) {
      setFetching(false)
      return
    }
    let alive = true
    setFetching(true)
    void videos
      .get(id, { acceptLanguage: language, thumbnailSize: 'card' })
      .then((result) => {
        if (!alive) return
        setFetching(false)
        if (result.ok) {
          setFetched(result.value)
          return
        }
        setFetchError(result.error.message)
      })
      .catch(() => {
        if (!alive) return
        setFetching(false)
        setFetchError('Video unavailable')
      })
    return () => {
      alive = false
    }
  }, [id, language, reloadKey, videos])

  const current = stored ?? fetched
  const playbackUrl = current === null ? null : playbackSourceUrl(current.playback_sources)
  const title = current === null ? null : visibleText(current.title)
  const description = current === null ? null : visibleText(current.description)
  let runtime = ''
  if (current !== null && current.runtime !== null && current.runtime !== undefined) {
    runtime = formatRuntime(current.runtime, false)
  }
  const aspect =
    current === null ? null : videoDisplayAspect(current.thumbnail, current.orientation)
  // The player sits outside the ScrollView, so a full-width 9:16 frame would push its
  // controls off a small screen. Half the window leaves room for the header and tabs.
  const frameWidth =
    aspect === null
      ? 0
      : videoFrameWidth(
          aspect,
          windowSize.width - PLAYER_INSET * 2,
          windowSize.height * PLAYER_MAX_HEIGHT,
        )
  const shareUrl = current?.share_url ?? null
  const canShare = shareUrl !== null && shareUrl.trim() !== ''
  let subtitle = ''
  if (collectionTitle !== null && runtime !== '') subtitle = `${collectionTitle} · ${runtime}`
  else if (collectionTitle !== null) subtitle = collectionTitle
  else subtitle = runtime

  return (
    <View style={[styles.screen, { backgroundColor: tokens.background }]}>
      <Stack.Screen
        options={{
          headerRight: () =>
            canShare ? (
              <Pressable
                accessibilityLabel="Share video"
                accessibilityRole="button"
                onPress={() => {
                  if (shareUrl === null) return
                  void shareImageUrl(shareUrl)
                }}
                style={styles.share}
              >
                <Text style={{ color: tokens.foreground }}>Share</Text>
              </Pressable>
            ) : null,
        }}
      />
      {/* Player sits outside the ScrollView so AVKit mute/volume pans are not stolen. */}
      {aspect !== null ? (
        <View style={styles.playerSlot}>
          <View style={[styles.playerFrame, { width: frameWidth }]}>
            {playbackUrl === null ? (
              <View
                style={[
                  styles.unavailable,
                  { aspectRatio: aspect, backgroundColor: tokens.muted, borderRadius: 8 },
                ]}
              >
                <Text style={[styles.unavailableTitle, { color: tokens.foreground }]}>
                  Video unavailable
                </Text>
              </View>
            ) : (
              <LibraryVideoPlayer aspect={aspect} url={playbackUrl} />
            )}
          </View>
        </View>
      ) : null}
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom + 24 }]}>
        {fetching ? <ActivityIndicator color={tokens.mutedForeground} /> : null}
        {fetchError !== null && current === null ? (
          <View style={styles.errorBlock}>
            <Text style={{ color: tokens.destructive }}>{fetchError}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setReloadKey((key) => key + 1)}
              style={[
                styles.retry,
                { borderColor: tokens.border, borderRadius: tokens.radius.full },
              ]}
            >
              <Text style={{ color: tokens.foreground }}>Retry</Text>
            </Pressable>
          </View>
        ) : null}
        {current === null ? null : (
          <>
            {title === null ? null : (
              <Text style={[styles.title, { color: tokens.foreground }]}>{title}</Text>
            )}
            {subtitle === '' ? null : (
              <Text style={{ color: tokens.mutedForeground }}>{subtitle}</Text>
            )}
            {description === null ? null : (
              <Text style={[styles.description, { color: tokens.foreground }]}>{description}</Text>
            )}
          </>
        )}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  playerSlot: {
    paddingHorizontal: PLAYER_INSET,
    paddingTop: 20,
  },
  playerFrame: {
    alignSelf: 'center',
  },
  content: {
    gap: 16,
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
  },
  description: {
    fontSize: 16,
  },
  unavailable: {
    justifyContent: 'center',
    padding: 16,
    width: '100%',
  },
  unavailableTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  errorBlock: {
    gap: 8,
  },
  retry: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  share: {
    paddingHorizontal: 8,
  },
})
