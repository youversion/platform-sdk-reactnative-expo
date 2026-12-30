import { act, render, screen, userEvent } from '@testing-library/react-native'
import { useState, type ReactNode } from 'react'
import { Platform, StyleSheet, Text, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import {
  latestBottomSheetProps,
  completePendingClose,
  completePendingOpen,
  resetLatestBottomSheetProps,
  setDeferCloseCompletion,
  setDeferOpenCompletion,
  setIgnoreCloseWhileOpening,
  setSkipOnChangeWhenSnapToCurrentIndex,
} from '../../../jest.gorhom-mock'
import {
  mockWindowDimensions,
  resetMockWindowDimensions,
} from '../../../jest.window-dimensions-mock'
import { SHEET_MAX_WIDTH } from '../../lib/native-sheet-max-width'
import { SHEET_HANDLE, SHEET_SURFACE, SHEET_TOP_SHADOW } from '../../lib/native-sheet-theme'
import { SDK_POPOVER_HOST_NAME } from '../../lib/sdk-portal-hosts'
import { defaultHookOverrides } from '../../test-utils/default-hook-overrides'
import { resetImpls } from '../../test-utils/install-test-impls'
import { mockBackHandler } from '../../test-utils/mock-back-handler'
import { NativeSheet, NativeSheetProvider, type NativeSheetProps } from '../native-sheet'
import { YouVersionProvider } from '../youversion-provider'

let mockBottomInset = 0
let mockWindowWidth = 390

function SheetProvider({ children }: { children: ReactNode }) {
  mockWindowDimensions.width = mockWindowWidth
  mockWindowDimensions.height = 844
  mockWindowDimensions.scale = 2
  mockWindowDimensions.fontScale = 1
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: mockWindowWidth, height: 844 },
        insets: { top: 0, right: 0, bottom: mockBottomInset, left: 0 },
      }}
    >
      <YouVersionProvider appKey="test-key" hookOverrides={defaultHookOverrides}>
        {children}
      </YouVersionProvider>
    </SafeAreaProvider>
  )
}

function SheetHarness({ isOpen }: { isOpen: boolean }) {
  return (
    <SheetProvider>
      <View>
        <NativeSheet isOpen={isOpen} onClose={() => {}}>
          <Text testID="sheet-content">Sheet content</Text>
        </NativeSheet>
      </View>
    </SheetProvider>
  )
}

function TwoSheetHarness({
  isOpenA,
  isOpenB,
  onCloseA,
  onCloseB,
  dismissibleA = true,
}: {
  isOpenA: boolean
  isOpenB: boolean
  onCloseA: () => void
  onCloseB: () => void
  dismissibleA?: boolean
}) {
  return (
    <SheetProvider>
      <View>
        <NativeSheet isOpen={isOpenA} dismissible={dismissibleA} onClose={onCloseA}>
          <Text testID="sheet-a-content">A</Text>
        </NativeSheet>
        <NativeSheet isOpen={isOpenB} onClose={onCloseB}>
          <Text testID="sheet-b-content">B</Text>
        </NativeSheet>
      </View>
    </SheetProvider>
  )
}

describe('NativeSheetProvider', () => {
  const originalOs = Platform.OS

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: originalOs,
    })
  })

  it('mounts the named sheet host and not the popover host', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'ios',
    })

    render(
      <NativeSheetProvider>
        <Text>child</Text>
      </NativeSheetProvider>,
    )

    expect(screen.getByTestId('portal-host-native-sheet-host')).toBeTruthy()
    expect(screen.queryByTestId(`portal-host-${SDK_POPOVER_HOST_NAME}`)).toBeNull()
    expect(screen.queryByTestId('portal-host-default')).toBeNull()
  })
})

