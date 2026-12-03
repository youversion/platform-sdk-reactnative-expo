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
// Stands in for the passage so the localized sentence can be split around it and the passage set bold.
const PASSAGE_MARK = ''

/** A saved note in the drawer, laid out as the Figma frame. Display-only; editing lands with its own ticket. */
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
  const age = relativeAge(note.updated_dt ?? note.created_dt, now, i18n.language)
  const color = note.color == null || note.color.length === 0 ? null : note.color
  const [before, after] = t('notesAddedNoteOnPassage', { passage: PASSAGE_MARK }).split(PASSAGE_MARK)
  const regular = sansFace(tokens.fontFamily.sans, 400)
  const [expanded, setExpanded] = useState(false)
  const [overflows, setOverflows] = useState(false)

  return (
    <View testID={`saved-note-${note.id}`} accessible style={[styles.card, surfaceStyle(tokens, theme)]}>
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
      {note.content.length > 0 ? (
        <View style={[styles.panel, { backgroundColor: noteTertiaryFill(theme, tokens) }]}>
          <Text numberOfLines={expanded ? undefined : CONTENT_LINES} style={[styles.content, regular]}>
            {note.content}
          </Text>
          {/* An unclamped copy counts the lines; Android's onTextLayout only reports the visible ones. */}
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
          {overflows ? (
            // The card reads the whole note to a screen reader, so the toggle is for sighted users.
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
                {expanded ? (
                  // oxlint-disable-next-line i18next/no-literal-string -- no shared "Less" string yet
                  'Less'
                ) : (
                  // Borrows the overflow menu's "More" until notes get their own key.
                  t('moreMenuAriaLabel')
                )}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {color === null && age === null ? null : (
        <View style={styles.footer}>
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

// A lifted white card on the sheet. Dark has no luminance for a shadow, so it steps the fill up instead.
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
