import { useState, type ReactNode } from 'react'
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import type { BoxShadowValue, LayoutChangeEvent, TextStyle, ViewStyle } from 'react-native'

import { Button } from '../components/ui/button'
import { Popover } from '../components/ui/popover'
import { useTheme, type Theme } from '../hooks/use-theme'
import { useTokens } from '../hooks/use-tokens'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import { withAlpha } from '../lib/color'
import type { Tokens } from '../theme'
import { sansFace } from '../theme/fonts'
import { palette } from '../theme/palette'
import { AaIcon } from './icons/aa-icon'
import { ChevronLeftIcon } from './icons/chevron-left-icon'
import { ChevronRightIcon } from './icons/chevron-right-icon'
import { MoreIcon } from './icons/more-icon'
import { PersonIcon } from './icons/person-icon'
import { SearchIcon } from './icons/search-icon'
import { TransportPlayIcon } from './icons/transport-icons'

// Swift sets the picker labels in `.subheadline` (15/20). Inter ships no
// semibold face, so bold is the closest registered weight.
const LABEL_FONT_SIZE = 15
const LABEL_LINE_HEIGHT = 20
const LABEL_INSET = 2

function boldLabelStyle(tokens: Tokens): TextStyle {
  return {
    ...sansFace(tokens.fontFamily.sans, 700),
    fontSize: LABEL_FONT_SIZE,
    lineHeight: LABEL_LINE_HEIGHT,
    textAlign: 'center',
    // Android fits ellipsized text edge to edge and clips bold glyph overhang.
    paddingHorizontal: LABEL_INSET,
  }
}

/** Reader bar labels do not grow past the size in the style. */
const READER_BAR_MAX_FONT_SCALE = 1
const CHEVRON_HIT = 44
const CAPSULE_MIN_HEIGHT = 44
const CAPSULE_GAP = 8
const TOOLBAR_PADDING_START = 16
const TOOLBAR_PADDING_END = 12
const MENU_ICON_SIZE = 20
const TOOLBAR_ICON_SIZE = 24
const MORE_HIT = 44
const SEARCH_HIT = 44
const VERSION_PADDING = 8
const VERSION_LABEL_MIN = 44
const VERSION_LABEL_MAX = 80
const VERSION_LABEL_SHARE = 0.35
/** Both chevrons, the gap between capsules, and the version padding. */
const PICKER_RESERVED = 2 * CHEVRON_HIT + CAPSULE_GAP + 2 * VERSION_PADDING
/** Search, More, and the gaps before each, beside the pickers. */
const SEARCH_ACTION_WIDTH = SEARCH_HIT + CAPSULE_GAP
const MORE_ACTION_WIDTH = MORE_HIT + CAPSULE_GAP
const AUDIO_ACTION_WIDTH = 44 + CAPSULE_GAP
/** The chapter target a 360pt reader had before Play; narrower than this, Search moves into More. */
const CHAPTER_TARGET_MIN = 72

/**
 * Swift's `ReaderNavigationPickers` gives the version label a fixed share of the
 * picker row, not its text width, so every version capsule is the same size.
 */
export function versionLabelWidth(rowWidth: number, showsAudio = false, showsSearch = true): number {
  const pickerWidth = pickerRowWidth(rowWidth, showsAudio, showsSearch)
  const available = Math.max(0, pickerWidth - PICKER_RESERVED)
  return Math.min(VERSION_LABEL_MAX, Math.max(VERSION_LABEL_MIN, available * VERSION_LABEL_SHARE))
}

/** Play takes room from the chapter picker; on a narrow reader, Search gives it back by moving into More. */
export function foldsSearchIntoMenu(rowWidth: number, showsAudio: boolean): boolean {
  if (!showsAudio) {
    return false
  }
  return chapterTargetWidth(rowWidth, showsAudio, true) < CHAPTER_TARGET_MIN
}

function chapterTargetWidth(rowWidth: number, showsAudio: boolean, showsSearch: boolean): number {
  const version = versionLabelWidth(rowWidth, showsAudio, showsSearch) + 2 * VERSION_PADDING + CAPSULE_GAP
  return pickerRowWidth(rowWidth, showsAudio, showsSearch) - version - 2 * CHEVRON_HIT
}

