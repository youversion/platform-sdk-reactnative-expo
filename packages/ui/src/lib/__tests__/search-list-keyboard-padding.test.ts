import {
  keyboardCoveredHeight,
  searchListKeyboardPadding,
} from '../search-list-keyboard-padding'

describe('keyboardCoveredHeight', () => {
  it('is 0 when the keyboard is closed', () => {
    expect(keyboardCoveredHeight(1334, null)).toBe(0)
  })

  it('is the strip from the keyboard top to the window bottom', () => {
    expect(keyboardCoveredHeight(1334, { screenY: 1000, height: 334 })).toBe(334)
  })

  it('is 0 when a resized window already ends at the keyboard', () => {
    expect(keyboardCoveredHeight(1000, { screenY: 1000, height: 334 })).toBe(0)
  })

  it('uses keyboard height when screenY is missing', () => {
    expect(keyboardCoveredHeight(1334, { screenY: 0, height: 300 })).toBe(300)
  })
})

describe('searchListKeyboardPadding', () => {
  it('adds no padding when the keyboard is closed', () => {
    expect(searchListKeyboardPadding(1334, 34, null)).toBe(0)
  })

  it('pads the part of an overlay keyboard that covers the list', () => {
    expect(
      searchListKeyboardPadding(1334, 34, { screenY: 1000, height: 334 }),
    ).toBe(300)
  })

  it('adds no padding when a resized window already ends at the keyboard', () => {
    expect(
      searchListKeyboardPadding(1000, 34, { screenY: 1000, height: 334 }),
    ).toBe(0)
  })

  it('uses keyboard height when screenY is missing', () => {
    expect(searchListKeyboardPadding(1334, 34, { screenY: 0, height: 300 })).toBe(266)
  })
})
