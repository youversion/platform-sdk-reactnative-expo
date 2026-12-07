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