function pickerRowWidth(rowWidth: number, showsAudio: boolean, showsSearch: boolean): number {
  const actions =
    MORE_ACTION_WIDTH + (showsSearch ? SEARCH_ACTION_WIDTH : 0) + (showsAudio ? AUDIO_ACTION_WIDTH : 0)
  return rowWidth - TOOLBAR_PADDING_START - TOOLBAR_PADDING_END - actions
}

function MenuRow({
  testID,
  iconTestID,
  onPress,
  icon,
  label,
}: {
  testID: string
  iconTestID: string
  onPress?: () => void
  icon: ReactNode
  label: string
}): ReactNode {
  return (
    <Popover.Close onPress={onPress} testID={testID} style={styles.menuItem}>
      <View testID={iconTestID}>{icon}</View>
      <Popover.Text maxFontSizeMultiplier={READER_BAR_MAX_FONT_SCALE} numberOfLines={1}>
        {label}
      </Popover.Text>
    </Popover.Close>
  )
}

/**
 * Figma's capsule shadow: a tight layer and a wide one, centered on the capsule.
 * Fitted to the design export, not taken from Swift.
 */
const CAPSULE_SHADOW: readonly BoxShadowValue[] = Object.freeze([
  { offsetX: 0, offsetY: 0, blurRadius: 8, color: withAlpha(palette.gray50, 0.22) },
  { offsetX: 0, offsetY: 0, blurRadius: 32, color: withAlpha(palette.gray50, 0.17) },
])

/** White in light, per Figma, rather than Swift's gray `readerButtonPrimaryColor`. */
function capsuleFill(tokens: Tokens, theme: Theme): string {
  if (theme === 'dark') {
    return tokens.muted
  }
  return tokens.background
}

function capsuleStyle(tokens: Tokens, theme: Theme): ViewStyle {
  return {
    backgroundColor: capsuleFill(tokens, theme),
    borderRadius: tokens.radius.full,
    boxShadow: [...CAPSULE_SHADOW],
  }
}

function capsuleClipStyle(tokens: Tokens): ViewStyle {
  return {
    borderRadius: tokens.radius.full,
    overflow: 'hidden',
    flexGrow: 1,
  }
}

function moreHitStyle(tokens: Tokens): ViewStyle {
  return {
    height: MORE_HIT,
    width: MORE_HIT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.full,
  }
}

function ToolbarSpinner({ testID }: { testID: string }): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()

  return (
    <ActivityIndicator
      size="small"
      color={tokens.mutedForeground}
      accessibilityLabel={t('loading')}
      testID={testID}
    />
  )
}

function ChapterContent({
  bookLabel,
  isBookTitleLoading,
  chapter,
}: {
  bookLabel: string
  isBookTitleLoading: boolean
  chapter: string
}): ReactNode {
  const tokens = useTokens()
  const bold = boldLabelStyle(tokens)

  if (isBookTitleLoading) {
    return <ToolbarSpinner testID="reader-toolbar-chapter-loading" />
  }

  if (bookLabel.length > 0) {
    return (
      <Button.Text
        maxFontSizeMultiplier={READER_BAR_MAX_FONT_SCALE}
        numberOfLines={1}
        ellipsizeMode="middle"
        style={bold}
      >
        {`${bookLabel} ${chapter}`}
      </Button.Text>
    )
  }

  return (
    <Button.Text maxFontSizeMultiplier={READER_BAR_MAX_FONT_SCALE} numberOfLines={1} style={bold}>
      {chapter}
    </Button.Text>
  )
}

function VersionContent({
  versionLabel,
  isVersionLoading,
}: {
  versionLabel: string
  isVersionLoading: boolean
}): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()

  if (isVersionLoading) {
    return <ToolbarSpinner testID="reader-toolbar-version-loading" />
  }

  let label = versionLabel
  if (label.length === 0) {
    label = t('selectVersion')
  }
  return (
    <Button.Text
      maxFontSizeMultiplier={READER_BAR_MAX_FONT_SCALE}
      numberOfLines={1}
      ellipsizeMode="middle"
      style={boldLabelStyle(tokens)}
    >
      {label}
    </Button.Text>
  )
}

function ToolbarSearchAction({ onPress }: { onPress: () => void }): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()

  return (
    <Pressable
      testID="reader-toolbar-search"
      accessibilityRole="button"
      accessibilityLabel={t('search')}
      onPress={onPress}
      style={({ pressed }) => [styles.search, pressed && styles.searchPressed]}
    >
      <SearchIcon color={tokens.foreground} size={TOOLBAR_ICON_SIZE} />
    </Pressable>
  )
}

