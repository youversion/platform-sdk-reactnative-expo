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
import { swatchFill } from '../lib/note-swatch'
import type { NoteDraft } from '../lib/note-draft'
import type { Theme } from '../lib/resolve-theme'
import { sansFace } from '../theme/fonts'
import { palette } from '../theme/palette'
import { getTokens } from '../theme/tokens'
import { BookmarkIcon } from './icons/bookmark-icon'
import { CheckIcon } from './icons/check-icon'
import { EyeIcon } from './icons/eye-icon'
import { EyeSlashIcon } from './icons/eye-slash-icon'
import { NativeSheet } from './native-sheet'
import { SavedNoteCard } from './saved-note-card'

const SWATCH_SIZE = 36
const SWATCH_GAP = 8
const SURFACE_TERTIARY = palette.gray10
const ACTIONS_BOTTOM_GAP = 16
const NOTE_INPUT_MAX_HEIGHT = 200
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
  const visibilityLabel = draft.visibility === 'public' ? t('notesPublic') : t('notesPrivate')
  const tertiary = theme === 'dark' ? tokens.muted : SURFACE_TERTIARY
  const quietBorder = theme === 'dark' ? tokens.border : SURFACE_TERTIARY
  const VisibilityIcon = draft.visibility === 'private' ? EyeSlashIcon : EyeIcon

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
            <Pressable
              testID="bible-note-visibility"
              accessibilityRole="button"
              accessibilityLabel={visibilityLabel}
              disabled={saving}
              onPress={onToggleVisibility}
              style={[styles.pill, { borderColor: quietBorder }]}
            >
              <VisibilityIcon color={tokens.foreground} size={16} />
              <Text style={[styles.pillLabel, sansFace(tokens.fontFamily.sans, 500)]}>
                {visibilityLabel}
              </Text>
            </Pressable>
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
              <Text style={[styles.savedHeading, sansFace(tokens.fontFamily.sans, 700)]}>
                {t('notesPreviouslySaved')}
              </Text>
              <ScrollView
                nestedScrollEnabled
                style={{ maxHeight: windowHeight * SAVED_LIST_SHARE }}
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
    paddingHorizontal: 22,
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
  pillLabel: {
    fontSize: 11,
    lineHeight: 16,
  },
  input: {
    minHeight: 48,
    maxHeight: NOTE_INPUT_MAX_HEIGHT,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontSize: 13,
    lineHeight: 16,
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
    gap: 12,
  },
  savedHeading: {
    fontSize: 16,
    lineHeight: 20,
  },
  savedList: {
    gap: 12,
  },
  saveText: {
    fontSize: 15,
    lineHeight: 20,
  },
})
