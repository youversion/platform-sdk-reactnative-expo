/** Kept clear under the status bar, so a tall sheet never reaches it. */
const TOP_GAP = 16
/** Gorhom's default handle row. */
const SHEET_HANDLE_HEIGHT = 24

export type NoteSheetSpace = { bodyMax: number; inputMax: number; listMax: number }

/**
 * Sizes the sheet to fit between the keyboard and the top of the screen. The note
 * field shrinks to its minimum, then the saved list; past that the body scrolls up
 * to `bodyMax`. `fixed` is the body height without the field and the list.
 */
export function noteSheetSpace(layout: {
  windowHeight: number
  topInset: number
  bottomInset: number
  keyboardCovered: number
  fixed: number
  inputHeight: number
  inputMin: number
  inputMax: number
  listMax: number
}): NoteSheetSpace {
  const bodyMax =
    layout.windowHeight -
    layout.keyboardCovered -
    layout.topInset -
    TOP_GAP -
    SHEET_HANDLE_HEIGHT -
    layout.bottomInset
  const room = bodyMax - layout.fixed
  const inputMax = Math.min(layout.inputMax, Math.max(layout.inputMin, room))
  const listMax = Math.min(
    layout.listMax,
    Math.max(0, room - Math.min(layout.inputHeight, inputMax)),
  )
  return { bodyMax: Math.max(0, bodyMax), inputMax, listMax }
}