function ToolbarMoreMenu({
  onSearchPress,
  showAuth,
  signedIn,
  onSettingsPress,
  onSignInPress,
  onSignOutPress,
}: {
  /** Set when Search folds into this menu to make room for Play. */
  onSearchPress?: () => void
  showAuth: boolean
  signedIn: boolean
  onSettingsPress: () => void
  onSignInPress?: () => void
  onSignOutPress?: () => void
}): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()

  return (
    <Popover>
      <Popover.Trigger
        testID="reader-toolbar-menu"
        accessibilityLabel={t('moreMenuAriaLabel')}
        style={moreHitStyle(tokens)}
      >
        <MoreIcon color={tokens.foreground} size={TOOLBAR_ICON_SIZE} />
      </Popover.Trigger>
      <Popover.Content align="end" style={styles.menu}>
        {onSearchPress !== undefined ? (
          <MenuRow
            testID="reader-toolbar-search-menu"
            iconTestID="reader-toolbar-search-menu-icon"
            onPress={onSearchPress}
            icon={<SearchIcon color={tokens.foreground} size={MENU_ICON_SIZE} />}
            label={t('search')}
          />
        ) : null}
        <MenuRow
          testID="reader-toolbar-settings"
          iconTestID="reader-toolbar-settings-icon"
          onPress={onSettingsPress}
          icon={<AaIcon color={tokens.foreground} size={MENU_ICON_SIZE} />}
          label={t('fontAndSettings')}
        />
        {showAuth && !signedIn ? (
          <MenuRow
            testID="reader-toolbar-sign-in"
            iconTestID="reader-toolbar-sign-in-icon"
            onPress={onSignInPress}
            icon={<PersonIcon color={tokens.foreground} size={MENU_ICON_SIZE} />}
            label={t('signIn')}
          />
        ) : null}
        {showAuth && signedIn ? (
          <MenuRow
            testID="reader-toolbar-sign-out"
            iconTestID="reader-toolbar-sign-out-icon"
            onPress={onSignOutPress}
            icon={<PersonIcon color={tokens.foreground} size={MENU_ICON_SIZE} />}
            label={t('signOut')}
          />
        ) : null}
      </Popover.Content>
    </Popover>
  )
}

export type BibleReaderToolbarProps = {
  bookLabel: string
  isBookTitleLoading: boolean
  chapter: string
  versionLabel: string
  isVersionLoading: boolean
  showAuth: boolean
  signedIn: boolean
  canGoPrevious: boolean
  canGoNext: boolean
  onPreviousChapterPress: () => void
  onNextChapterPress: () => void
  onChapterPress: () => void
  onVersionPress: () => void
  onSearchPress: () => void
  onSettingsPress: () => void
  onSignInPress?: () => void
  onSignOutPress?: () => void
  onOpenAudio?: () => void
}

