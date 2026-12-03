import type { ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import type { BoxShadowValue, TextStyle, ViewStyle } from 'react-native'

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

// Swift sets the picker labels in `.subheadline` (15/20). Inter ships no
// semibold face, so bold is the closest registered weight.
const LABEL_FONT_SIZE = 15
const LABEL_LINE_HEIGHT = 20

function boldLabelStyle(tokens: Tokens): TextStyle {
  return {
    ...sansFace(tokens.fontFamily.sans, 700),
    fontSize: LABEL_FONT_SIZE,
    lineHeight: LABEL_LINE_HEIGHT,
    textAlign: 'center',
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
 * Matches Swift's `ReaderNavigationCapsule`: `readerDropShadowColor` (#777777 at 50%)
 * at a further 25%, radius 8, y 3. SwiftUI's radius is half a CSS blur radius.
 */
const CAPSULE_SHADOW: BoxShadowValue = Object.freeze({
  offsetX: 0,
  offsetY: 3,
  blurRadius: 16,
  color: withAlpha(palette.gray28, 0.125),
})

/** Swift's `readerButtonPrimaryColor`: #edebeb light, #353333 dark. */
function capsuleFill(theme: Theme): string {
  if (theme === 'dark') {
    return palette.gray40
  }
  return palette.gray10
}

function capsuleStyle(tokens: Tokens, theme: Theme): ViewStyle {
  return {
    backgroundColor: capsuleFill(theme),
    borderRadius: tokens.radius.full,
    boxShadow: [CAPSULE_SHADOW],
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
  showAuth,
  signedIn,
  onSettingsPress,
  onSignInPress,
  onSignOutPress,
}: {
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

  return (
    <View testID="reader-toolbar" style={[styles.row, { backgroundColor: tokens.background }]}>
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
            style={styles.version}
          >
            <VersionContent versionLabel={versionLabel} isVersionLoading={isVersionLoading} />
          </Button>
        </View>
      </View>
      <ToolbarSearchAction onPress={onSearchPress} />
      <ToolbarMoreMenu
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
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingStart: TOOLBAR_PADDING_START,
    paddingEnd: TOOLBAR_PADDING_END,
    gap: CAPSULE_GAP,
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
    flexShrink: 1,
    maxWidth: 96,
    minWidth: 44,
    minHeight: CAPSULE_MIN_HEIGHT,
    paddingHorizontal: 8,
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
