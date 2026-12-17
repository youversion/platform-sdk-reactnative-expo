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
 * iOS Lyrics card clearance, measured on iPhone 17 Pro against Swift's card. The Lyrics host's
 * bottom edge differs from the tab bar's, so it is not derived from the safe area.
 */
export const IOS_LYRICS_DOCK_CLEARANCE = 88

/** Space for Lyrics audio card above native tab bar + home indicator. */
export function readerLyricsBottomChromeInset(
  bottomSafeArea: number,
  platform: ReaderBottomScrollPaddingPlatform = 'default',
): number {
  if (platform === 'ios') {
    return IOS_LYRICS_DOCK_CLEARANCE
  }
  if (platform === 'android') {
    return bottomSafeArea
  }
  return 0
}
