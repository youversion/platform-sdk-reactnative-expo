import { BottomSheetTextInput } from '@gorhom/bottom-sheet'
import { HIGHLIGHT_COLORS, type Note } from '@youversion/platform-react-native-expo-core'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react'
import {
  ActivityIndicator,
  BackHandler,
  I18nManager,
  Keyboard,
  Pressable,
  StyleSheet,
  type TextInput,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ScrollView } from 'react-native-gesture-handler'
import Animated, {
  FadeIn,
  FadeInDown,
  LayoutAnimationConfig,
  LinearTransition,
  ReduceMotion,
  SlideOutLeft,
  SlideOutRight,
  useReducedMotion,
} from 'react-native-reanimated'

import { Button, Text } from '../components/ui'
import { ThemeContext } from '../hooks/use-theme'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import { withAlpha } from '../lib/color'
import { noteSheetSpace } from '../lib/note-sheet-space'
import { NOTE_SURFACE_TERTIARY, noteTertiaryFill, swatchFill } from '../lib/note-swatch'
import type { NoteDraft } from '../lib/note-draft'
import type { Theme } from '../lib/resolve-theme'
import { keyboardCoveredHeight } from '../lib/keyboard-frame'
import { EASE_OUT } from '../lib/motion'
import { highlightColorNameKey } from '../lib/verse-action-swatches'
import { sansFace } from '../theme/fonts'
import { getTokens } from '../theme/tokens'
import { useKeyboardFrame } from './hooks/use-keyboard-frame'
import { CheckIcon } from './icons/check-icon'
import { ChevronLeftIcon } from './icons/chevron-left-icon'
import { CloseIcon } from './icons/close-icon'
import { BookmarkIcon } from './icons/bookmark-icon'
import { NativeSheet, SHEET_CONTENT_PADDING } from './native-sheet'
import { NoteVisibilityPill } from './note-visibility-pill'
import { SavedNoteCard } from './saved-note-card'
import { SwipeToDelete } from './swipe-to-delete'

const SWATCH_SIZE = 36
const SWATCH_GAP = 8
const ACTIONS_BOTTOM_GAP = 16
const NOTE_INPUT_LINE_HEIGHT = 16
const NOTE_INPUT_PADDING = 16
const NOTE_INPUT_MAX_LINES = 6
const NOTE_INPUT_MAX_HEIGHT = NOTE_INPUT_MAX_LINES * NOTE_INPUT_LINE_HEIGHT + NOTE_INPUT_PADDING * 2
const NOTE_INPUT_MIN_HEIGHT = 48
const BODY_PADDING = 22
const EDGE_INSET = BODY_PADDING + SHEET_CONTENT_PADDING
const SAVED_LIST_SHARE = 0.45
const LIST_MOTION_MS = 200
const VIEW_MOTION_MS = 200
// The edit card rises this far as it fades in.
const VIEW_ENTER_OFFSET = 8
// DS icon buttons are 36pt; this brings the touch target to 44.
const ICON_HIT_SLOP = 4

export type SavedNoteItem = { note: Note; passage: string }

export type NoteSheetView = 'create' | 'edit' | 'savedNotes'

const NO_SAVED: readonly SavedNoteItem[] = []

type BibleNoteComposerProps = {
  isOpen: boolean
  view: NoteSheetView
  draft: Pick<NoteDraft, 'title' | 'text' | 'visibility' | 'color'>
  saving: boolean
  canSave?: boolean
  theme: Theme
  onChangeText: (text: string) => void
  onToggleVisibility: () => void
  onSelectColor: (color: string | null) => void
  onDismiss: () => void
  onBack?: () => void
  onSave: () => void
  onDeleteFromEdit?: () => void
  openKey: number
  savedNotes?: readonly SavedNoteItem[]
  savedNotesLoading?: boolean
  savedNotesFailed?: boolean
  onRetrySavedNotes?: () => void
  savedNotesReference?: string
  onEditSaved?: (item: SavedNoteItem) => void
  onDeleteSaved?: (item: SavedNoteItem) => Promise<boolean>
  deletingId?: string | null
  focusNoteId?: string | null
}

