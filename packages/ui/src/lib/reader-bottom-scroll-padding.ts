/** Standard iOS UITabBar content height — tab bar is a native overlay, not in safe-area insets. */
export const IOS_TAB_BAR_CLEARANCE = 49

/** Extra space so copyright doesn't sit flush against the bar. */
export const READER_SCROLL_END_GAP = 16

export type ReaderBottomScrollPaddingPlatform =
  | 'ios'
  | 'android'
  | 'web'
  | 'windows'
  | 'macos'
  | 'default'

export function computeReaderBottomScrollPadding(
  bottomSafeArea: number,
  platform: ReaderBottomScrollPaddingPlatform = 'default',
): number {
  if (platform === 'ios') {
    return IOS_TAB_BAR_CLEARANCE + bottomSafeArea + READER_SCROLL_END_GAP
  }
  // Android NativeTabs wraps screens in bottom SafeAreaView; only add a small gap when needed.
  if (platform === 'android') {
    if (bottomSafeArea > 0) {
      return READER_SCROLL_END_GAP
    }
    return 0
  }
  return 0
}

/**
 * Chapter-end padding for the current chrome. `toolbarBelowChapter` means the bottom toolbar already
 * holds the chapter above the tab bar. `openDrawerOverlap` is how much of the chapter the open drawer
 * covers, or null when it is closed.
 */
export function readerChapterEndPadding({
  bottomSafeArea,
  platform,
  toolbarBelowChapter,
  openDrawerOverlap,
}: {
  bottomSafeArea: number
  platform: ReaderBottomScrollPaddingPlatform
  toolbarBelowChapter: boolean
  openDrawerOverlap: number | null
}): number {
  const clearance = computeReaderBottomScrollPadding(bottomSafeArea, platform)
  const resting = toolbarBelowChapter ? Math.min(clearance, READER_SCROLL_END_GAP) : clearance
  if (openDrawerOverlap === null) {
    return resting
  }
  // Never below the resting padding, so the chapter does not jump before the drawer is measured.
  return Math.max(resting, openDrawerOverlap + READER_SCROLL_END_GAP)
}

/**
 * iOS Lyrics card gap over the safe area. Under NativeTabs the reader's bottom inset already
 * includes the tab bar (83 pt on iPhone 17 Pro and SE, where Swift's card measured 88 pt).
 */
export const IOS_LYRICS_DOCK_EXTRA = 5

/** Space for Lyrics audio card above native tab bar + home indicator. */
export function readerLyricsBottomChromeInset(
  bottomSafeArea: number,
  platform: ReaderBottomScrollPaddingPlatform = 'default',
): number {
  if (platform === 'ios') {
    return bottomSafeArea + IOS_LYRICS_DOCK_EXTRA
  }
  if (platform === 'android') {
    return bottomSafeArea
  }
  return 0
}
