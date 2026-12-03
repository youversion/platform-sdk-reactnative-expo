import { BottomSheetTextInput } from '@gorhom/bottom-sheet'
import { HIGHLIGHT_COLORS, type Note } from '@youversion/platform-react-native-expo-core'
import { type ReactNode } from 'react'
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'

import { Button, Text } from '../components/ui'
import { ThemeContext } from '../hooks/use-theme'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import { withAlpha } from '../lib/color'
import { NOTE_SURFACE_TERTIARY, noteTertiaryFill, swatchFill } from '../lib/note-swatch'
import type { NoteDraft } from '../lib/note-draft'
import type { Theme } from '../lib/resolve-theme'
import { sansFace } from '../theme/fonts'
import { getTokens } from '../theme/tokens'
import { BookmarkIcon } from './icons/bookmark-icon'
import { CheckIcon } from './icons/check-icon'
import { NativeSheet } from './native-sheet'
import { NoteVisibilityPill } from './note-visibility-pill'
import { SavedNoteCard } from './saved-note-card'

const SWATCH_SIZE = 36
const SWATCH_GAP = 8
const ACTIONS_BOTTOM_GAP = 16
const NOTE_INPUT_LINE_HEIGHT = 16
const NOTE_INPUT_PADDING = 16
// A long note scrolls inside the field past six lines, so the colours and Save stay in view.
const NOTE_INPUT_MAX_LINES = 6
const NOTE_INPUT_MAX_HEIGHT = NOTE_INPUT_MAX_LINES * NOTE_INPUT_LINE_HEIGHT + NOTE_INPUT_PADDING * 2
const BODY_PADDING = 22
// The list scrolls under the composer so the input and Save stay on screen.
const SAVED_LIST_SHARE = 0.45

export type SavedNoteItem = { note: Note; passage: string }

const NO_SAVED: readonly SavedNoteItem[] = []

type BibleNoteComposerProps = {
  isOpen: boolean
  draft: NoteDraft
  saving: boolean
  theme: Theme
  onChangeText: (text: string) => void
  onToggleVisibility: () => void
  onSelectColor: (color: string | null) => void
  onDismiss: () => void
  onSave: () => void
  openKey: number
  /** Notes already on the tapped verse, newest first. Hidden while the user types. */
  savedNotes?: readonly SavedNoteItem[]
}