export function BibleNoteComposer({
  isOpen,
  view,
  draft,
  saving,
  canSave = true,
  theme,
  onChangeText,
  onToggleVisibility,
  onSelectColor,
  onDismiss,
  onBack,
  onSave,
  onDeleteFromEdit,
  openKey,
  savedNotes = NO_SAVED,
  savedNotesLoading = false,
  savedNotesFailed = false,
  onRetrySavedNotes,
  savedNotesReference = '',
  onEditSaved,
  onDeleteSaved,
  deletingId = null,
}: BibleNoteComposerProps): ReactNode {
  const { t } = useSdkTranslation()
  const reduceMotion = useReducedMotion()
  const { height: windowHeight } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const [typing, setTyping] = useState(false)
  const fieldRef = useRef<TextInput | null>(null)
  const inputRef = useCallback((node: TextInput | null | undefined) => {
    fieldRef.current = node ?? null
  }, [])
  const wasEditing = useRef(false)
  useEffect(() => {
    if (view === 'edit') {
      fieldRef.current?.focus()
    } else if (wasEditing.current) {
      Keyboard.dismiss()
    }
    wasEditing.current = view === 'edit'
  }, [view])
  useEffect(() => {
    if (!isOpen || view !== 'edit' || onBack === undefined) {
      return
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack()
      return true
    })
    return () => subscription.remove()
  }, [isOpen, view, onBack])
  const keyboard = useKeyboardFrame(isOpen && typing && view !== 'savedNotes')
  const showInlineSaved = view === 'create' && savedNotes.length > 0 && draft.text.length === 0
  const [bodyHeight, setBodyHeight] = useState(0)
  const [inputHeight, setInputHeight] = useState(0)
  const [listHeight, setListHeight] = useState(0)
  const savedListVisible = savedNotes.length > 0 && (view === 'savedNotes' || showInlineSaved)
  // Leave the list out of `fixed` in both list views, or its height feeds back into listMax.
  const shownListHeight = savedListVisible ? listHeight : 0
  const space = noteSheetSpace({
    windowHeight,
    topInset: insets.top,
    bottomInset: insets.bottom,
    keyboardCovered: keyboardCoveredHeight(windowHeight, keyboard),
    fixed: bodyHeight - inputHeight - shownListHeight,
    inputHeight,
    inputMin: NOTE_INPUT_MIN_HEIGHT,
    inputMax: NOTE_INPUT_MAX_HEIGHT,
    listMax: windowHeight * SAVED_LIST_SHARE,
  })
  const listBusy = deletingId !== null || saving
  const editLocked = view === 'edit' && deletingId !== null
  const [swipedId, setSwipedId] = useState<string | null>(null)
  // '' after a scroll. Drop it only when neither saved list is on screen.
  if (!savedListVisible && swipedId !== null) {
    setSwipedId(null)
  }
  // The swiped card leaves toward the side it was swiped to.
  const cardExit = (I18nManager.isRTL ? SlideOutRight : SlideOutLeft).duration(LIST_MOTION_MS)
  const listLayout = LinearTransition.duration(LIST_MOTION_MS)
  const now = Date.now()
  const tokens = getTokens(theme)
  const tertiary = noteTertiaryFill(theme, tokens)
  const quietBorder = theme === 'dark' ? tokens.border : NOTE_SURFACE_TERTIARY
  const testId =
    view === 'edit'
      ? 'bible-note-editor'
      : view === 'savedNotes'
        ? 'bible-note-saved-notes'
        : 'bible-note-composer'
  // Opacity only, so it plays under reduced motion too. Back uses it: a return, not an arrival.
  const viewFade = FadeIn.duration(VIEW_MOTION_MS).easing(EASE_OUT).reduceMotion(ReduceMotion.Never)
  const editEnter = reduceMotion
    ? viewFade
    : FadeInDown.duration(VIEW_MOTION_MS)
        .easing(EASE_OUT)
        .withInitialValues({ opacity: 0, transform: [{ translateY: VIEW_ENTER_OFFSET }] })

  return (
    <NativeSheet
      isOpen={isOpen}
      openKey={openKey}
      onClose={onDismiss}
      dismissible={view !== 'edit' && !saving}
      onDismissKeyboardStart={() => {
        Keyboard.dismiss()
      }}
      theme={theme}
      contentStyle={styles.sheetContent}
      enableContentPanningGesture={false}
      keyboardBehavior={view === 'savedNotes' ? 'extend' : 'interactive'}
      keyboardBlurBehavior="restore"
    >
      <ThemeContext.Provider value={theme}>
        <ScrollView
          style={{ maxHeight: view === 'savedNotes' ? undefined : space.bodyMax }}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
        >
          <View
            testID={isOpen ? testId : undefined}
            style={[
              styles.body,
              view === 'edit' && styles.editBody,
              { paddingBottom: view === 'savedNotes' ? 0 : ACTIONS_BOTTOM_GAP },
            ]}
            onLayout={(event) => setBodyHeight(layoutHeight(event))}
          >
            {/* View swaps animate; the sheet's first render does not. */}
            <LayoutAnimationConfig skipEntering>
              <NoteSheetHeader
                view={view}
                entering={viewFade}
                draft={draft}
                saving={saving || editLocked}
                savedNotesReference={savedNotesReference}
                onBack={onBack}
                onClose={onDismiss}
                onToggleVisibility={onToggleVisibility}
                theme={theme}
                tokens={tokens}
              />

              {view === 'edit' ? (
                <Animated.View key="edit" entering={editEnter} style={styles.editCard}>
                  <View style={[styles.editCardInner, { backgroundColor: tokens.card }]}>
                    <View style={styles.editReferenceRow}>
                      {draft.title.length > 0 ? (
                        <Text
                          testID="bible-note-reference"
                          style={[styles.editReference, sansFace(tokens.fontFamily.sans, 700)]}
                        >
                          {draft.title}
                        </Text>
                      ) : null}
                      <NoteVisibilityPill
                        testID="bible-note-visibility"
                        isPublic={draft.visibility === 'public'}
                        theme={theme}
                        disabled={saving || editLocked}
                        onPress={onToggleVisibility}
                      />
                    </View>
                    <NoteTextField
                      inputRef={inputRef}
                      draft={draft}
                      saving={saving || editLocked}
                      editable
                      maxHeight={space.inputMax}
                      tertiary={tertiary}
                      tokens={tokens}
                      onChangeText={onChangeText}
                      onFocus={() => setTyping(true)}
                      onBlur={() => setTyping(false)}
                      onLayout={(event) => setInputHeight(layoutHeight(event))}
                      edit
                    />
                    <ColorSwatches
                      draft={draft}
                      saving={saving || editLocked}
                      quietBorder={quietBorder}
                      tokens={tokens}
                      theme={theme}
                      onSelectColor={onSelectColor}
                    />
                  </View>
                  <View style={styles.editActions}>
                    <Button
                      testID="bible-note-delete"
                      variant="ghost"
                      disabled={saving || editLocked || onDeleteFromEdit === undefined}
                      onPress={onDeleteFromEdit}
                    >
                      <Button.Text style={[styles.deleteLabel, { color: tokens.destructive }]}>
                        {t('notesDelete')}
                      </Button.Text>
                    </Button>
                    <Button
                      testID="bible-note-save"
                      accessibilityLabel={t('notesSave')}
                      disabled={saving || editLocked || !canSave}
                      onPress={onSave}
                      style={{ backgroundColor: tokens.foreground }}
                    >
                      {saving ? (
                        <ActivityIndicator color={tokens.background} />
                      ) : (
                        <Button.Text
                          style={[
                            styles.saveText,
                            sansFace(tokens.fontFamily.sans, 700),
                            { color: tokens.background },
                          ]}
                        >
                          {t('notesSave')}
                        </Button.Text>
                      )}
                    </Button>
                  </View>
                </Animated.View>
              ) : null}

              {view === 'create' ? (
                // Exits are skipped from the removed root down, so the config wraps the whole view.
                <LayoutAnimationConfig skipExiting={deletingId === null}>
                  <Animated.View key="create" entering={viewFade} style={styles.createBlock}>
                    <NoteTextField
                      inputRef={inputRef}
                      draft={draft}
                      saving={saving}
                      editable
                      maxHeight={space.inputMax}
                      tertiary={tertiary}
                      tokens={tokens}
                      onChangeText={onChangeText}
                      onFocus={() => setTyping(true)}
                      onBlur={() => setTyping(false)}
                      onLayout={(event) => setInputHeight(layoutHeight(event))}
                    />
                    <ColorSwatches
                      draft={draft}
                      saving={saving}
                      quietBorder={quietBorder}
                      tokens={tokens}
                      theme={theme}
                      onSelectColor={onSelectColor}
                    />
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
                            style={[
                              styles.saveText,
                              sansFace(tokens.fontFamily.sans, 700),
                              { color: tokens.background },
                            ]}
                          >
                            {t('notesSave')}
                          </Button.Text>
                        )}
                      </Button>
                    </View>
                    {showInlineSaved ? (
                      // Typing hides the list too; only a delete should slide cards out.
                      <LayoutAnimationConfig skipExiting={deletingId === null}>
                        <SavedNotesSection
                          savedNotes={savedNotes}
                          space={space}
                          listBusy={listBusy}
                          swipedId={swipedId}
                          setSwipedId={setSwipedId}
                          cardExit={cardExit}
                          listLayout={listLayout}
                          now={now}
                          theme={theme}
                          onEditSaved={onEditSaved}
                          onDeleteSaved={onDeleteSaved}
                          onListLayout={(event) => setListHeight(layoutHeight(event))}
                        />
                      </LayoutAnimationConfig>
                    ) : null}
                  </Animated.View>
                </LayoutAnimationConfig>
              ) : null}

              {view === 'savedNotes' ? (
                <LayoutAnimationConfig skipExiting={deletingId === null}>
                  <Animated.View key="savedNotes" entering={viewFade}>
                    <SavedNotesSection
                      savedNotes={savedNotes}
                      space={space}
                      listBusy={listBusy}
                      swipedId={swipedId}
                      setSwipedId={setSwipedId}
                      cardExit={cardExit}
                      listLayout={listLayout}
                      now={now}
                      theme={theme}
                      loading={savedNotesLoading && savedNotes.length === 0}
                      failed={savedNotesFailed}
                      onRetry={onRetrySavedNotes}
                      onEditSaved={onEditSaved}
                      onDeleteSaved={onDeleteSaved}
                      onListLayout={(event) => setListHeight(layoutHeight(event))}
                      fullBleed
                    />
                  </Animated.View>
                </LayoutAnimationConfig>
              ) : null}
            </LayoutAnimationConfig>
          </View>
        </ScrollView>
      </ThemeContext.Provider>
    </NativeSheet>
  )
}

