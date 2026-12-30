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
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'

import { Button } from '../components/ui/button'
import { Popover } from '../components/ui/popover'
import { useTheme, type Theme } from '../hooks/use-theme'
import { useTokens } from '../hooks/use-tokens'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import { withAlpha } from '../lib/color'
import type { Tokens } from '../theme/index'
import { sansFace } from '../theme/fonts'
import { palette } from '../theme/palette'
import { AaIcon } from '../components/icons/aa-icon'
import { ChevronLeftIcon } from '../components/icons/chevron-left-icon'
import { ChevronRightIcon } from '../components/icons/chevron-right-icon'
import { MoreIcon } from '../components/icons/more-icon'
import { PersonIcon } from '../components/icons/person-icon'
import { MagnifyingGlassIcon } from '../components/icons/magnifying-glass-icon'
import { TransportPlayIcon } from '../components/icons/transport-icons'
import type { ReaderPlayPresentation } from './reader-audio-availability'
import { ReaderAudioToolbarButton } from './reader-audio-toolbar-button'
import type { ReaderLyricsLiveSource } from './use-reader-lyrics'
import { toolbarSlotLayout, useReaderPlayTransition } from './use-reader-play-transition'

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
/** More, and the gap before it, beside the pickers. */
const MORE_ACTION_WIDTH = MORE_HIT + CAPSULE_GAP
const AUDIO_ACTION_WIDTH = 44 + CAPSULE_GAP
/**
 * Chapter capsule floor: both chevrons plus the same minimum used for the
 * version label. Below this the book name has less room than a version code.
 */
const CHAPTER_CAPSULE_MIN = 2 * CHEVRON_HIT + VERSION_LABEL_MIN

function toolbarActionsWidth(showsAudio: boolean, showsSearch: boolean): number {
  let width = MORE_ACTION_WIDTH
  if (showsSearch) {
    width += SEARCH_HIT + CAPSULE_GAP
  }
  if (showsAudio) {
    width += AUDIO_ACTION_WIDTH
  }
  return width
}

/**
 * Width left for the chapter capsule after padding, actions, the version
 * capsule, and the gap between the two capsules.
 */
function chapterCapsuleWidth(rowWidth: number, showsAudio: boolean, showsSearch: boolean): number {
  const versionCapsule = versionLabelWidth(rowWidth, showsAudio, showsSearch) + 2 * VERSION_PADDING
  return (
    rowWidth -
    TOOLBAR_PADDING_START -
    TOOLBAR_PADDING_END -
    toolbarActionsWidth(showsAudio, showsSearch) -
    CAPSULE_GAP -
    versionCapsule
  )
}

/**
 * Move Search into More when Play is showing and keeping the Search button
 * would squeeze the chapter capsule below `CHAPTER_CAPSULE_MIN`.
 * Wide rows, and any row without audio, keep Search on the toolbar.
 */
export function searchMovesToMoreMenu(rowWidth: number, showsAudio = false): boolean {
  if (!showsAudio) {
    return false
  }
  return chapterCapsuleWidth(rowWidth, true, true) < CHAPTER_CAPSULE_MIN
}

/** Phone drawers put Play in Search's slot. Tablets keep both. */
export const READER_TABLET_MIN = 768

export function drawerSearchMovesToMoreMenu(
  rowWidth: number,
  showsAudio: boolean,
  placement: 'top' | 'bottom',
): boolean {
  if (!showsAudio || placement === 'bottom') {
    return false
  }
  if (rowWidth >= READER_TABLET_MIN) {
    return false
  }
  return true
}

/**
 * Swift's `ReaderNavigationPickers` gives the version label a fixed share of the
 * picker row, not its text width, so every version capsule is the same size.
 * When Search sits in More, pass `showsSearch = false` so the freed width
 * returns to the pickers.
 */
