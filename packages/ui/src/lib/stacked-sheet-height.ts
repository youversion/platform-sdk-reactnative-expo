/** How far below the covered sheet's top a stacked sheet stops, so the covered edge shows. */
export const STACKED_SHEET_GAP = 12
/** Gorhom's default handle row. */
const SHEET_HANDLE_HEIGHT = 24

/**
 * Minimum content height that lifts a stacked sheet to just under the sheet it
 * covers. A sheet already taller, or one pushed up by the keyboard, keeps its height.
 */
export function stackedSheetMinHeight(layout: {
  containerHeight: number
  coveredTop: number
  keyboardCovered: number
}): number {
  return Math.max(
    0,
    layout.containerHeight -
      layout.keyboardCovered -
      layout.coveredTop -
      STACKED_SHEET_GAP -
      SHEET_HANDLE_HEIGHT,
  )
}

/**
 * How far to lift a covered sheet so its top stays just above the sheet stacked on
 * it, as when the keyboard pushes that sheet past it. Zero when it already shows.
 */
export function coveredSheetLift(aboveTop: number, coveredTop: number): number {
  'worklet'
  return Math.min(0, aboveTop - STACKED_SHEET_GAP - coveredTop)
}