function NoteSheetHeader({
  view,
  entering,
  draft,
  saving,
  savedNotesReference,
  onBack,
  onClose,
  onToggleVisibility,
  theme,
  tokens,
}: {
  view: NoteSheetView
  entering?: ComponentProps<typeof Animated.View>['entering']
  draft: Pick<NoteDraft, 'title' | 'text' | 'visibility' | 'color'>
  saving: boolean
  savedNotesReference: string
  onBack?: () => void
  onClose: () => void
  onToggleVisibility: () => void
  theme: Theme
  tokens: ReturnType<typeof getTokens>
}): ReactNode {
  const { t } = useSdkTranslation()
  if (view === 'edit') {
    return (
      <Animated.View
        key="edit-header"
        entering={entering}
        style={[styles.header, styles.editHeader, { borderBottomColor: tokens.border }]}
      >
        <Button
          testID="bible-note-back"
          variant="ghost"
          size="icon"
          accessibilityLabel={t('back')}
          disabled={saving || onBack === undefined}
          onPress={onBack}
          hitSlop={ICON_HIT_SLOP}
        >
          <Button.Icon as={ChevronLeftIcon} size={20} />
        </Button>
        <Text style={[styles.editTitle, sansFace(tokens.fontFamily.sans, 700)]}>
          {t('notesEdit')}
        </Text>
        <NoteSheetCloseButton disabled={saving} onPress={onClose} />
      </Animated.View>
    )
  }
  if (view === 'savedNotes') {
    return (
      <Animated.View key="saved-header" entering={entering} style={styles.header}>
        <View style={styles.titleBlock}>
          <BookmarkIcon color={tokens.foreground} size={24} />
          <Text
            testID="bible-note-saved-reference"
            style={[styles.saveLabel, sansFace(tokens.fontFamily.sans, 700)]}
          >
            {savedNotesReference}
          </Text>
        </View>
        <NoteSheetCloseButton disabled={saving} onPress={onClose} />
      </Animated.View>
    )
  }
  return (
    <Animated.View key="create-header" entering={entering} style={styles.header}>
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
    </Animated.View>
  )
}

