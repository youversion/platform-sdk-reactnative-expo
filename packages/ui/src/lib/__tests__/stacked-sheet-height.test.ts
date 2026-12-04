import {
  STACKED_SHEET_GAP,
  coveredSheetLift,
  stackedSheetMinHeight,
} from '../stacked-sheet-height'

describe('stackedSheetMinHeight', () => {
  it('reaches to just under the covered sheet, leaving room for the handle', () => {
    const minHeight = stackedSheetMinHeight({
      containerHeight: 874,
      coveredTop: 338,
      keyboardCovered: 0,
    })
    expect(874 - minHeight - 24).toBe(338 + STACKED_SHEET_GAP)
  })

  it('gives up the height the keyboard covers', () => {
    expect(
      stackedSheetMinHeight({ containerHeight: 874, coveredTop: 338, keyboardCovered: 336 }),
    ).toBe(874 - 336 - 338 - STACKED_SHEET_GAP - 24)
  })

  it('never goes below zero', () => {
    expect(
      stackedSheetMinHeight({ containerHeight: 874, coveredTop: 600, keyboardCovered: 336 }),
    ).toBe(0)
  })
})

describe('coveredSheetLift', () => {
  it('stays put while the stacked sheet is below its top', () => {
    expect(coveredSheetLift(338 + STACKED_SHEET_GAP, 338)).toBe(0)
    expect(coveredSheetLift(874, 338)).toBe(0)
  })

  it('rises to just above a stacked sheet the keyboard pushed past it', () => {
    expect(coveredSheetLift(287, 338)).toBe(287 - STACKED_SHEET_GAP - 338)
  })
})