export function BibleNoteComposer({
  isOpen,
  draft,
  saving,
  theme,
  onChangeText,
  onToggleVisibility,
  onSelectColor,
  onDismiss,
  onSave,
  openKey,
  savedNotes = NO_SAVED,
}: BibleNoteComposerProps): ReactNode {
  const { t } = useSdkTranslation()
  const { height: windowHeight } = useWindowDimensions()
  const showSaved = savedNotes.length > 0 && draft.text.length === 0
  const now = Date.now()
  // The sheet portals out of the Reader, so its `theme` must be set inside it.
  const tokens = getTokens(theme)
  const tertiary = noteTertiaryFill(theme, tokens)
  const quietBorder = theme === 'dark' ? tokens.border : NOTE_SURFACE_TERTIARY

  return (
    <NativeSheet
      isOpen={isOpen}
      openKey={openKey}
      onClose={onDismiss}
      onDismissKeyboardStart={() => {
        Keyboard.dismiss()
      }}
      theme={theme}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
    >
      <ThemeContext.Provider value={theme}>
        <View
          testID={isOpen ? 'bible-note-composer' : undefined}
          style={[styles.body, { paddingBottom: ACTIONS_BOTTOM_GAP }]}
        >
          <View style={styles.header}>
            <View style={styles.titleBlock}>
              <BookmarkIcon color={tokens.foreground} size={24} />
              <View style={styles.titles}>
                <Text style={[styles.saveLabel, sansFace(tokens.fontFamily.sans, 700)]}>
                  {t('notesSave')}
                </Text>
                {draft.title.length > 0 ? (
                  <Text
                    testID="bible-note-reference"
                    variant="muted"
                    style={[styles.reference, sansFace(tokens.fontFamily.sans, 500)]}
                  >
                    {draft.title}
                  </Text>
                ) : null}
              </View>
            </View>
            <NoteVisibilityPill
              testID="bible-note-visibility"
              isPublic={draft.visibility === 'public'}
              theme={theme}
              disabled={saving}
              onPress={onToggleVisibility}
            />
          </View>

          <BottomSheetTextInput
            testID="bible-note-text"
            value={draft.text}
            onChangeText={onChangeText}
            editable={!saving}
            multiline
            placeholder={t('notesPlaceholder')}
            placeholderTextColor={withAlpha(tokens.mutedForeground, 0.5)}
            style={[
              styles.input,
              sansFace(tokens.fontFamily.sans, 500),
              { color: tokens.foreground, backgroundColor: tertiary },
            ]}
          />

          <View testID="bible-note-colors" style={styles.swatches}>
            {HIGHLIGHT_COLORS.map((color) => {
              const selected = draft.color === color
              return (
                <Pressable
                  key={color}
                  testID={`bible-note-color-${color}`}
                  accessibilityRole="button"
                  accessibilityLabel={
                    selected ? t('clearHighlightAriaLabel') : t('applyHighlightAriaLabel')
                  }
                  accessibilityState={{ selected }}
                  disabled={saving}
                  onPress={() => onSelectColor(selected ? null : color)}
                  style={[
                    styles.swatch,
                    { backgroundColor: swatchFill(color, theme), borderColor: quietBorder },
                  ]}
                >
                  {selected ? <CheckIcon color={tokens.foreground} size={16} /> : null}
                </Pressable>
              )
            })}
          </View>

          <View style={styles.actions}>
            <Button
              testID="bible-note-cancel"
              variant="ghost"
              disabled={saving}
              onPress={onDismiss}
            >
              <Button.Text style={styles.cancel}>{t('cancel')}</Button.Text>
            </Button>
            <Button
              testID="bible-note-save"
              accessibilityLabel={t('notesSave')}
              disabled={saving}
              onPress={onSave}
              style={{ backgroundColor: tokens.foreground }}
            >
              {saving ? (
                <ActivityIndicator color={tokens.background} />
              ) : (
                <Button.Text
                  style={[styles.saveText, sansFace(tokens.fontFamily.sans, 700), { color: tokens.background }]}
                >
                  {t('notesSave')}
                </Button.Text>
              )}
            </Button>
          </View>

          {showSaved ? (
            <View testID="bible-note-saved" style={styles.saved}>
              <View style={[styles.divider, { backgroundColor: tokens.border }]} />
              <Text style={[styles.savedHeading, sansFace(tokens.fontFamily.sans, 700)]}>
                {t('notesPreviouslySaved')}
              </Text>
              <ScrollView
                nestedScrollEnabled
                style={[styles.savedScroll, { maxHeight: windowHeight * SAVED_LIST_SHARE }]}
                contentContainerStyle={styles.savedList}
              >
                {savedNotes.map(({ note, passage }) => (
                  <SavedNoteCard key={note.id} note={note} passage={passage} now={now} theme={theme} />
                ))}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </ThemeContext.Provider>
    </NativeSheet>
  )
}

const styles = StyleSheet.create({
  body: {
    paddingHorizontal: BODY_PADDING,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
  },
  titleBlock: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    minWidth: 0,
  },
  titles: {
    flexShrink: 1,
  },
  saveLabel: {
    fontSize: 16,
    lineHeight: 20,
  },
  reference: {
    fontSize: 13,
    lineHeight: 16,
  },
  input: {
    minHeight: 48,
    maxHeight: NOTE_INPUT_MAX_HEIGHT,
    borderRadius: 8,
    paddingHorizontal: NOTE_INPUT_PADDING,
    paddingVertical: NOTE_INPUT_PADDING,
    fontSize: 13,
    lineHeight: NOTE_INPUT_LINE_HEIGHT,
    textAlignVertical: 'top',
  },
  swatches: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SWATCH_GAP,
  },
  swatch: {
    width: SWATCH_SIZE,
    height: SWATCH_SIZE,
    borderRadius: SWATCH_SIZE / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  cancel: {
    fontSize: 16,
    lineHeight: 24,
  },
  saved: {
    gap: 4,
  },
  // Full-bleed across the sheet, as in the design: undoes the body's side padding.
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: -BODY_PADDING,
    marginBottom: 12,
  },
  savedHeading: {
    fontSize: 16,
    lineHeight: 20,
  },
  // Runs edge to edge with the padding inside, so the cards' shadows are not clipped.
  savedScroll: {
    marginHorizontal: -BODY_PADDING,
  },
  savedList: {
    gap: 16,
    paddingHorizontal: BODY_PADDING,
    // Room for the card shadow's blur above the first card and below the last.
    paddingVertical: 14,
  },
  saveText: {
    fontSize: 15,
    lineHeight: 20,
  },
})