describe('NativeSheet', () => {
  const originalOs = Platform.OS
  const originalVersion = Platform.Version
  const renderLatestBackdrop = () => {
    return latestBottomSheetProps.backdropComponent?.({ animatedIndex: { value: 0 } })
  }

  afterEach(() => {
    resetLatestBottomSheetProps()
    resetMockWindowDimensions()
    mockBottomInset = 0
    mockWindowWidth = 390
    resetImpls()
    jest.restoreAllMocks()
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: originalOs,
    })
    Object.defineProperty(Platform, 'Version', {
      configurable: true,
      enumerable: true,
      value: originalVersion,
    })
  })

  it('keeps inactive Android 12 sheet hosts mounted but inert', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'android',
    })
    Object.defineProperty(Platform, 'Version', {
      configurable: true,
      enumerable: true,
      value: 31,
    })

    mockBottomInset = 24

    const { getByTestId } = render(<SheetHarness isOpen={false} />)

    expect(getByTestId('bottom-sheet', { includeHiddenElements: true })).toBeTruthy()
    expect(getByTestId('sheet-content', { includeHiddenElements: true })).toBeTruthy()
    expect(
      getByTestId('native-sheet-inert-host', { includeHiddenElements: true }).props.pointerEvents,
    ).toBe('none')
    expect(
      getByTestId('native-sheet-inert-host', { includeHiddenElements: true }).props
        .accessibilityElementsHidden,
    ).toBe(true)
    expect(
      getByTestId('native-sheet-inert-host', { includeHiddenElements: true }).props
        .importantForAccessibility,
    ).toBe('no-hide-descendants')
    expect(latestBottomSheetProps.detached).toBe(true)
    expect(latestBottomSheetProps.bottomInset).toBe(24)
    expect(latestBottomSheetProps.containerStyle).toEqual({ transform: [{ translateY: 1000 }] })
    expect(latestBottomSheetProps.handleComponent).toBeNull()
    expect(latestBottomSheetProps.backdropComponent).toEqual(expect.any(Function))
    expect(renderLatestBackdrop()).toBeNull()
    expect(latestBottomSheetProps.backgroundComponent).toBeNull()
    expect(latestBottomSheetProps.enablePanDownToClose).toBe(false)
    expect(latestBottomSheetProps.enableHandlePanningGesture).toBe(false)
    expect(latestBottomSheetProps.enableContentPanningGesture).toBe(false)
    expect(latestBottomSheetProps.accessible).toBe(false)
    expect(latestBottomSheetProps.accessibilityElementsHidden).toBe(true)
    expect(latestBottomSheetProps.importantForAccessibility).toBe('no-hide-descendants')
    expect(
      getByTestId('bottom-sheet-view', { includeHiddenElements: true }).props.pointerEvents,
    ).toBe('none')
    expect(
      getByTestId('bottom-sheet-view', { includeHiddenElements: true }).props
        .accessibilityElementsHidden,
    ).toBe(true)
  })

  it('restores sheet chrome and gestures when Android 12 sheets become active', async () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'android',
    })
    Object.defineProperty(Platform, 'Version', {
      configurable: true,
      enumerable: true,
      value: 31,
    })

    mockBottomInset = 24

    const { getByTestId, rerender } = render(<SheetHarness isOpen={false} />)

    await act(async () => {
      rerender(<SheetHarness isOpen={true} />)
    })

    expect(getByTestId('bottom-sheet')).toBeTruthy()
    expect(getByTestId('sheet-content')).toBeTruthy()
    expect(getByTestId('native-sheet-inert-host').props.pointerEvents).toBe('auto')
    expect(getByTestId('native-sheet-inert-host').props.accessibilityElementsHidden).toBe(false)
    expect(getByTestId('native-sheet-inert-host').props.importantForAccessibility).toBe('auto')
    expect(latestBottomSheetProps.detached).toBe(false)
    expect(latestBottomSheetProps.bottomInset).toBe(0)
    expect(latestBottomSheetProps.containerStyle).toBeUndefined()
    expect(latestBottomSheetProps.handleComponent).toBeUndefined()
    expect(latestBottomSheetProps.backdropComponent).toEqual(expect.any(Function))
    expect(renderLatestBackdrop()).toBeTruthy()
    expect(latestBottomSheetProps.backgroundComponent).toBeUndefined()
    expect(latestBottomSheetProps.enablePanDownToClose).toBe(true)
    expect(latestBottomSheetProps.enableHandlePanningGesture).toBe(true)
    expect(latestBottomSheetProps.enableContentPanningGesture).toBe(true)
    expect(latestBottomSheetProps.accessible).toBe(true)
    expect(latestBottomSheetProps.accessibilityElementsHidden).toBe(false)
    expect(latestBottomSheetProps.importantForAccessibility).toBe('auto')
    expect(getByTestId('bottom-sheet-view').props.pointerEvents).toBe('auto')
    expect(getByTestId('bottom-sheet-view').props.accessibilityElementsHidden).toBe(false)
  })

  it('keeps inactive newer Android sheet hosts mounted but inert', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'android',
    })
    Object.defineProperty(Platform, 'Version', {
      configurable: true,
      enumerable: true,
      value: 34,
    })

    mockBottomInset = 24

    const { getByTestId } = render(<SheetHarness isOpen={false} />)

    expect(getByTestId('bottom-sheet', { includeHiddenElements: true })).toBeTruthy()
    expect(getByTestId('sheet-content', { includeHiddenElements: true })).toBeTruthy()
    expect(latestBottomSheetProps.detached).toBe(true)
    expect(latestBottomSheetProps.bottomInset).toBe(24)
    expect(latestBottomSheetProps.handleComponent).toBeNull()
    expect(latestBottomSheetProps.backdropComponent).toEqual(expect.any(Function))
    expect(renderLatestBackdrop()).toBeNull()
  })

  it('keeps inactive iOS sheet hosts mounted with default chrome to preserve WebView pre-warming', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'ios',
    })

    mockBottomInset = 24

    const { getByTestId } = render(<SheetHarness isOpen={false} />)

    expect(getByTestId('bottom-sheet', { includeHiddenElements: true })).toBeTruthy()
    expect(getByTestId('sheet-content', { includeHiddenElements: true })).toBeTruthy()
    // box-none so the absoluteFill wrapper never swallows taps on the underlying app
    expect(
      getByTestId('native-sheet-inert-host', { includeHiddenElements: true }).props.pointerEvents,
    ).toBe('box-none')
    expect(
      getByTestId('native-sheet-inert-host', { includeHiddenElements: true }).props
        .accessibilityElementsHidden,
    ).toBe(true)
    expect(
      getByTestId('native-sheet-inert-host', { includeHiddenElements: true }).props
        .importantForAccessibility,
    ).toBe('auto')
    expect(latestBottomSheetProps.detached).toBe(false)
    expect(latestBottomSheetProps.bottomInset).toBe(0)
    expect(latestBottomSheetProps.containerStyle).toBeUndefined()
    expect(latestBottomSheetProps.handleComponent).toBeUndefined()
    expect(latestBottomSheetProps.backgroundComponent).toBeUndefined()
    expect(latestBottomSheetProps.backdropComponent).toEqual(expect.any(Function))
    expect(renderLatestBackdrop()).toBeTruthy()
    expect(latestBottomSheetProps.enablePanDownToClose).toBe(true)
    expect(latestBottomSheetProps.enableHandlePanningGesture).toBe(true)
    expect(latestBottomSheetProps.enableContentPanningGesture).toBe(true)
    expect(latestBottomSheetProps.accessible).toBe(false)
    expect(latestBottomSheetProps.accessibilityElementsHidden).toBe(true)
    expect(latestBottomSheetProps.importantForAccessibility).toBe('auto')
    expect(
      getByTestId('bottom-sheet-view', { includeHiddenElements: true }).props.pointerEvents,
    ).toBe('auto')
    expect(
      getByTestId('bottom-sheet-view', { includeHiddenElements: true }).props
        .accessibilityElementsHidden,
    ).toBe(true)
  })

  it('exposes iOS sheet contents to accessibility each time the sheet opens', async () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'ios',
    })

    const { getByTestId, queryByTestId, rerender } = render(<SheetHarness isOpen={false} />)

    const expectAccessibilityState = (hidden: boolean) => {
      const options = { includeHiddenElements: true }
      expect(
        getByTestId('native-sheet-inert-host', options).props.accessibilityElementsHidden,
      ).toBe(hidden)
      expect(latestBottomSheetProps.accessibilityElementsHidden).toBe(hidden)
      expect(getByTestId('bottom-sheet-view', options).props.accessibilityElementsHidden).toBe(
        hidden,
      )
      expect(latestBottomSheetProps.accessible).toBe(false)
      if (hidden) {
        expect(queryByTestId('sheet-content')).toBeNull()
      } else {
        expect(getByTestId('sheet-content')).toBeTruthy()
      }
    }

    expectAccessibilityState(true)
    for (const isOpen of [true, false, true]) {
      await act(async () => {
        rerender(<SheetHarness isOpen={isOpen} />)
      })
      expectAccessibilityState(!isOpen)
    }
  })

  it('themes the sheet background and handle indicator from the theme prop', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'ios',
    })

    render(
      <SheetProvider>
        <View>
          <NativeSheet isOpen={true} onClose={() => {}} theme="dark">
            <Text testID="sheet-content">Sheet content</Text>
          </NativeSheet>
        </View>
      </SheetProvider>,
    )

    expect(latestBottomSheetProps.backgroundStyle).toEqual({
      backgroundColor: SHEET_SURFACE.dark,
      boxShadow: SHEET_TOP_SHADOW.dark,
    })
    expect(latestBottomSheetProps.handleIndicatorStyle).toEqual([
      { backgroundColor: SHEET_HANDLE.light },
      { backgroundColor: SHEET_HANDLE.dark },
    ])
  })

  it('prefers an explicit backgroundColor over the themed surface', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'ios',
    })

    render(
      <SheetProvider>
        <View>
          <NativeSheet isOpen={true} onClose={() => {}} theme="dark" backgroundColor="#123456">
            <Text testID="sheet-content">Sheet content</Text>
          </NativeSheet>
        </View>
      </SheetProvider>,
    )

    expect(latestBottomSheetProps.backgroundStyle).toEqual({
      backgroundColor: '#123456',
      boxShadow: SHEET_TOP_SHADOW.dark,
    })
  })

  it('omits the top shadow when a backgroundColor is given with no theme to color it', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'ios',
    })

    render(
      <SheetProvider>
        <View>
          <NativeSheet isOpen={true} onClose={() => {}} backgroundColor="#123456">
            <Text testID="sheet-content">Sheet content</Text>
          </NativeSheet>
        </View>
      </SheetProvider>,
    )

    expect(latestBottomSheetProps.backgroundStyle).toEqual({ backgroundColor: '#123456' })
  })

  it('leaves the sheet background unthemed when no theme or backgroundColor is given', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'ios',
    })

    render(<SheetHarness isOpen={true} />)

    expect(latestBottomSheetProps.backgroundStyle).toBeUndefined()
    expect(latestBottomSheetProps.handleIndicatorStyle).toEqual({
      backgroundColor: SHEET_HANDLE.light,
    })
  })

  /**
   * A non-modal sheet drops the backdrop component outright rather than making
   * it invisible. Gorhom's backdrop reads `enableTouchThrough` only for its
   * initial `pointerEvents`, then an animated reaction overwrites it to 'auto'
   * once the sheet opens — so an invisible backdrop would still eat every tap on
   * the content behind. Rendering nothing is the only version that works.
   */
  it('renders no backdrop when modal is false', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'ios',
    })

    render(
      <SheetProvider>
        <View>
          <NativeSheet isOpen={true} onClose={() => {}} modal={false}>
            <Text testID="sheet-content">Sheet content</Text>
          </NativeSheet>
        </View>
      </SheetProvider>,
    )

    expect(latestBottomSheetProps.backdropComponent).toEqual(expect.any(Function))
    expect(renderLatestBackdrop()).toBeNull()
  })

  /**
   * `panActiveOffsetY` is how a sheet keeps a horizontally scrolling child
   * usable on Android. Gorhom leaves `activeOffsetY` unset, which drops RNGH's
   * pan back to a direction-agnostic touch slop — the sheet then claims sideways
   * drags and cancels the nested scrollable's touches. Supplying a vertical-only
   * threshold is what keeps swipe-down *and* the scroll, so both the default
   * (absent) and the forwarded value are pinned here.
   */
  it('leaves the sheet pan unconstrained by default', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'ios',
    })

    render(<SheetHarness isOpen={true} />)

    expect(latestBottomSheetProps.activeOffsetY).toBeUndefined()
    expect(latestBottomSheetProps.enableContentPanningGesture).toBe(true)
  })

  it('forwards panActiveOffsetY to the Gorhom pan as activeOffsetY', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'ios',
    })

    render(
      <SheetProvider>
        <View>
          <NativeSheet isOpen={true} onClose={() => {}} panActiveOffsetY={[-10, 10]}>
            <Text testID="sheet-content">Sheet content</Text>
          </NativeSheet>
        </View>
      </SheetProvider>,
    )

    expect(latestBottomSheetProps.activeOffsetY).toEqual([-10, 10])
    // Constraining activation must not be confused with disabling the gesture:
    // `enableContentPanningGesture={false}` would take swipe-down with it.
    expect(latestBottomSheetProps.enableContentPanningGesture).toBe(true)
  })

  /**
   * Android's active host is normally `auto`, which would put the dropped
   * backdrop's job back on the absoluteFill wrapper. `box-none` lets the taps
   * through to the content behind while the sheet itself stays interactive.
   */
  it('lets taps through the Android host wrapper when modal is false', async () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'android',
    })

    const { getByTestId } = render(
      <SheetProvider>
        <View>
          <NativeSheet isOpen={true} onClose={() => {}} modal={false}>
            <Text testID="sheet-content">Sheet content</Text>
          </NativeSheet>
        </View>
      </SheetProvider>,
    )

    await act(async () => {})

    expect(getByTestId('native-sheet-inert-host').props.pointerEvents).toBe('box-none')
  })

  it('notifies a displaced sheet via onClose when another sheet claims activeSheetId', async () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'ios',
    })

    const onCloseA = jest.fn()
    const onCloseB = jest.fn()

    const { rerender } = render(
      <TwoSheetHarness isOpenA={false} isOpenB={false} onCloseA={onCloseA} onCloseB={onCloseB} />,
    )

    // Open A from closed state.
    await act(async () => {
      rerender(
        <TwoSheetHarness isOpenA={true} isOpenB={false} onCloseA={onCloseA} onCloseB={onCloseB} />,
      )
    })
    expect(onCloseA).not.toHaveBeenCalled()

    // Open B while A's parent still considers A open. B steals activeSheetId.
    // Without the displacement fix A's parent never learns its sheet closed and
    // its boolean stays out of sync with reality, so a later tap on A's trigger
    // sets the same boolean and React skips the update.
    await act(async () => {
      rerender(
        <TwoSheetHarness isOpenA={true} isOpenB={true} onCloseA={onCloseA} onCloseB={onCloseB} />,
      )
    })

    expect(onCloseA).toHaveBeenCalledTimes(1)
    expect(onCloseB).not.toHaveBeenCalled()
  })

  it('keeps a locked sheet open through displacement and returns it when the other sheet closes', async () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'ios',
    })

    const onCloseA = jest.fn()
    const onCloseB = jest.fn()

    const { rerender, getByTestId, queryByTestId } = render(
      <TwoSheetHarness
        isOpenA={false}
        isOpenB={false}
        onCloseA={onCloseA}
        onCloseB={onCloseB}
        dismissibleA={false}
      />,
    )

    await act(async () => {
      rerender(
        <TwoSheetHarness
          isOpenA={true}
          isOpenB={false}
          onCloseA={onCloseA}
          onCloseB={onCloseB}
          dismissibleA={false}
        />,
      )
    })
    expect(getByTestId('sheet-a-content')).toBeTruthy()

    await act(async () => {
      rerender(
        <TwoSheetHarness
          isOpenA={true}
          isOpenB={true}
          onCloseA={onCloseA}
          onCloseB={onCloseB}
          dismissibleA={false}
        />,
      )
    })
    expect(onCloseA).not.toHaveBeenCalled()
    expect(getByTestId('sheet-b-content')).toBeTruthy()

    await act(async () => {
      rerender(
        <TwoSheetHarness
          isOpenA={true}
          isOpenB={false}
          onCloseA={onCloseA}
          onCloseB={onCloseB}
          dismissibleA={false}
        />,
      )
    })
    expect(onCloseA).not.toHaveBeenCalled()
    expect(queryByTestId('sheet-b-content')).toBeNull()
    expect(getByTestId('sheet-a-content')).toBeTruthy()
  })

  it('does not call onClose when the parent itself closes the sheet', async () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'ios',
    })

    const onClose = jest.fn()

    function Harness({ isOpen }: { isOpen: boolean }) {
      return (
        <SheetProvider>
          <View>
            <NativeSheet isOpen={isOpen} onClose={onClose}>
              <Text testID="sheet-content">Sheet content</Text>
            </NativeSheet>
          </View>
        </SheetProvider>
      )
    }

    const { rerender } = render(<Harness isOpen={false} />)

    await act(async () => {
      rerender(<Harness isOpen={true} />)
    })
    expect(onClose).not.toHaveBeenCalled()

    // Parent flips isOpen to false — no displacement, no notification needed.
    await act(async () => {
      rerender(<Harness isOpen={false} />)
    })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('fires onClosed when close interrupts an unfinished open', async () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'ios',
    })

    // Gorhom keeps animatedCurrentIndex at -1 until open finishes. Closing in
    // that window skips onChange(-1) but still fires BottomSheet onClose.
    setDeferOpenCompletion(true)
    // Real closes finish after SheetHost marks the sheet inactive.
    setDeferCloseCompletion(true)

    const onClose = jest.fn()
    const onClosed = jest.fn()

    function Harness({ isOpen }: { isOpen: boolean }) {
      return (
        <SheetProvider>
          <View>
            <NativeSheet isOpen={isOpen} onClose={onClose} onClosed={onClosed}>
              <Text testID="sheet-content">Sheet content</Text>
            </NativeSheet>
          </View>
        </SheetProvider>
      )
    }

    const { rerender } = render(<Harness isOpen={false} />)

    await act(async () => {
      rerender(<Harness isOpen={true} />)
    })
    expect(onClosed).not.toHaveBeenCalled()

    await act(async () => {
      rerender(<Harness isOpen={false} />)
    })
    expect(onClosed).not.toHaveBeenCalled()

    await act(async () => {
      completePendingClose()
    })

    expect(onClose).not.toHaveBeenCalled()
    expect(onClosed).toHaveBeenCalledTimes(1)
  })

  it('fires onClosed after a finished open then parent close', async () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      enumerable: true,
      value: 'ios',
    })

    setDeferCloseCompletion(true)

    const onClose = jest.fn()
    const onClosed = jest.fn()

    function Harness({ isOpen }: { isOpen: boolean }) {
      return (
        <SheetProvider>
          <View>
            <NativeSheet isOpen={isOpen} onClose={onClose} onClosed={onClosed}>
              <Text testID="sheet-content">Sheet content</Text>
            </NativeSheet>
          </View>
        </SheetProvider>
      )
    }

    const { rerender } = render(<Harness isOpen={false} />)

    await act(async () => {
      rerender(<Harness isOpen={true} />)
    })

    await act(async () => {
      rerender(<Harness isOpen={false} />)
    })
    expect(onClosed).not.toHaveBeenCalled()

    await act(async () => {
      completePendingClose()
    })

    expect(onClose).not.toHaveBeenCalled()
    expect(onClosed).toHaveBeenCalledTimes(1)
  })

  describe('theme styling', () => {
    const cases = [
      { theme: 'light' as const, text: 'black' },
      { theme: 'dark' as const, text: 'white' },
    ]

    beforeEach(() => {
      Object.defineProperty(Platform, 'OS', {
        configurable: true,
        enumerable: true,
        value: 'ios',
      })
    })

    it.each(cases)('keeps the $theme shadow until dismissal finishes', ({ theme }) => {
      setDeferCloseCompletion(true)
      const sheet = (isOpen: boolean) => (
        <SheetProvider>
          <View>
            <NativeSheet isOpen={isOpen} onClose={() => {}} theme={theme}>
              <Text testID="sheet-content">Sheet content</Text>
            </NativeSheet>
          </View>
        </SheetProvider>
      )
      const { getByTestId, rerender } = render(sheet(false))
      const content = getByTestId('sheet-content', { includeHiddenElements: true })
      const surface = { backgroundColor: SHEET_SURFACE[theme] }
      const shadowed = { ...surface, boxShadow: SHEET_TOP_SHADOW[theme] }
      expect(latestBottomSheetProps.backgroundStyle).toStrictEqual(surface)

      rerender(sheet(true))
      expect(getByTestId('sheet-content')).toBe(content)
      expect(latestBottomSheetProps.backgroundStyle).toEqual(shadowed)
      expect(latestBottomSheetProps.handleIndicatorStyle).toEqual([
        { backgroundColor: SHEET_HANDLE.light },
        { backgroundColor: SHEET_HANDLE[theme] },
      ])

      rerender(sheet(false))
      expect(latestBottomSheetProps.backgroundStyle).toEqual(shadowed)

      act(() => completePendingClose())
      expect(latestBottomSheetProps.backgroundStyle).toStrictEqual(surface)
      expect(getByTestId('sheet-content', { includeHiddenElements: true })).toBe(content)
    })

    it.each(cases)('themes the header text for the $theme theme', ({ theme, text }) => {
      const { getByText } = render(
        <SheetProvider>
          <View>
            <NativeSheet
              isOpen={true}
              onClose={() => {}}
              theme={theme}
              showHeader
              headerTitle="Versions"
            >
              <Text testID="sheet-content">Sheet content</Text>
            </NativeSheet>
          </View>
        </SheetProvider>,
      )

      expect(getByText('Versions').props.style).toMatchObject({ color: text })
      expect(getByText('Cancel').props.style).toMatchObject({ color: text })
    })
  })

  describe('header', () => {
    function HeaderHarness({
      showHeader,
      headerTitle,
      theme,
      onClose = () => {},
    }: {
      showHeader?: boolean
      headerTitle?: string
      theme?: 'light' | 'dark'
      onClose?: () => void
    }) {
      return (
        <SheetProvider>
          <View>
            <NativeSheet
              isOpen={true}
              onClose={onClose}
              theme={theme}
              showHeader={showHeader}
              headerTitle={headerTitle}
            >
              <Text testID="sheet-content">Sheet content</Text>
            </NativeSheet>
          </View>
        </SheetProvider>
      )
    }

    beforeEach(() => {
      Object.defineProperty(Platform, 'OS', {
        configurable: true,
        enumerable: true,
        value: 'ios',
      })
    })

    it('does not render the header by default', () => {
      const { queryByText } = render(<SheetHarness isOpen={true} />)

      expect(queryByText('Cancel')).toBeNull()
    })

    it('renders the title and a Cancel control when showHeader is true', () => {
      const { getByText } = render(<HeaderHarness showHeader headerTitle="Choose a version" />)

      expect(getByText('Choose a version')).toBeTruthy()
      expect(getByText('Cancel')).toBeTruthy()
    })

    it('renders the Cancel control even without a headerTitle', () => {
      const { getByText, queryByText } = render(<HeaderHarness showHeader />)

      expect(getByText('Cancel')).toBeTruthy()
      expect(queryByText('Choose a version')).toBeNull()
    })

    it('calls onClose when the Cancel control is pressed', async () => {
      const onClose = jest.fn()
      const user = userEvent.setup()
      const { getByText } = render(
        <HeaderHarness showHeader headerTitle="Choose a version" onClose={onClose} />,
      )

      await user.press(getByText('Cancel'))

      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('uses dark header text colors when the theme is dark', () => {
      const { getByText } = render(
        <HeaderHarness showHeader headerTitle="Choose a version" theme="dark" />,
      )

      expect(getByText('Choose a version').props.style).toMatchObject({ color: 'white' })
      expect(getByText('Cancel').props.style).toMatchObject({ color: 'white' })
    })

    it('uses light header text colors when the theme is not dark', () => {
      const { getByText } = render(
        <HeaderHarness showHeader headerTitle="Choose a version" theme="light" />,
      )

      expect(getByText('Choose a version').props.style).toMatchObject({ color: 'black' })
      expect(getByText('Cancel').props.style).toMatchObject({ color: 'black' })
    })
  })

  describe('bottom inset', () => {
    beforeEach(() => {
      Object.defineProperty(Platform, 'OS', {
        configurable: true,
        enumerable: true,
        value: 'ios',
      })
      mockBottomInset = 24
    })

    it('colors the safe-area footer with bottomInsetColor', () => {
      const { getByTestId } = render(
        <SheetProvider>
          <View>
            <NativeSheet isOpen={true} onClose={() => {}} bottomInsetColor="#f6f4f4">
              <Text testID="sheet-content">Sheet content</Text>
            </NativeSheet>
          </View>
        </SheetProvider>,
      )

      expect(getByTestId('native-sheet-bottom-inset').props.style).toMatchObject({
        height: 24,
        backgroundColor: '#f6f4f4',
      })
    })

    it('leaves the footer uncolored (matching the surface) when no bottomInsetColor is given', () => {
      const { getByTestId } = render(
        <SheetProvider>
          <View>
            <NativeSheet isOpen={true} onClose={() => {}} theme="light">
              <Text testID="sheet-content">Sheet content</Text>
            </NativeSheet>
          </View>
        </SheetProvider>,
      )

      const style = getByTestId('native-sheet-bottom-inset').props.style
      expect(style).toMatchObject({ height: 24 })
      expect(style.backgroundColor).toBeUndefined()
    })

    it('omits the footer when there is no safe-area inset', () => {
      mockBottomInset = 0

      const { queryByTestId } = render(
        <SheetProvider>
          <View>
            <NativeSheet isOpen={true} onClose={() => {}} bottomInsetColor="#f6f4f4">
              <Text testID="sheet-content">Sheet content</Text>
            </NativeSheet>
          </View>
        </SheetProvider>,
      )

      expect(queryByTestId('native-sheet-bottom-inset')).toBeNull()
    })
  })

  describe('wide-screen width cap', () => {
    beforeEach(() => {
      Object.defineProperty(Platform, 'OS', {
        configurable: true,
        enumerable: true,
        value: 'ios',
      })
    })

    const flattenedSheetStyle = () => StyleSheet.flatten(latestBottomSheetProps.style)

    it('does not add horizontal margins on phone-width windows', () => {
      mockWindowWidth = 390

      render(<SheetHarness isOpen={true} />)

      expect(flattenedSheetStyle().marginHorizontal).toBeUndefined()
    })

    it('caps and centers the sheet surface on wide windows (iPad)', () => {
      mockWindowWidth = 1024

      render(<SheetHarness isOpen={true} />)

      expect(flattenedSheetStyle().marginHorizontal).toBe((1024 - SHEET_MAX_WIDTH) / 2)
    })

    it('caps inactive pre-warmed hosts too, so WebViews measure at the final width', () => {
      mockWindowWidth = 1024

      render(<SheetHarness isOpen={false} />)

      expect(flattenedSheetStyle().marginHorizontal).toBe((1024 - SHEET_MAX_WIDTH) / 2)
    })
  })

  describe('dismiss keyboard start', () => {
    beforeEach(() => {
      Object.defineProperty(Platform, 'OS', {
        configurable: true,
        enumerable: true,
        value: 'ios',
      })
    })

    it('closes on neither a pan down nor a backdrop tap when not dismissible, and does again after', async () => {
      const sheet = (dismissible: boolean) => (
        <SheetProvider>
          <View>
            <NativeSheet isOpen={true} dismissible={dismissible} onClose={() => {}}>
              <Text testID="sheet-content">Sheet content</Text>
            </NativeSheet>
          </View>
        </SheetProvider>
      )
      const view = render(sheet(false))
      expect(latestBottomSheetProps.enablePanDownToClose).toBe(false)
      expect(renderLatestBackdrop()?.props.pressBehavior).toBe('none')

      view.rerender(sheet(true))
      expect(latestBottomSheetProps.enablePanDownToClose).toBe(true)
      expect(renderLatestBackdrop()?.props.pressBehavior).toBe('close')
    })

    it('calls onDismissKeyboardStart once when the backdrop is pressed', async () => {
      const onDismissKeyboardStart = jest.fn()

      render(
        <SheetProvider>
          <View>
            <NativeSheet
              isOpen={true}
              onClose={() => {}}
              onDismissKeyboardStart={onDismissKeyboardStart}
            >
              <Text testID="sheet-content">Sheet content</Text>
            </NativeSheet>
          </View>
        </SheetProvider>,
      )

      const backdrop = renderLatestBackdrop()
      if (backdrop == null) {
        throw new Error('expected a backdrop')
      }

      const onAnimate = latestBottomSheetProps.onAnimate

      // Backdrop press closes the sheet: pressBehavior="close" triggers onAnimate(0, -1).
      await act(async () => {
        backdrop.props.onPress?.()
        onAnimate?.(0, -1)
      })

      expect(onDismissKeyboardStart).toHaveBeenCalledTimes(1)
    })

    it('calls onDismissKeyboardStart when a pan-down close animation begins', async () => {
      const onDismissKeyboardStart = jest.fn()

      render(
        <SheetProvider>
          <View>
            <NativeSheet
              isOpen={true}
              onClose={() => {}}
              onDismissKeyboardStart={onDismissKeyboardStart}
            >
              <Text testID="sheet-content">Sheet content</Text>
            </NativeSheet>
          </View>
        </SheetProvider>,
      )

      const onAnimate = latestBottomSheetProps.onAnimate

      await act(async () => {
        onAnimate?.(0, -1)
      })

      expect(onDismissKeyboardStart).toHaveBeenCalledTimes(1)
    })
  })

  describe('Android Back', () => {
    const setOs = (value: string) =>
      Object.defineProperty(Platform, 'OS', { configurable: true, enumerable: true, value })

    const callbacks = () => ({
      onClose: jest.fn(),
      onClosed: jest.fn(),
      onDismissKeyboardStart: jest.fn(),
    })

    type BackSheetProps = Partial<Omit<NativeSheetProps, 'isOpen' | 'children'>>

    /** Owns isOpen the way a real parent does, so a close is followed by isOpen=false. */
    function BackHarness({ onClose, ...props }: BackSheetProps) {
      const [isOpen, setIsOpen] = useState(true)
      return (
        <SheetProvider>
          <NativeSheet
            {...props}
            isOpen={isOpen}
            onClose={() => {
              onClose?.()
              setIsOpen(false)
            }}
          >
            <Text testID="sheet-content">Sheet content</Text>
          </NativeSheet>
        </SheetProvider>
      )
    }

    beforeEach(() => setOs('android'))

    it.each([
      { name: 'modal', modal: true },
      { name: 'non-modal', modal: false },
    ])('closes an open $name sheet and fires each callback once', ({ modal }) => {
      const back = mockBackHandler()
      const spies = callbacks()
      render(<BackHarness {...spies} modal={modal} />)
      expect(screen.getByTestId('sheet-content')).toBeTruthy()

      expect(back.pressBack()).toBe(true)

      expect(screen.queryByTestId('sheet-content')).toBeNull()
      expect(spies.onDismissKeyboardStart).toHaveBeenCalledTimes(1)
      expect(spies.onClose).toHaveBeenCalledTimes(1)
      expect(spies.onClosed).toHaveBeenCalledTimes(1)
      // The sheet is closed, so the next Back belongs to the app again.
      expect(back.listeners).toHaveLength(0)
      expect(back.pressBack()).toBe(false)
    })

    it('tells the parent when Back interrupts an unfinished open', () => {
      setDeferOpenCompletion(true)
      const back = mockBackHandler()
      const spies = callbacks()
      render(<BackHarness {...spies} />)

      expect(back.pressBack()).toBe(true)

      expect(spies.onClose).toHaveBeenCalledTimes(1)
      expect(spies.onClosed).toHaveBeenCalledTimes(1)
      expect(back.pressBack()).toBe(false)
    })

    it('closes on one Back press after reopen even when the first close() has no effect', () => {
      const back = mockBackHandler()
      const spies = callbacks()

      function ReopenHarness() {
        const [isOpen, setIsOpen] = useState(true)
        return (
          <SheetProvider>
            <Text testID="reopen-sheet" onPress={() => setIsOpen(true)}>
              Reopen
            </Text>
            <NativeSheet
              {...spies}
              isOpen={isOpen}
              onClose={() => {
                spies.onClose()
                setIsOpen(false)
              }}
            >
              <Text testID="sheet-content">Sheet content</Text>
            </NativeSheet>
          </SheetProvider>
        )
      }

      render(<ReopenHarness />)
      expect(back.pressBack()).toBe(true)
      expect(screen.queryByTestId('sheet-content')).toBeNull()

      spies.onDismissKeyboardStart.mockClear()
      spies.onClose.mockClear()
      spies.onClosed.mockClear()

      // Reopen while the opening animation is still running and Gorhom ignores close().
      setDeferOpenCompletion(true)
      setIgnoreCloseWhileOpening(true)
      act(() => {
        screen.getByTestId('reopen-sheet').props.onPress()
      })
      expect(screen.getByTestId('sheet-content')).toBeTruthy()

      // First Back press is consumed while close() has no effect.
      expect(back.pressBack()).toBe(true)
      expect(spies.onClose).not.toHaveBeenCalled()

      // When the opening animation finishes, the preserved dismissal closes the sheet.
      act(() => {
        completePendingOpen()
      })

      expect(screen.queryByTestId('sheet-content')).toBeNull()
      expect(spies.onDismissKeyboardStart).toHaveBeenCalledTimes(1)
      expect(spies.onClose).toHaveBeenCalledTimes(1)
      expect(spies.onClosed).toHaveBeenCalledTimes(1)
      expect(back.listeners).toHaveLength(0)
      expect(back.pressBack()).toBe(false)
    })

    it('retries close when an open animation restarts after an ineffective Back close()', () => {
      setDeferOpenCompletion(true)
      setIgnoreCloseWhileOpening(true)
      const back = mockBackHandler()
      const spies = callbacks()
      render(<BackHarness {...spies} />)

      expect(back.pressBack()).toBe(true)
      expect(spies.onClose).not.toHaveBeenCalled()

      setIgnoreCloseWhileOpening(false)
      act(() => {
        latestBottomSheetProps.onAnimate?.(-1, 0)
      })

      expect(screen.queryByTestId('sheet-content')).toBeNull()
      expect(spies.onClose).toHaveBeenCalledTimes(1)
      expect(spies.onClosed).toHaveBeenCalledTimes(1)
      expect(back.pressBack()).toBe(false)
    })

    it('drops a pending Back dismissal if a new openKey arrives or dismissible becomes false', () => {
      setDeferOpenCompletion(true)
      setIgnoreCloseWhileOpening(true)
      const back = mockBackHandler()
      const spies = callbacks()

      const view = render(
        <SheetProvider>
          <NativeSheet {...spies} isOpen={true} openKey={1} dismissible={true}>
            <Text testID="sheet-content">Sheet content</Text>
          </NativeSheet>
        </SheetProvider>,
      )

      expect(back.pressBack()).toBe(true)
      // A new open signal supersedes the stale Back press.
      view.rerender(
        <SheetProvider>
          <NativeSheet {...spies} isOpen={true} openKey={2} dismissible={true}>
            <Text testID="sheet-content">Sheet content</Text>
          </NativeSheet>
        </SheetProvider>,
      )
      act(() => {
        completePendingOpen()
      })
      expect(spies.onClose).not.toHaveBeenCalled()

      // Same if the sheet becomes non-dismissible before settling.
      view.rerender(
        <SheetProvider>
          <NativeSheet {...spies} isOpen={false} openKey={2} dismissible={true}>
            <Text testID="sheet-content">Sheet content</Text>
          </NativeSheet>
        </SheetProvider>,
      )
      spies.onClose.mockClear()
      view.rerender(
        <SheetProvider>
          <NativeSheet {...spies} isOpen={true} openKey={2} dismissible={true}>
            <Text testID="sheet-content">Sheet content</Text>
          </NativeSheet>
        </SheetProvider>,
      )
      expect(back.pressBack()).toBe(true)
      view.rerender(
        <SheetProvider>
          <NativeSheet {...spies} isOpen={true} openKey={2} dismissible={false}>
            <Text testID="sheet-content">Sheet content</Text>
          </NativeSheet>
        </SheetProvider>,
      )
      act(() => {
        completePendingOpen()
      })
      expect(spies.onClose).not.toHaveBeenCalled()
    })

    it('consumes Back and stays open when not dismissible', () => {
      const back = mockBackHandler()
      const spies = callbacks()
      render(<BackHarness {...spies} dismissible={false} />)

      expect(back.pressBack()).toBe(true)

      expect(screen.getByTestId('sheet-content')).toBeTruthy()
      expect(spies.onDismissKeyboardStart).not.toHaveBeenCalled()
      expect(spies.onClose).not.toHaveBeenCalled()
      expect(spies.onClosed).not.toHaveBeenCalled()
    })

    it('runs onHardwareBackPress instead of closing', () => {
      const back = mockBackHandler()
      const spies = callbacks()
      const onHardwareBackPress = jest.fn()
      render(<BackHarness {...spies} onHardwareBackPress={onHardwareBackPress} />)

      expect(back.pressBack()).toBe(true)

      expect(onHardwareBackPress).toHaveBeenCalledTimes(1)
      expect(spies.onClose).not.toHaveBeenCalled()
      expect(screen.getByTestId('sheet-content')).toBeTruthy()
    })

    it('goes only to the active sheet', () => {
      const back = mockBackHandler()
      const onCloseA = jest.fn()
      const onCloseB = jest.fn()
      const sheets = (isOpenA: boolean, isOpenB: boolean) => (
        <TwoSheetHarness
          isOpenA={isOpenA}
          isOpenB={isOpenB}
          onCloseA={onCloseA}
          onCloseB={onCloseB}
          dismissibleA={false}
        />
      )
      const view = render(sheets(true, false))
      view.rerender(sheets(true, true))
      expect(back.listeners).toHaveLength(1)

      expect(back.pressBack()).toBe(true)

      expect(onCloseA).not.toHaveBeenCalled()
      expect(onCloseB).toHaveBeenCalledTimes(1)
    })

    it('leaves Back alone while closed, after the parent closes, and after unmount', () => {
      const back = mockBackHandler()
      const view = render(<SheetHarness isOpen={false} />)
      expect(back.pressBack()).toBe(false)

      view.rerender(<SheetHarness isOpen={true} />)
      expect(back.listeners).toHaveLength(1)
      view.rerender(<SheetHarness isOpen={false} />)
      expect(back.pressBack()).toBe(false)

      view.rerender(<SheetHarness isOpen={true} />)
      expect(back.listeners).toHaveLength(1)
      view.unmount()
      expect(back.pressBack()).toBe(false)
    })

    it('registers nothing on iOS', () => {
      setOs('ios')
      const back = mockBackHandler()
      render(<SheetHarness isOpen={true} />)
      expect(back.listeners).toHaveLength(0)
    })

    it('notifies the parent once when Gorhom fires onChange(-1) and onClose for the same dismiss', async () => {
      const spies = callbacks()
      render(
        <SheetProvider>
          <NativeSheet isOpen={true} modal={false} onClose={spies.onClose} onClosed={spies.onClosed}>
            <Text testID="sheet-content">Sheet content</Text>
          </NativeSheet>
        </SheetProvider>,
      )

      await act(async () => {
        latestBottomSheetProps.onChange?.(-1)
        latestBottomSheetProps.onClose?.()
      })

      expect(spies.onClose).toHaveBeenCalledTimes(1)
      expect(spies.onClosed).toHaveBeenCalledTimes(1)
    })

    it('calls onClose once when the parent applies isOpen=false after notification', () => {
      jest.useFakeTimers()
      setDeferCloseCompletion(true)
      const back = mockBackHandler()
      const spies = callbacks()

      function DeferredParentHarness() {
        const [isOpen, setIsOpen] = useState(true)

        return (
          <SheetProvider>
            <Text testID="set-closed" onPress={() => setIsOpen(false)}>
              Close
            </Text>
            <Text testID="set-open" onPress={() => setIsOpen(true)}>
              Open
            </Text>
            <NativeSheet
              modal={false}
              isOpen={isOpen}
              onClose={() => {
                spies.onClose()
                setTimeout(() => setIsOpen(false), 250)
              }}
              onClosed={spies.onClosed}
            >
              <Text testID="sheet-content">Sheet content</Text>
            </NativeSheet>
          </SheetProvider>
        )
      }

      render(<DeferredParentHarness />)

      // Same sheet: isOpen false then true while Gorhom can remain at index 0.
      act(() => {
        screen.getByTestId('set-closed').props.onPress()
      })

      act(() => {
        jest.advanceTimersByTime(100)
      })

      setSkipOnChangeWhenSnapToCurrentIndex(true)
      act(() => {
        screen.getByTestId('set-open').props.onPress()
      })
      setSkipOnChangeWhenSnapToCurrentIndex(false)

      spies.onClose.mockClear()
      spies.onClosed.mockClear()

      expect(back.pressBack()).toBe(true)

      act(() => {
        completePendingClose()
      })

      expect(spies.onClose).toHaveBeenCalledTimes(1)
      expect(spies.onClosed).toHaveBeenCalledTimes(1)

      act(() => {
        jest.advanceTimersByTime(250)
      })
      jest.useRealTimers()
    })

    it('calls onClose once when the parent opens a sibling sheet before clearing isOpen', () => {
      jest.useFakeTimers()
      const back = mockBackHandler()
      const onCloseA = jest.fn()
      const onCloseB = jest.fn()

      function DelayedHandoffHarness() {
        const [isOpenA, setIsOpenA] = useState(true)
        const [isOpenB, setIsOpenB] = useState(false)
        return (
          <TwoSheetHarness
            isOpenA={isOpenA}
            isOpenB={isOpenB}
            onCloseA={() => {
              onCloseA()
              setIsOpenB(true)
              setTimeout(() => setIsOpenA(false), 250)
            }}
            onCloseB={() => {
              onCloseB()
              setIsOpenB(false)
            }}
          />
        )
      }

      render(<DelayedHandoffHarness />)
      expect(back.pressBack()).toBe(true)

      // B has displaced A while A's parent still holds isOpen.
      expect(screen.queryByTestId('sheet-a-content')).toBeNull()
      expect(screen.getByTestId('sheet-b-content')).toBeTruthy()
      expect(onCloseA).toHaveBeenCalledTimes(1)

      act(() => {
        jest.advanceTimersByTime(250)
      })
      jest.useRealTimers()

      expect(onCloseA).toHaveBeenCalledTimes(1)
      expect(onCloseB).not.toHaveBeenCalled()

      // A later dismissal still notifies, and A stays closed.
      expect(back.pressBack()).toBe(true)
      expect(onCloseB).toHaveBeenCalledTimes(1)
      expect(back.pressBack()).toBe(false)
    })
  })
})
