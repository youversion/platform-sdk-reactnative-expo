import {
  IOS_TAB_BAR_CLEARANCE,
  READER_SCROLL_END_GAP,
  computeReaderBottomScrollPadding,
  readerLyricsBottomChromeInset,
} from '../reader-bottom-scroll-padding'

describe('computeReaderBottomScrollPadding', () => {
  it('adds tab bar clearance, home indicator, and gap on iOS', () => {
    expect(computeReaderBottomScrollPadding(34, 'ios')).toBe(
      IOS_TAB_BAR_CLEARANCE + 34 + READER_SCROLL_END_GAP,
    )
  })

  it('applies tab bar clearance on iOS even when home indicator inset is zero', () => {
    expect(computeReaderBottomScrollPadding(0, 'ios')).toBe(
      IOS_TAB_BAR_CLEARANCE + READER_SCROLL_END_GAP,
    )
  })

  it('returns zero on Android when there is no bottom safe area', () => {
    expect(computeReaderBottomScrollPadding(0, 'android')).toBe(0)
  })

  it('adds only a small gap on Android when bottom safe area is present', () => {
    expect(computeReaderBottomScrollPadding(24, 'android')).toBe(READER_SCROLL_END_GAP)
  })
})

describe('readerLyricsBottomChromeInset', () => {
  // iOS 26 NativeTabs reports 83 inside the tab screen on iPhone 17 Pro and iPhone SE alike.
  it('keeps the 88 pt measured against Swift inside a tab', () => {
    expect(readerLyricsBottomChromeInset(83, 'ios')).toBe(88)
  })

  it('sits just above the home indicator in a host without tabs', () => {
    expect(readerLyricsBottomChromeInset(34, 'ios')).toBe(39)
  })

  it('uses only the home indicator on Android', () => {
    expect(readerLyricsBottomChromeInset(24, 'android')).toBe(24)
  })
})
