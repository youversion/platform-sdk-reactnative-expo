import { noteSheetSpace } from '../note-sheet-space'

// 844 tall, 47/34 insets: 844 - 47 - 16 - 24 - 34 - 200 = 523 points of room with no keyboard.
const base = {
  windowHeight: 844,
  topInset: 47,
  bottomInset: 34,
  keyboardCovered: 0,
  fixed: 200,
  inputHeight: 48,
  inputMin: 48,
  inputMax: 128,
  listMax: 380,
}

describe('noteSheetSpace', () => {
  it('leaves both caps alone when the sheet fits', () => {
    expect(noteSheetSpace(base)).toEqual({ bodyMax: 723, inputMax: 128, listMax: 380 })
  })

  it('shrinks the list first, after what the field already uses', () => {
    // 523 - 336 = 187 of room; the field holds 48, so 139 is left for the list.
    expect(noteSheetSpace({ ...base, keyboardCovered: 336 })).toEqual({
      bodyMax: 387,
      inputMax: 128,
      listMax: 139,
    })
  })

  it('caps the field at the room left above the keyboard', () => {
    // A small phone: 667 - 20 - 16 - 24 - 0 - 200 - 336 = 71.
    expect(
      noteSheetSpace({
        ...base,
        windowHeight: 667,
        topInset: 20,
        bottomInset: 0,
        keyboardCovered: 336,
        inputHeight: 128,
      }),
    ).toEqual({ bodyMax: 271, inputMax: 71, listMax: 0 })
  })

  it('keeps the field at its minimum and lets the body scroll when even that does not fit', () => {
    // Landscape: 402 - 0 - 16 - 24 - 21 - 220 = 121 of body, under the 200 fixed.
    expect(
      noteSheetSpace({
        ...base,
        windowHeight: 402,
        topInset: 0,
        bottomInset: 21,
        keyboardCovered: 220,
      }),
    ).toEqual({ bodyMax: 121, inputMax: 48, listMax: 0 })
  })
})
