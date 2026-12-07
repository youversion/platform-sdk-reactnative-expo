import {
  SWIPE_ACTION_WIDTH,
  swipeActionScale,
  swipeActionShift,
  swipeDragOffset,
  swipeRestOffset,
} from '../swipe-offset'

describe('swipe offset', () => {
  it('follows a right-to-left drag in LTR up to the open width', () => {
    expect(swipeDragOffset(0, -40, -1)).toBe(-40)
    expect(swipeDragOffset(0, -SWIPE_ACTION_WIDTH, -1)).toBe(-SWIPE_ACTION_WIDTH)
  })

  it('resists an overdrag past the open width, like iOS', () => {
    const over = -swipeDragOffset(0, -(SWIPE_ACTION_WIDTH + 85), -1) - SWIPE_ACTION_WIDTH
    expect(over).toBeGreaterThan(20)
    expect(over).toBeLessThan(26)
    // It keeps rising but never passes the band's limit.
    expect(-swipeDragOffset(0, -2000, -1)).toBeLessThan(SWIPE_ACTION_WIDTH + 50)
  })

  it('ignores a left-to-right drag in LTR', () => {
    expect(swipeDragOffset(0, 60, -1)).toBe(0)
    // Dragging an open row back past rest closes it, and no further.
    expect(swipeDragOffset(-SWIPE_ACTION_WIDTH, 200, -1)).toBe(0)
  })

  it('mirrors in RTL', () => {
    expect(swipeDragOffset(0, 40, 1)).toBe(40)
    expect(swipeDragOffset(0, -40, 1)).toBe(0)
  })

  it('opens past half the width or on a fling, and closes otherwise', () => {
    expect(swipeRestOffset(-60, 0, -1)).toBe(-SWIPE_ACTION_WIDTH)
    expect(swipeRestOffset(-20, 0, -1)).toBe(0)
    expect(swipeRestOffset(-20, -800, -1)).toBe(-SWIPE_ACTION_WIDTH)
    expect(swipeRestOffset(60, 0, 1)).toBe(SWIPE_ACTION_WIDTH)
  })

  it('closes on a fling back, even from mostly open', () => {
    expect(swipeRestOffset(-60, 800, -1)).toBe(0)
    expect(swipeRestOffset(60, -800, 1)).toBe(0)
  })
})

describe('swipe action button', () => {
  it('hides until half open and reaches full size when open', () => {
    expect(swipeActionScale(0)).toBe(0)
    expect(swipeActionScale(SWIPE_ACTION_WIDTH / 2)).toBe(0)
    expect(swipeActionScale(SWIPE_ACTION_WIDTH * 0.75)).toBeCloseTo(0.5)
    expect(swipeActionScale(SWIPE_ACTION_WIDTH)).toBe(1)
  })

  it('grows a little and stays centered in the open space on overdrag', () => {
    expect(swipeActionScale(SWIPE_ACTION_WIDTH + 22)).toBeCloseTo(1.12, 2)
    expect(swipeActionShift(SWIPE_ACTION_WIDTH)).toBe(0)
    expect(swipeActionShift(SWIPE_ACTION_WIDTH + 22)).toBe(11)
  })
})
