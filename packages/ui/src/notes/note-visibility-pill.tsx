import { type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { Text } from '../components/ui/index'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import { NOTE_SURFACE_TERTIARY } from '../lib/note-swatch'
import type { Theme } from '../lib/resolve-theme'
import { getTokens } from '../theme/tokens'
import { sansFace } from '../theme/fonts'
import { EyeIcon } from '../components/icons/eye-icon'
import { EyeSlashIcon } from '../components/icons/eye-slash-icon'

/** The Private / Public pill: a toggle in the composer, a label on a saved note. */
export function NoteVisibilityPill({
  isPublic,
  theme,
  onPress,
  disabled,
  testID,
}: {
  isPublic: boolean
  theme: Theme
  onPress?: () => void
  disabled?: boolean
  testID?: string
}): ReactNode {
  const { t } = useSdkTranslation()
  const tokens = getTokens(theme)
  const label = isPublic ? t('notesPublic') : t('notesPrivate')
  const Icon = isPublic ? EyeIcon : EyeSlashIcon
  const style = [
    styles.pill,
    { borderColor: theme === 'dark' ? tokens.border : NOTE_SURFACE_TERTIARY },
  ]
  const content = (
    <>
      <Icon color={tokens.foreground} size={16} />
      <Text style={[styles.label, sansFace(tokens.fontFamily.sans, 500)]}>{label}</Text>
    </>
  )

  if (onPress === undefined) {
    return (
      <View testID={testID} style={style}>
        {content}
      </View>
    )
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={style}
    >
      {content}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  pill: {
    borderWidth: 1,
    borderRadius: 40,
    paddingLeft: 8,
    paddingRight: 12,
    paddingVertical: 4,
    height: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  label: {
    fontSize: 11,
    lineHeight: 16,
  },
})
