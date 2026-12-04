export type KeyboardFrame = {
  screenY: number
  height: number
}

/**
 * Points of the window the keyboard covers. `screenY` is the top of the keyboard
 * in the current window. A resized Android window reports that top at the window
 * bottom, so nothing is covered. Some Android events report `screenY` as 0 and
 * put the size in `height`.
 */
export function keyboardCoveredHeight(
  windowHeight: number,
  keyboard: KeyboardFrame | null,
): number {
  if (keyboard === null) {
    return 0
  }
  const covered = keyboard.screenY <= 0 ? keyboard.height : windowHeight - keyboard.screenY
  return Math.max(0, covered)
}

/**
 * Points of extra list padding so the last row can scroll above the keyboard.
 * The search sheet is already full height, so it cannot rise.
 */
export function searchListKeyboardPadding(
  windowHeight: number,
  bottomInset: number,
  keyboard: KeyboardFrame | null,
): number {
  return Math.max(0, keyboardCoveredHeight(windowHeight, keyboard) - bottomInset)
}