export function BibleReaderToolbar({
  bookLabel,
  isBookTitleLoading,
  chapter,
  versionLabel,
  isVersionLoading,
  showAuth,
  signedIn,
  canGoPrevious,
  canGoNext,
  onPreviousChapterPress,
  onNextChapterPress,
  onChapterPress,
  onVersionPress,
  onSearchPress,
  onSettingsPress,
  onSignInPress,
  onSignOutPress,
  onOpenAudio,
}: BibleReaderToolbarProps): ReactNode {
  const tokens = useTokens()
  const theme = useTheme()
  const { t } = useSdkTranslation()
  let chapterAriaLabel = t('changeBibleBookAndChapterAriaLabel')
  if (isBookTitleLoading) {
    chapterAriaLabel = t('loading')
  }
  let versionAriaLabel = t('changeBibleVersionAriaLabel')
  if (isVersionLoading) {
    versionAriaLabel = t('loadingBibleVersionAriaLabel')
  }
  const capsule = capsuleStyle(tokens, theme)
  const clip = capsuleClipStyle(tokens)
  // Seeded with the window width so a full-width reader is right on its first frame.
  const { width: windowWidth } = useWindowDimensions()
  const [rowWidth, setRowWidth] = useState(windowWidth)
  const showsAudio = onOpenAudio !== undefined
  const searchInMenu = foldsSearchIntoMenu(rowWidth, showsAudio)
  const versionWidth = versionLabelWidth(rowWidth, showsAudio, !searchInMenu) + 2 * VERSION_PADDING
  const onRowLayout = (event: LayoutChangeEvent): void => {
    setRowWidth(event.nativeEvent.layout.width)
  }

  return (
    <View
      testID="reader-toolbar"
      onLayout={onRowLayout}
      style={[styles.row, { backgroundColor: tokens.background }]}
    >
      {onOpenAudio !== undefined && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('audio.play', { defaultValue: 'Play' })}
          testID="readerAudioOpenLyrics"
          onPress={onOpenAudio}
          style={({ pressed }) => [styles.audio, capsule, pressed && styles.searchPressed]}
        >
          <TransportPlayIcon color={tokens.foreground} size={16} />
        </Pressable>
      )}
      <View testID="reader-toolbar-chapter-capsule" style={[styles.chapterCapsule, capsule]}>
        <View testID="reader-toolbar-chapter-clip" style={[styles.chapterClip, clip]}>
          <Button
            variant="ghost"
            size="icon"
            disabled={!canGoPrevious}
            onPress={onPreviousChapterPress}
            accessibilityLabel={t('previousChapterAriaLabel')}
            testID="reader-toolbar-previous-chapter"
            style={styles.chevron}
          >
            <Button.Icon as={ChevronLeftIcon} />
          </Button>
          <Button
            variant="ghost"
            size="lg"
            disabled={isBookTitleLoading}
            onPress={onChapterPress}
            accessibilityLabel={chapterAriaLabel}
            accessibilityValue={
              Platform.OS === 'ios' && !isBookTitleLoading && bookLabel
                ? { text: `${bookLabel} ${chapter}` }
                : undefined
            }
            testID="reader-toolbar-chapter"
            style={styles.chapter}
          >
            <ChapterContent
              bookLabel={bookLabel}
              isBookTitleLoading={isBookTitleLoading}
              chapter={chapter}
            />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled={!canGoNext}
            onPress={onNextChapterPress}
            accessibilityLabel={t('nextChapterAriaLabel')}
            testID="reader-toolbar-next-chapter"
            style={styles.chevron}
          >
            <Button.Icon as={ChevronRightIcon} />
          </Button>
        </View>
      </View>
      <View testID="reader-toolbar-version-capsule" style={capsule}>
        <View testID="reader-toolbar-version-clip" style={clip}>
          <Button
            variant="ghost"
            size="lg"
            disabled={isVersionLoading}
            onPress={onVersionPress}
            accessibilityLabel={versionAriaLabel}
            testID="reader-toolbar-version"
            style={[styles.version, { width: versionWidth }]}
          >
            <VersionContent versionLabel={versionLabel} isVersionLoading={isVersionLoading} />
          </Button>
        </View>
      </View>
      {searchInMenu ? null : <ToolbarSearchAction onPress={onSearchPress} />}
      <ToolbarMoreMenu
        onSearchPress={searchInMenu ? onSearchPress : undefined}
        showAuth={showAuth}
        signedIn={signedIn}
        onSettingsPress={onSettingsPress}
        onSignInPress={onSignInPress}
        onSignOutPress={onSignOutPress}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    // Above the chapter below, so the capsule shadow falls onto the page.
    zIndex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingStart: TOOLBAR_PADDING_START,
    paddingEnd: TOOLBAR_PADDING_END,
    gap: CAPSULE_GAP,
  },
  audio: {
    width: CHEVRON_HIT,
    height: CAPSULE_MIN_HEIGHT,
    minHeight: CAPSULE_MIN_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  search: {
    width: SEARCH_HIT,
    height: SEARCH_HIT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchPressed: {
    opacity: 0.8,
  },
  chapterCapsule: {
    flex: 1,
    minWidth: 0,
    minHeight: CAPSULE_MIN_HEIGHT,
  },
  chapterClip: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
    minHeight: CAPSULE_MIN_HEIGHT,
  },
  chevron: {
    height: CHEVRON_HIT,
    width: CHEVRON_HIT,
  },
  chapter: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    minHeight: CAPSULE_MIN_HEIGHT,
    paddingHorizontal: 0,
  },
  version: {
    minHeight: CAPSULE_MIN_HEIGHT,
    paddingHorizontal: VERSION_PADDING,
  },
  menu: {
    width: 220,
    padding: 4,
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  menuItem: {
    justifyContent: 'flex-start',
    width: '100%',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
})