function NoteSheetCloseButton({
  disabled,
  onPress,
}: {
  disabled: boolean
  onPress: () => void
}): ReactNode {
  const { t } = useSdkTranslation()
  return (
    <Button
      testID="bible-note-close"
      variant="ghost"
      size="icon"
      accessibilityLabel={t('close')}
      disabled={disabled}
      onPress={onPress}
      hitSlop={ICON_HIT_SLOP}
    >
      <Button.Icon as={CloseIcon} size={16} />
    </Button>
  )
}

function NoteTextField({
  inputRef,
  draft,
  saving,
  editable,
  maxHeight,
  tertiary,
  tokens,
  onChangeText,
  onFocus,
  onBlur,
  onLayout,
  edit = false,
}: {
  inputRef: (node: TextInput | null | undefined) => void
  draft: Pick<NoteDraft, 'text'>
  saving: boolean
  editable: boolean
  maxHeight: number
  tertiary: string
  tokens: ReturnType<typeof getTokens>
  onChangeText: (text: string) => void
  onFocus: () => void
  onBlur: () => void
  onLayout: (event: LayoutChangeEvent) => void
  edit?: boolean
}): ReactNode {
  const { t } = useSdkTranslation()
  return (
    <BottomSheetTextInput
      ref={inputRef}
      testID="bible-note-text"
      value={draft.text}
      onChangeText={onChangeText}
      editable={editable && !saving}
      multiline
      placeholder={t('notesPlaceholder')}
      placeholderTextColor={withAlpha(tokens.mutedForeground, 0.5)}
      style={[
        styles.input,
        edit && styles.editInput,
        sansFace(tokens.fontFamily.sans, 500),
        { color: tokens.foreground, backgroundColor: tertiary, maxHeight },
      ]}
      onLayout={onLayout}
      onFocus={onFocus}
      onBlur={onBlur}
    />
  )
}

