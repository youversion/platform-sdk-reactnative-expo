import { useYVAuthOptional } from '@youversion/platform-react-native-expo-core'
import { useSignOutGuard, useTokens } from '@youversion/platform-react-native-expo-ui'
import { useState } from 'react'
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { grantedPermissionLabels } from '../../src/lib/profile-permissions'

export default function ProfileScreen() {
  const { top, bottom } = useSafeAreaInsets()
  const { background, foreground } = useTokens()

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: top }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: foreground }]}>
        Profile
      </Text>
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.content, { paddingBottom: bottom + 24 }]}
      >
        <ProfileContent />
      </ScrollView>
    </View>
  )
}

function ProfileContent() {
  const auth = useYVAuthOptional()
  const signOut = useSignOutGuard(auth)
  const { background, foreground, mutedForeground, border } = useTokens()

  if (auth === null || auth.isLoading) {
    return (
      <View style={styles.centered}>
        <Text style={[styles.description, { color: mutedForeground }]}>
          {auth === null ? 'Sign-in is not configured.' : 'Loading…'}
        </Text>
      </View>
    )
  }

  if (!auth.isAuthenticated) {
    const signIn = async () => {
      try {
        await auth.signIn()
      } catch (error) {
        console.error('Sign in failed', error)
      }
    }

    return (
      <View style={styles.centered}>
        <Avatar size={96} />
        <View style={styles.intro}>
          <Text accessibilityRole="header" style={[styles.heading, { color: foreground }]}>
            Your profile
          </Text>
          <Text style={[styles.description, { color: mutedForeground }]}>
            Sign in with your YouVersion account to see your profile here.
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void signIn()
          }}
          style={({ pressed }) => [
            styles.button,
            styles.signIn,
            { backgroundColor: foreground },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.label, { color: background }]}>Sign in with YouVersion</Text>
        </Pressable>
      </View>
    )
  }

  const { name, email, avatarUrl } = auth.userInfo ?? {}
  const permissions = grantedPermissionLabels(auth)

  return (
    <View style={styles.signedIn}>
      <View style={styles.account}>
        <Avatar size={64} uri={avatarUrl} />
        <View style={styles.details}>
          <Text style={[styles.name, { color: foreground }]}>
            {name?.trim() || 'YouVersion user'}
          </Text>
          <Text style={[styles.email, { color: mutedForeground }]}>
            {email?.trim() || 'Email unavailable'}
          </Text>
        </View>
      </View>
      <View style={styles.permissions}>
        <Text
          accessibilityRole="header"
          style={[styles.label, styles.sectionLabel, { color: foreground }]}
        >
          Granted permissions
        </Text>
        {permissions.length === 0 && (
          <Text style={[styles.permission, { color: mutedForeground }]}>
            No permissions reported.
          </Text>
        )}
        {permissions.map((permission) => (
          <Text key={permission} style={[styles.permission, { color: foreground }]}>
            {permission}
          </Text>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          void signOut?.()
        }}
        style={({ pressed }) => [
          styles.button,
          styles.signOut,
          { borderColor: border },
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.label, { color: foreground }]}>Sign out</Text>
      </Pressable>
    </View>
  )
}

function Avatar({ size, uri }: { size: number; uri?: string }) {
  const { foreground, muted } = useTokens()
  const [failedUri, setFailedUri] = useState<string>()

  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: muted },
      ]}
    >
      {uri && uri !== failedUri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} onError={() => setFailedUri(uri)} />
      ) : (
        <Image
          source={require('../../assets/person.png')}
          style={styles.person}
          tintColor={foreground}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: {
    fontSize: 34,
    fontWeight: '700',
    paddingHorizontal: 16,
    paddingTop: 48,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 32,
    paddingTop: 16,
  },
  centered: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: 16,
    paddingBottom: 48,
  },
  intro: { alignItems: 'center', gap: 6 },
  heading: { fontSize: 25, fontWeight: '700', textAlign: 'center' },
  description: {
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 220,
    alignSelf: 'center',
  },
  signedIn: { gap: 24 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  details: { flex: 1, gap: 2 },
  name: { fontSize: 20, fontWeight: '500' },
  email: { fontSize: 13 },
  avatar: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  person: { width: 44, height: 44 },
  permissions: { paddingHorizontal: 8, paddingTop: 6, gap: 12 },
  label: { fontSize: 16, fontWeight: '700', lineHeight: 20 },
  sectionLabel: { marginBottom: 8 },
  permission: { fontSize: 16, lineHeight: 20 },
  button: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
  },
  signIn: { marginTop: 8 },
  signOut: { borderWidth: 1 },
  pressed: { opacity: 0.7 },
})
