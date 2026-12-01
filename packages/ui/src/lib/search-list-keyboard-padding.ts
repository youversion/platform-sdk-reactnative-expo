export type KeyboardFrame = {
  screenY: number
  height: number
}

/**
 * How much of the window the keyboard covers from the bottom. `screenY` is the
 * top of the keyboard in the current window. A resized Android window reports
 * that top at the window bottom, so coverage is 0. Some Android events report
 * `screenY` as 0 and put the size in `height`.
 */
export function keyboardCoveredHeight(
  windowHeight: number,
  keyboard: KeyboardFrame | null,
): number {
  if (keyboard === null) {
    return 0
  }
  if (keyboard.screenY <= 0) {
    return Math.max(0, keyboard.height)
  }
  return Math.max(0, windowHeight - keyboard.screenY)
}

export function searchListKeyboardPadding(
  windowHeight: number,
  bottomInset: number,
  keyboard: KeyboardFrame | null,
): number {
  return Math.max(0, keyboardCoveredHeight(windowHeight, keyboard) - bottomInset)
}