export function versionLabelWidth(
  rowWidth: number,
  showsAudio = false,
  showsSearch = true,
): number {
  const actions = toolbarActionsWidth(showsAudio, showsSearch)
  const pickerWidth = rowWidth - TOOLBAR_PADDING_START - TOOLBAR_PADDING_END - actions
  const available = Math.max(0, pickerWidth - PICKER_RESERVED)
  return Math.min(VERSION_LABEL_MAX, Math.max(VERSION_LABEL_MIN, available * VERSION_LABEL_SHARE))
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

/** A 44pt toolbar slot that opens and closes along `progress`, or against it when `inverse`. */
function ToolbarSlot({
  progress,
  inverse = false,
  gapSide,
  testID,
  children,
}: {
  progress: SharedValue<number>
  inverse?: boolean
  gapSide: 'start' | 'end'
  testID: string
  children: ReactNode
}): ReactNode {
  const slotStyle = useAnimatedStyle(() => {
    const open = inverse ? 1 - progress.value : progress.value
    const { margin, ...layout } = toolbarSlotLayout(open, CHEVRON_HIT, CAPSULE_GAP)
    return gapSide === 'start'
      ? { ...layout, marginStart: margin }
      : { ...layout, marginEnd: margin }
  })
  return (
    <Animated.View testID={testID} style={[styles.toolbarSlot, slotStyle]}>
      {children}
    </Animated.View>
  )
}

function ToolbarSearchAction({
  onPress,
  disabled = false,
}: {
  onPress: () => void
  disabled?: boolean
}): ReactNode {
  const tokens = useTokens()
  const { t } = useSdkTranslation()

  return (
    <Pressable
      testID="reader-toolbar-search"
      accessibilityRole="button"
      accessibilityLabel={t('search')}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.search, pressed && styles.searchPressed]}
    >
      <MagnifyingGlassIcon color={tokens.foreground} size={TOOLBAR_ICON_SIZE} />
    </Pressable>
  )
}

