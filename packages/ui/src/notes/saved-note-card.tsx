import type { Note } from '@youversion/platform-react-native-expo-core'
import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

import { Button, Text } from '../components/ui/index'
import { useTokens } from '../hooks/use-tokens'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import { withAlpha } from '../lib/color'
import { EASE_OUT } from '../lib/motion'
import { noteTertiaryFill, swatchFill } from '../lib/note-swatch'
import type { Theme } from '../lib/resolve-theme'
import { relativeAge } from '../lib/relative-age'
import type { Tokens } from '../theme/tokens'
import { sansFace } from '../theme/fonts'
import { NoteVisibilityPill } from './note-visibility-pill'

const DOT_SIZE = 8
const CONTENT_LINES = 6
const PRESS_SCALE = 0.98
const PRESS_IN_MS = 160
const PRESS_OUT_MS = 120
// Matches the DS Button; used instead of scale under reduced motion.
const PRESSED_OPACITY = 0.8
const AnimatedPressable = Animated.createAnimatedComponent(Pressable)
// Splits the localized sentence around the passage so it can be set bold.
const PASSAGE_MARK = ''
/** A saved note in the drawer. A tap opens it in the composer to edit; delete is the row's swipe action. */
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
  /** Opens the note in the composer. */
  onEdit?: () => void
  /** Screen readers reach delete here, since they cannot swipe. */
  onDelete?: () => void
}): ReactNode {
  const tokens = useTokens()
  const { t, i18n } = useSdkTranslation()
  const age = relativeAge(note.updated_dt ?? note.created_dt, now, i18n.language)
  const color = note.color == null || note.color.length === 0 ? null : note.color
  const [before, after] = t('notesAddedNoteOnPassage', { passage: PASSAGE_MARK }).split(
    PASSAGE_MARK,
  )
  const regular = sansFace(tokens.fontFamily.sans, 400)
  const [expanded, setExpanded] = useState(false)
  const [overflows, setOverflows] = useState(false)
  const hasContent = note.content.length > 0
  const reduceMotion = useReducedMotion()
  const pressed = useSharedValue(0)
  const pressStyle = useAnimatedStyle(
    () =>
      reduceMotion
        ? { opacity: 1 - pressed.value * (1 - PRESSED_OPACITY) }
        : { transform: [{ scale: 1 - pressed.value * (1 - PRESS_SCALE) }] },
    [reduceMotion],
  )
  const press = (to: 0 | 1) => {
    pressed.value = reduceMotion
      ? to
      : withTiming(to, { duration: to === 1 ? PRESS_IN_MS : PRESS_OUT_MS, easing: EASE_OUT })
  }
  const accessibilityActions =
    onDelete === undefined ? [] : [{ name: 'delete', label: t('notesDelete') }]

  return (
    <AnimatedPressable
      testID={`saved-note-${note.id}`}
      accessible
      accessibilityRole={onEdit === undefined ? undefined : 'button'}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={(event) => {
        if (!disabled && event.nativeEvent.actionName === 'delete') {
          onDelete?.()
        }
      }}
      disabled={disabled || onEdit === undefined}
      onPress={onEdit}
      onPressIn={() => press(1)}
      onPressOut={() => press(0)}
      style={[styles.card, surfaceStyle(tokens, theme), pressStyle]}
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
          <Text
            numberOfLines={expanded ? undefined : CONTENT_LINES}
            style={[styles.content, regular]}
          >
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
          {overflows ? (
            // Hidden from screen readers, which already get the whole note.
            <Button
              testID={`saved-note-toggle-${note.id}`}
              variant="link"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              hitSlop={8}
              onPress={() => {
                setExpanded((open) => !open)
              }}
              style={styles.toggle}
            >
              {/* Link's primary is red in dark mode; the toggle reads as body text. */}
              <Button.Text
                style={[
                  styles.toggleText,
                  sansFace(tokens.fontFamily.sans, 700),
                  { color: tokens.foreground },
                ]}
              >
                {expanded ? t('showLess') : t('showMore')}
              </Button.Text>
            </Button>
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
    </AnimatedPressable>
  )
}

function surfaceStyle(tokens: Tokens, theme: Theme): ViewStyle {
  if (theme === 'dark') {
    return { backgroundColor: tokens.card }
  }
  return {
    backgroundColor: tokens.background,
    boxShadow: [
      { offsetX: 0, offsetY: 2, blurRadius: 12, color: withAlpha(tokens.foreground, 0.1) },
    ],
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
  // Sized to its label, as the plain text link it replaces.
  toggle: {
    alignSelf: 'flex-start',
    height: 'auto',
    paddingHorizontal: 0,
  },
  toggleText: {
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
