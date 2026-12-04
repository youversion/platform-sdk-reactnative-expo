import { keyboardCoveredHeight, type KeyboardFrame } from './keyboard-frame'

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
