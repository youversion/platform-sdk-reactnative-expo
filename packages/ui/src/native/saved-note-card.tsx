import type { Note } from '@youversion/platform-react-native-expo-core'
import { type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'

import { Text } from '../components/ui'
import { useTokens } from '../hooks/use-tokens'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import type { Theme } from '../lib/resolve-theme'
import { swatchFill } from '../lib/note-swatch'
import { relativeAge } from '../lib/relative-age'
import { sansFace } from '../theme/fonts'
import { EyeIcon } from './icons/eye-icon'
import { EyeSlashIcon } from './icons/eye-slash-icon'

const DOT_SIZE = 12
const CONTENT_LINES = 4

/** A saved note in the drawer. Display-only, as in Swift; editing lands with its own ticket. */
export function SavedNoteCard({
  note,
  passage,
  now,
  theme,
}: {
  note: Note
  passage: string
  now: number
  theme: Theme
}): ReactNode {
  const tokens = useTokens()
  const { t, i18n } = useSdkTranslation()
  const isPublic = note.status === 'public'
  const VisibilityIcon = isPublic ? EyeIcon : EyeSlashIcon
  const age = relativeAge(note.updated_dt ?? note.created_dt, now, i18n.language)
  const color = note.color == null || note.color.length === 0 ? null : note.color

  return (
    <View
      testID={`saved-note-${note.id}`}
      accessible
      style={[styles.card, { borderColor: tokens.border }]}
    >
      <View style={styles.header}>
        {color === null ? null : (
          <View
            testID={`saved-note-color-${note.id}`}
            style={[styles.dot, { backgroundColor: swatchFill(color, theme) }]}
          />
        )}
        <Text numberOfLines={1} style={[styles.title, sansFace(tokens.fontFamily.sans, 700)]}>
          {t('notesAddedNoteOnPassage', { passage })}
        </Text>
      </View>
      {note.content.length > 0 ? (
        <Text numberOfLines={CONTENT_LINES} style={[styles.content, sansFace(tokens.fontFamily.sans, 400)]}>
          {note.content}
        </Text>
      ) : null}
      <View style={styles.meta}>
        <VisibilityIcon color={tokens.mutedForeground} size={14} />
        <Text variant="muted" style={[styles.metaText, sansFace(tokens.fontFamily.sans, 500)]}>
          {isPublic ? t('notesPublic') : t('notesPrivate')}
        </Text>
        {age === null ? null : (
          <Text variant="muted" style={[styles.metaText, sansFace(tokens.fontFamily.sans, 500)]}>
            {`· ${age}`}
          </Text>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 16,
    gap: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
  },
  title: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 16,
  },
  content: {
    fontSize: 13,
    lineHeight: 18,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 11,
    lineHeight: 16,
  },
})