function ToolbarMoreMenu({
  showAuth,
  signedIn,
  showSearch,
  onSearchPress,
  onSettingsPress,
  onSignInPress,
  onSignOutPress,
}: {
  showAuth: boolean
  signedIn: boolean
  showSearch: boolean
  onSearchPress: () => void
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
        {showSearch ? (
          <MenuRow
            testID="reader-toolbar-more-search"
            iconTestID="reader-toolbar-more-search-icon"
            onPress={onSearchPress}
            icon={<MagnifyingGlassIcon color={tokens.foreground} size={MENU_ICON_SIZE} />}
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
  /** When set, Play follows this instead of showing only while `onOpenAudio` is set. */
  audioPresentation?: ReaderPlayPresentation
  audioDisabled?: boolean
  /** Drawer mode uses the progress-ring Play button. */
  audioDrawer?: boolean
  audioLive?: ReaderLyricsLiveSource
  audioDrawerOpen?: boolean
  audioSessionOpen?: boolean
  toolbarPlacement?: 'top' | 'bottom'
  /** `actions` is the top Search/More row when the pickers sit on a bottom toolbar. */
  chrome?: 'full' | 'actions' | 'bottom'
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
  audioPresentation,
  audioDisabled = false,
  audioDrawer = false,
  audioLive,
  audioDrawerOpen = false,
  audioSessionOpen = false,
  toolbarPlacement = 'top',
  chrome = 'full',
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
  let presentation: ReaderPlayPresentation = 'hidden'
  if (audioPresentation !== undefined) {
    presentation = audioPresentation
  } else if (onOpenAudio !== undefined) {
    presentation = 'enabled'
  }
  const showsAudio = presentation !== 'hidden' || audioDisabled
  const searchInMore = audioDrawer
    ? drawerSearchMovesToMoreMenu(rowWidth, showsAudio, toolbarPlacement)
    : searchMovesToMoreMenu(rowWidth, showsAudio)
  const playVisible = presentation !== 'hidden'
  const { progress: playProgress, moving: playMoving } = useReaderPlayTransition(
    audioDrawer && playVisible,
  )
  const playSwapsWithSearch =
    audioDrawer && drawerSearchMovesToMoreMenu(rowWidth, true, toolbarPlacement)
  // Size the version capsule as if Play were in, or it jumps when Play arrives. A swap keeps the width by itself.
  const reservesPlay = showsAudio || (audioDrawer && !playSwapsWithSearch)
  const versionWidth =
    versionLabelWidth(rowWidth, reservesPlay, !searchInMore) + 2 * VERSION_PADDING
  const onRowLayout = (event: LayoutChangeEvent): void => {
    setRowWidth(event.nativeEvent.layout.width)
  }

  if (chrome === 'actions') {
    return (
      <View
        testID="reader-toolbar"
        onLayout={onRowLayout}
        style={[styles.row, styles.actionsRow, { backgroundColor: tokens.background }]}
      >
        <View style={styles.headerSpacer} />
        <ToolbarSearchAction onPress={onSearchPress} />
        <ToolbarMoreMenu
          showAuth={showAuth}
          signedIn={signedIn}
          showSearch={false}
          onSearchPress={onSearchPress}
          onSettingsPress={onSettingsPress}
          onSignInPress={onSignInPress}
          onSignOutPress={onSignOutPress}
        />
      </View>
    )
  }

  const playButton =
    audioDrawer && audioLive !== undefined ? (
      playVisible || playMoving ? (
        <ToolbarSlot testID="readerAudioPlaySlot" progress={playProgress} gapSide="end">
          <ReaderAudioToolbarButton
            presentation={presentation}
            live={audioLive}
            drawerOpen={audioDrawerOpen}
            sessionOpen={audioSessionOpen}
            capsule={capsule}
            onPress={() => {
              onOpenAudio?.()
            }}
          />
        </ToolbarSlot>
      ) : null
    ) : onOpenAudio !== undefined || presentation !== 'hidden' ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('audio.play', { defaultValue: 'Play' })}
        accessibilityState={{ disabled: presentation === 'disabled' || audioDisabled }}
        disabled={presentation === 'disabled' || audioDisabled}
        testID="readerAudioOpenLyrics"
        onPress={() => {
          if (presentation === 'disabled' || audioDisabled) {
            return
          }
          onOpenAudio?.()
        }}
        style={({ pressed }) => [
          styles.audio,
          capsule,
          pressed && presentation !== 'disabled' && styles.searchPressed,
          (presentation === 'disabled' || audioDisabled) && styles.audioDisabled,
        ]}
      >
        <TransportPlayIcon color={tokens.foreground} size={16} />
      </Pressable>
    ) : null

  let searchAction: ReactNode = null
  if (playSwapsWithSearch) {
    if (!searchInMore || playMoving) {
      searchAction = (
        <ToolbarSlot
          testID="readerToolbarSearchSlot"
          progress={playProgress}
          inverse
          gapSide="start"
        >
          <ToolbarSearchAction onPress={onSearchPress} disabled={searchInMore} />
        </ToolbarSlot>
      )
    }
  } else if (!searchInMore) {
    searchAction = <ToolbarSearchAction onPress={onSearchPress} />
  }

  return (
    <View
      testID={chrome === 'bottom' ? 'reader-toolbar-bottom' : 'reader-toolbar'}
      onLayout={onRowLayout}
      style={[styles.row, { backgroundColor: tokens.background }]}
    >
      {playButton}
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
      {chrome !== 'bottom' && searchAction}
      {chrome !== 'bottom' ? (
        <ToolbarMoreMenu
          showAuth={showAuth}
          signedIn={signedIn}
          showSearch={searchInMore}
          onSearchPress={onSearchPress}
          onSettingsPress={onSettingsPress}
          onSignInPress={onSignInPress}
          onSignOutPress={onSignOutPress}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  // Centers the button in a slot that is narrower than it mid-swap.
  toolbarSlot: { alignItems: 'center' },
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
  actionsRow: {
    justifyContent: 'flex-end',
  },
  headerSpacer: {
    flex: 1,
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
  audioDisabled: {
    opacity: 0.45,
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
