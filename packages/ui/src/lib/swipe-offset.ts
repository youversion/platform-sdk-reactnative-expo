/** How far an open row slides; the Delete button is centered in this space. Matches iOS. */
export const SWIPE_ACTION_WIDTH = 70
const FLING_VELOCITY = 500
// iOS rubber band past the open width: an 85pt overdrag adds about 22pt.
const RUBBER_BAND_LIMIT = 50
const RUBBER_BAND_STIFFNESS = 0.55
// Past the open width the button keeps growing slowly, as on iOS.
const OVERDRAG_SCALE_PER_POINT = 1 / 180

/**
 * The row's offset while dragging. `direction` is the sign of a swipe toward the
 * reading start: -1 (leftward) in LTR, 1 in RTL. Dragging back past rest stays at 0.
 */
export function swipeDragOffset(start: number, translation: number, direction: -1 | 1): number {
  'worklet'
  const raw = (start + translation) * direction
  if (raw <= 0) {
    return 0
  }
  const excess = raw - SWIPE_ACTION_WIDTH
  const travel =
    excess <= 0
      ? raw
      : SWIPE_ACTION_WIDTH +
        (1 - 1 / ((excess * RUBBER_BAND_STIFFNESS) / RUBBER_BAND_LIMIT + 1)) * RUBBER_BAND_LIMIT
  return direction * travel
}

/** Where the row settles on release: a fling decides, else open past half the width. */
export function swipeRestOffset(offset: number, velocity: number, direction: -1 | 1): number {
  'worklet'
  const toward = velocity * direction
  const open =
    toward > FLING_VELOCITY ||
    (toward >= -FLING_VELOCITY && offset * direction > SWIPE_ACTION_WIDTH / 2)
  return open ? direction * SWIPE_ACTION_WIDTH : 0
}

/**
 * The Delete button's scale for a row slid `travel` points. It appears at half the
 * open width, is full size when open, and grows a little on overdrag.
 */
export function swipeActionScale(travel: number): number {
  'worklet'
  const half = SWIPE_ACTION_WIDTH / 2
  if (travel <= half) {
    return 0
  }
  if (travel <= SWIPE_ACTION_WIDTH) {
    return (travel - half) / half
  }
  return 1 + (travel - SWIPE_ACTION_WIDTH) * OVERDRAG_SCALE_PER_POINT
}

/** How far the button's center shifts inward from its open position, to stay centered on overdrag. */
export function swipeActionShift(travel: number): number {
  'worklet'
  return Math.max(0, (travel - SWIPE_ACTION_WIDTH) / 2)
}
