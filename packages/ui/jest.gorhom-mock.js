'use strict'

/**
 * Shared Gorhom mock for UI tests. NativeSheet default-imports BottomSheet;
 * the official CJS mock is a namespace object unless `__esModule` is set, which
 * React then tries to mount ("got: object"). This factory returns a capturing
 * forwardRef default plus BottomSheetView/Backdrop that keep the testIDs the
 * NativeSheet suite asserts on.
 *
 * `close()` mirrors Gorhom 5.2.x: `onChange(-1)` only when the animated index
 * actually left -1; `onClose` always fires when a close finishes at -1. That
 * matches the interrupted-open path NativeSheet relies on for `onClosed`.
 */

const React = require('react')
const { View } = require('react-native')

const latestBottomSheetProps = {}

/** When true, `snapToIndex` starts an open without completing `onChange`. */
let deferOpenCompletion = false
/** When true, `close()` has no effect while a deferred open has not completed yet. */
let ignoreCloseWhileOpening = false
let pendingOpenCompletion = null
/** When true, `close()` starts a close; `completePendingClose()` finishes it. */
let deferCloseCompletion = false
let pendingCloseCompletion = null
/** When true, `snapToIndex` skips `onChange` if the sheet is already at that index. */
let skipOnChangeWhenSnapToCurrentIndex = false

function clearCapturedProps() {
  for (const key of Object.keys(latestBottomSheetProps)) {
    delete latestBottomSheetProps[key]
  }
}

function resetLatestBottomSheetProps() {
  clearCapturedProps()
  deferOpenCompletion = false
  ignoreCloseWhileOpening = false
  pendingOpenCompletion = null
  deferCloseCompletion = false
  pendingCloseCompletion = null
  skipOnChangeWhenSnapToCurrentIndex = false
}

function setSkipOnChangeWhenSnapToCurrentIndex(value) {
  skipOnChangeWhenSnapToCurrentIndex = Boolean(value)
}

function setDeferOpenCompletion(value) {
  deferOpenCompletion = Boolean(value)
}

function setIgnoreCloseWhileOpening(value) {
  ignoreCloseWhileOpening = Boolean(value)
}

/** Finish a deferred open, the way Gorhom does when the open animation ends. */
function completePendingOpen() {
  const complete = pendingOpenCompletion
  pendingOpenCompletion = null
  complete?.()
}

function setDeferCloseCompletion(value) {
  deferCloseCompletion = Boolean(value)
}

/** Finish a deferred close, the way Gorhom does after the animation ends. */
function completePendingClose() {
  const complete = pendingCloseCompletion
  pendingCloseCompletion = null
  complete?.()
}

const MockBottomSheet = React.forwardRef(
  ({ children, onChange, onAnimate, onClose, ...props }, ref) => {
    // Refresh the captured props bag only — keep per-instance animated index
    // across re-renders so deferred open / interrupted close tests stay valid.
    clearCapturedProps()
    Object.assign(latestBottomSheetProps, { ...props, onChange, onAnimate, onClose })

    const currentIndexRef = React.useRef(-1)
    const pendingOpenIndexRef = React.useRef(null)
    // Latest callbacks, so a deferred close sees the props from after the rerender.
    const callbacksRef = React.useRef({ onChange, onClose })
    callbacksRef.current = { onChange, onClose }

    React.useImperativeHandle(ref, () => ({
      close: () => {
        const currentIndex = currentIndexRef.current
        // Gorhom ignores close() when the sheet is already at the closed position.
        if (currentIndex === -1 && pendingOpenIndexRef.current === null) return
        // Gorhom can also ignore close() early in an opening animation when the
        // sheet is still at its closed position or layout is still settling.
        if (ignoreCloseWhileOpening && pendingOpenIndexRef.current !== null) return
        onAnimate?.(currentIndex >= 0 ? currentIndex : 0, -1)
        pendingOpenIndexRef.current = null
        pendingOpenCompletion = null
        const finish = () => {
          // Gorhom skips onChange when nextIndex === animatedCurrentIndex.
          if (currentIndexRef.current !== -1) {
            currentIndexRef.current = -1
            callbacksRef.current.onChange?.(-1)
          }
          callbacksRef.current.onClose?.()
        }
        if (deferCloseCompletion) {
          pendingCloseCompletion = finish
          return
        }
        finish()
      },
      snapToIndex: (index) => {
        // A parent that reopens mid-close cancels the unfinished close, as Gorhom does.
        pendingCloseCompletion = null
        if (deferOpenCompletion) {
          pendingOpenIndexRef.current = index
          pendingOpenCompletion = () => {
            if (pendingOpenIndexRef.current == null) return
            currentIndexRef.current = pendingOpenIndexRef.current
            pendingOpenIndexRef.current = null
            callbacksRef.current.onChange?.(currentIndexRef.current)
          }
          return
        }
        pendingOpenIndexRef.current = null
        pendingOpenCompletion = null
        const alreadyAtIndex = currentIndexRef.current === index
        currentIndexRef.current = index
        if (!(skipOnChangeWhenSnapToCurrentIndex && alreadyAtIndex)) {
          callbacksRef.current.onChange?.(index)
        }
      },
      /** Test helper: finish a deferred open so the index leaves -1. */
      completeOpen: () => {
        if (pendingOpenIndexRef.current == null) return
        currentIndexRef.current = pendingOpenIndexRef.current
        pendingOpenIndexRef.current = null
        callbacksRef.current.onChange?.(currentIndexRef.current)
      },
    }))
    return React.createElement(View, { testID: 'bottom-sheet' }, children)
  },
)
MockBottomSheet.displayName = 'MockBottomSheet'

function createGorhomMock() {
  const Gorhom = require('@gorhom/bottom-sheet/mock')
  return {
    __esModule: true,
    ...Gorhom,
    default: MockBottomSheet,
    BottomSheetBackdrop: ({ onPress, ...props }) =>
      React.createElement(View, {
        testID: 'bottom-sheet-backdrop',
        ...props,
        onTouchEnd: () => {
          onPress?.()
        },
      }),
    BottomSheetView: ({ children, ...props }) =>
      React.createElement(View, { testID: 'bottom-sheet-view', ...props }, children),
  }
}

module.exports = {
  createGorhomMock,
  latestBottomSheetProps,
  resetLatestBottomSheetProps,
  setDeferOpenCompletion,
  setIgnoreCloseWhileOpening,
  completePendingOpen,
  setDeferCloseCompletion,
  completePendingClose,
  setSkipOnChangeWhenSnapToCurrentIndex,
}