function ColorSwatches({
  draft,
  saving,
  quietBorder,
  tokens,
  theme,
  onSelectColor,
}: {
  draft: Pick<NoteDraft, 'color'>
  saving: boolean
  quietBorder: string
  tokens: ReturnType<typeof getTokens>
  theme: Theme
  onSelectColor: (color: string | null) => void
}): ReactNode {
  const { t } = useSdkTranslation()
  return (
    <View testID="bible-note-colors" style={styles.swatches}>
      {HIGHLIGHT_COLORS.map((color) => {
        const selected = draft.color === color
        const nameKey = highlightColorNameKey(color)
        let accessibilityLabel: string
        if (nameKey === undefined) {
          accessibilityLabel = selected
            ? t('clearHighlightAriaLabel')
            : t('applyHighlightAriaLabel')
        } else if (selected) {
          accessibilityLabel = t('removeHighlightAriaLabel', { color: t(nameKey) })
        } else {
          accessibilityLabel = t('addHighlightAriaLabel', { color: t(nameKey) })
        }
        return (
          <Pressable
            key={color}
            testID={`bible-note-color-${color}`}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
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
  )
}

function SavedNotesSection({
  savedNotes,
  space,
  listBusy,
  swipedId,
  setSwipedId,
  cardExit,
  listLayout,
  now,
  theme,
  loading = false,
  failed = false,
  onRetry,
  onEditSaved,
  onDeleteSaved,
  onListLayout,
  fullBleed = false,
}: {
  savedNotes: readonly SavedNoteItem[]
  space: ReturnType<typeof noteSheetSpace>
  listBusy: boolean
  swipedId: string | null
  setSwipedId: (id: string | null) => void
  cardExit: ReturnType<typeof SlideOutLeft.duration>
  listLayout: ReturnType<typeof LinearTransition.duration>
  now: number
  theme: Theme
  loading?: boolean
  failed?: boolean
  onRetry?: () => void
  onEditSaved?: (item: SavedNoteItem) => void
  onDeleteSaved?: (item: SavedNoteItem) => Promise<boolean>
  onListLayout: (event: LayoutChangeEvent) => void
  fullBleed?: boolean
}): ReactNode {
  const { t } = useSdkTranslation()
  const tokens = getTokens(theme)
  if (savedNotes.length === 0) {
    if (loading) {
      return (
        <View testID="bible-note-saved-loading" style={styles.saved}>
          <ActivityIndicator color={tokens.foreground} />
        </View>
      )
    }
    if (failed) {
      return (
        <View testID="bible-note-saved-error" style={styles.savedError}>
          <Text variant="muted">{t('generic.requestErrorBody')}</Text>
          <Button testID="bible-note-saved-retry" variant="outline" onPress={onRetry}>
            <Button.Text>{t('retry')}</Button.Text>
          </Button>
        </View>
      )
    }
    return null
  }
  return (
    <View testID="bible-note-saved" style={[styles.saved, fullBleed && styles.savedFullBleed]}>
      <View style={[styles.divider, { backgroundColor: tokens.border }]} />
      <Text
        testID="bible-note-saved-heading"
        accessibilityRole="header"
        style={[styles.savedHeading, sansFace(tokens.fontFamily.sans, 700)]}
      >
        {t('notesPreviouslySaved')}
      </Text>
      <ScrollView
        testID="bible-note-saved-list"
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        style={[styles.savedScroll, { maxHeight: space.listMax }]}
        onLayout={onListLayout}
        onScrollBeginDrag={() => setSwipedId('')}
        contentContainerStyle={styles.savedList}
      >
        {savedNotes.map((item) => {
          const { note, passage } = item
          const card = (
            <View style={styles.savedRow}>
              <SavedNoteCard
                note={note}
                passage={passage}
                now={now}
                theme={theme}
                disabled={listBusy}
                onEdit={onEditSaved === undefined ? undefined : () => onEditSaved(item)}
                onDelete={
                  onDeleteSaved === undefined
                    ? undefined
                    : () => {
                        void onDeleteSaved(item)
                      }
                }
              />
            </View>
          )
          return (
            <Animated.View key={note.id} exiting={cardExit} layout={listLayout}>
              {onDeleteSaved === undefined ? (
                card
              ) : (
                <SwipeToDelete
                  testID={`saved-note-swipe-${note.id}`}
                  label={t('notesDelete')}
                  disabled={listBusy}
                  keepOpen={swipedId === null || swipedId === note.id}
                  onSwipeStart={() => setSwipedId(note.id)}
                  onDelete={() => onDeleteSaved(item)}
                >
                  {card}
                </SwipeToDelete>
              )}
            </Animated.View>
          )
        })}
      </ScrollView>
    </View>
  )
}

function layoutHeight(event: LayoutChangeEvent): number {
  return Math.round(event.nativeEvent.layout.height)
}

const styles = StyleSheet.create({
  sheetContent: {
    paddingHorizontal: 0,
  },
  body: {
    paddingHorizontal: EDGE_INSET,
    gap: 16,
  },
  // Matches body's gap, which the wrapper would otherwise drop between its children.
  createBlock: {
    gap: 16,
  },
  editBody: {
    gap: 12,
    backgroundColor: 'transparent',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
  },
  editHeader: {
    alignItems: 'center',
    marginHorizontal: -EDGE_INSET,
    paddingHorizontal: EDGE_INSET,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  editTitle: {
    flex: 1,
    fontSize: 16,
    lineHeight: 20,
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
  editReferenceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  editReference: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    lineHeight: 20,
  },
  editCard: {
    gap: 12,
  },
  editCardInner: {
    borderRadius: 16,
    padding: 12,
    gap: 16,
  },
  input: {
    minHeight: NOTE_INPUT_MIN_HEIGHT,
    borderRadius: 8,
    paddingHorizontal: NOTE_INPUT_PADDING,
    paddingVertical: NOTE_INPUT_PADDING,
    fontSize: 13,
    lineHeight: NOTE_INPUT_LINE_HEIGHT,
    textAlignVertical: 'top',
  },
  editInput: {
    fontSize: 16,
    maxHeight: NOTE_INPUT_MAX_HEIGHT,
  },
  swatches: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SWATCH_GAP,
    flexWrap: 'wrap',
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
  editActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  cancel: {
    fontSize: 16,
    lineHeight: 24,
  },
  deleteLabel: {
    fontSize: 16,
    lineHeight: 24,
  },
  saved: {
    gap: 4,
  },
  savedError: {
    alignItems: 'center',
    gap: 16,
  },
  savedFullBleed: {
    marginTop: 4,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: -BODY_PADDING,
    marginBottom: 12,
  },
  savedHeading: {
    fontSize: 16,
    lineHeight: 20,
  },
  savedScroll: {
    marginHorizontal: -EDGE_INSET,
  },
  savedList: {
    gap: 16,
    paddingVertical: 14,
  },
  savedRow: {
    paddingHorizontal: EDGE_INSET,
  },
  saveText: {
    fontSize: 15,
    lineHeight: 20,
  },
})
