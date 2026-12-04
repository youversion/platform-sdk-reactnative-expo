import type { Note } from '@youversion/platform-react-native-expo-core'
import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native'

import { Text } from '../components/ui'
import { useTokens } from '../hooks/use-tokens'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import { withAlpha } from '../lib/color'
import { noteTertiaryFill, swatchFill } from '../lib/note-swatch'
import type { Theme } from '../lib/resolve-theme'
import { relativeAge } from '../lib/relative-age'
import type { Tokens } from '../theme/tokens'
import { sansFace } from '../theme/fonts'
import { NoteVisibilityPill } from './note-visibility-pill'

const DOT_SIZE = 8
const CONTENT_LINES = 6
// Splits the localized sentence around the passage so it can be set bold.
const PASSAGE_MARK = ''
// TODO: Replace with a shared localization key once platform-localization adds one.
// Reviewers: ignore this hard-coded English; the key lands in a platform-localization PR.
const EDIT_LABEL = 'Edit'

/** A saved note in the drawer. Edit opens the note in the editor; delete is the row's swipe action. */
export function SavedNoteCard({
  note,
  passage,
  now,
  theme,
  disabled = false,
  onEdit,
  onDelete,
}: {
  note: Note
  passage: string
  now: number
  theme: Theme
  disabled?: boolean
  onEdit?: () => void
  /** Screen readers reach delete here, since they cannot swipe. */
  onDelete?: () => void
}): ReactNode {
  const tokens = useTokens()
  const { t, i18n } = useSdkTranslation()
  const age = relativeAge(note.updated_dt ?? note.created_dt, now, i18n.language)
  const color = note.color == null || note.color.length === 0 ? null : note.color
  const [before, after] = t('notesAddedNoteOnPassage', { passage: PASSAGE_MARK }).split(PASSAGE_MARK)
  const regular = sansFace(tokens.fontFamily.sans, 400)
  const [expanded, setExpanded] = useState(false)
  const [overflows, setOverflows] = useState(false)
  const hasContent = note.content.length > 0
  const accessibilityActions = [
    ...(onEdit === undefined ? [] : [{ name: 'edit', label: EDIT_LABEL }]),
    ...(onDelete === undefined ? [] : [{ name: 'delete', label: t('notesDelete') }]),
  ]
  const editButton =
    onEdit === undefined ? null : (
      // Hidden from screen readers, which use the card's Edit action.
      <Pressable
        testID={`saved-note-edit-${note.id}`}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        hitSlop={8}
        disabled={disabled}
        onPress={onEdit}
      >
        <Text style={[styles.toggle, sansFace(tokens.fontFamily.sans, 700)]}>{EDIT_LABEL}</Text>
      </Pressable>
    )

  return (
    <View
      testID={`saved-note-${note.id}`}
      accessible
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={(event) => {
        if (disabled) {
          return
        }
        if (event.nativeEvent.actionName === 'edit') {
          onEdit?.()
        } else if (event.nativeEvent.actionName === 'delete') {
          onDelete?.()
        }
      }}
      style={[styles.card, surfaceStyle(tokens, theme)]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, regular]}>
          {after === undefined ? (
            t('notesAddedNoteOnPassage', { passage })
          ) : (
            <>
              {before}
              <Text style={sansFace(tokens.fontFamily.sans, 700)}>{passage}</Text>
              {after}
            </>
          )}
        </Text>
        <NoteVisibilityPill isPublic={note.status === 'public'} theme={theme} />
      </View>
      {hasContent ? (
        <View style={[styles.panel, { backgroundColor: noteTertiaryFill(theme, tokens) }]}>
          <Text numberOfLines={expanded ? undefined : CONTENT_LINES} style={[styles.content, regular]}>
            {note.content}
          </Text>
          {/* An unclamped copy counts lines; Android's onTextLayout reports only visible ones. */}
          <Text
            testID={`saved-note-measure-${note.id}`}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
            style={[styles.content, styles.measure, regular]}
            onTextLayout={(event) => {
              setOverflows(event.nativeEvent.lines.length > CONTENT_LINES)
            }}
          >
            {note.content}
          </Text>
          {overflows || editButton !== null ? (
            <View testID={`saved-note-links-${note.id}`} style={styles.links}>
              {overflows ? (
                // Hidden from screen readers, which already get the whole note.
                <Pressable
                  testID={`saved-note-toggle-${note.id}`}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  hitSlop={8}
                  onPress={() => {
                    setExpanded((open) => !open)
                  }}
                >
                  <Text style={[styles.toggle, sansFace(tokens.fontFamily.sans, 700)]}>
                    {expanded ? t('showLess') : t('showMore')}
                  </Text>
                </Pressable>
              ) : (
                <View />
              )}
              {editButton}
            </View>
          ) : null}
        </View>
      ) : null}
      {color === null && age === null && (hasContent || editButton === null) ? null : (
        <View style={styles.footer}>
          {/* A note with no text has no panel, so Edit sits in the footer. */}
          {hasContent ? null : <View testID={`saved-note-footer-start-${note.id}`} style={styles.footerStart}>{editButton}</View>}
          {color === null ? null : (
            <View
              testID={`saved-note-color-${note.id}`}
              style={[styles.dot, { backgroundColor: swatchFill(color, theme) }]}
            />
          )}
          {age === null ? null : (
            <Text variant="muted" style={[styles.age, sansFace(tokens.fontFamily.sans, 500)]}>
              {age}
            </Text>
          )}
        </View>
      )}
    </View>
  )
}

function surfaceStyle(tokens: Tokens, theme: Theme): ViewStyle {
  if (theme === 'dark') {
    return { backgroundColor: tokens.card }
  }
  return {
    backgroundColor: tokens.background,
    boxShadow: [{ offsetX: 0, offsetY: 2, blurRadius: 12, color: withAlpha(tokens.foreground, 0.1) }],
  }
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    padding: 12,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
  },
  panel: {
    padding: 16,
    borderRadius: 8,
    gap: 8,
  },
  content: {
    fontSize: 16,
    lineHeight: 24,
  },
  measure: {
    position: 'absolute',
    top: 16,
    left: 16,
    right: 16,
    opacity: 0,
  },
  links: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerStart: {
    flex: 1,
    alignItems: 'flex-start',
  },
  toggle: {
    fontSize: 13,
    lineHeight: 18,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 4,
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
  },
  age: {
    fontSize: 11,
    lineHeight: 16,
  },
})
