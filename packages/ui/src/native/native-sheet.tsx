/**
 * Per-sheet BottomSheets, lifted to a root PortalHost and coordinated by a
 * shared active-sheet store.
 *
 * Each sheet keeps its content in a stable BottomSheetView so the first open
 * is not measured inside a tiny hidden wrapper.
 */

import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet'
import { Portal, PortalHost } from '@rn-primitives/portal'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import Animated, {
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { create } from 'zustand'
import { sheetHorizontalMargin } from '../lib/native-sheet-max-width'
import { keyboardCoveredHeight } from '../lib/keyboard-frame'
import { coveredSheetLift, stackedSheetMinHeight } from '../lib/stacked-sheet-height'
import { SHEET_HANDLE, SHEET_SURFACE, SHEET_TOP_SHADOW } from '../lib/native-sheet-theme'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import type { Theme } from '../lib/resolve-theme'
import { getImpl, registerDefault } from './component-impls'
import { useKeyboardFrame } from './hooks/use-keyboard-frame'

const HOST_NAME = 'native-sheet-host'
/** Horizontal padding the sheet puts around its content. */
export const SHEET_CONTENT_PADDING = 8
let nextSheetId = 0

type SheetState = {
  /** Open sheets, bottom to top. The top one is active; the rest are covered by stacked sheets. */
  stack: readonly number[]
  /** Each covered sheet's live top, from the container top, so the sheet stacked on it can rise to it. */
  tops: Readonly<Record<number, number>>
  /** Each mounted sheet's live top (Gorhom's animatedPosition), so a covered sheet can follow the one above. */
  positions: Readonly<Record<number, SharedValue<number>>>
}

const useSheetStore = create<SheetState>(() => ({
  stack: [],
  tops: {},
  positions: {},
}))

function withoutSheet(state: SheetState, sheetId: number): SheetState {
  const stack = state.stack.filter((id) => id !== sheetId)
  if (stack.length === state.stack.length && !(sheetId in state.tops)) return state
  const { [sheetId]: _closed, ...tops } = state.tops
  return { ...state, stack, tops }
}

export type NativeSheetProps = {
  isOpen: boolean
  // Re-open signal for repeated actions while isOpen is already true.
  openKey?: number
  contentStyle?: StyleProp<ViewStyle>
  enableContentPanningGesture?: boolean
  onClose: () => void
  // Fired when a backdrop tap or pan-down close animation starts, before onClose.
  onDismissKeyboardStart?: () => void
  // Fired when the sheet has finished dismissing (Gorhom index -1), after close
  // animations. Callers that open another surface from a sheet action wait here.
  onClosed?: () => void
  // Fired when the sheet has settled open. Focus a field here: the keyboard
  // cannot lift a sheet that is still opening.
  onOpened?: () => void
  // false drops the backdrop entirely, so content behind the sheet stays bright
  // and interactive. The backdrop is removed instead of made transparent because
  // Gorhom reads `enableTouchThrough` only for the initial pointerEvents, then
  // overwrites it to 'auto' on open. An invisible backdrop would still swallow
  // every tap. Tap-to-dismiss goes with the backdrop, so a non-modal caller owns
  // its own dismissal.
  modal?: boolean
  // Vertical travel, in points, before the sheet's pan gesture may activate.
  // Unset by default, and that default is what breaks a horizontally scrolling
  // child on Android: RNGH's PanGestureHandler falls back to `minDist`, the
  // platform touch slop, which is direction-agnostic — so a sideways drag over a
  // nested ScrollView activates the *sheet's* pan. Activation cancels the touch
  // stream in every native view underneath (RNGestureHandlerRootHelper's
  // RootViewGestureHandler.onCancel → onChildStartedNativeGesture), so the
  // ScrollView never scrolls at all.
  //
  // Supplying any custom activation criterion makes RNGH drop `minDist`
  // entirely (PanGestureHandler.kt), so a vertical-only threshold means a
  // horizontal drag can no longer reach the sheet. The child keeps its touches,
  // and once it starts scrolling it calls requestDisallowInterceptTouchEvent,
  // which RNGH turns into a cancel of the sheet's pan — a clean handoff.
  //
  // Reach for this instead of `enableContentPanningGesture={false}`, which cures
  // the same symptom by removing swipe-down. Gorhom applies the value to the
  // handle pan as well as the content pan; both still open on a deliberate drag.
  panActiveOffsetY?: [number, number]
  children: ReactNode
  theme?: Theme
  backgroundColor?: string
  // Colors only the safe-area footer strip (e.g. muted, behind a search bar).
  // Meant for full-bleed content (paddingHorizontal: 0) so it lines up with the
  // WebView's edge-to-edge surface. Absent → footer matches the sheet surface.
  bottomInsetColor?: string
  keyboardBehavior?: 'interactive' | 'extend' | 'fillParent'
  keyboardBlurBehavior?: 'none' | 'restore'
  showHeader?: boolean
  headerTitle?: string
  // Opens on top of the active sheet instead of displacing it. The covered sheet
  // stays open underneath and becomes active again when this one closes.
  stacked?: boolean
}

function NativeSheetImpl({
  isOpen,
  openKey,
  contentStyle,
  enableContentPanningGesture,
  onClose,
  onDismissKeyboardStart,
  onClosed,
  onOpened,
  modal = true,
  panActiveOffsetY,
  children,
  theme,
  backgroundColor,
  bottomInsetColor,
  keyboardBehavior,
  keyboardBlurBehavior,
  showHeader = false,
  headerTitle,
  stacked = false,
}: NativeSheetProps) {
  // Stable per-sheet ID, assigned once on first render. useState with a lazy
  // initializer keeps this out of the render-phase ref reads the new
  // react-hooks/refs rule flags (a useRef + .current assignment during render
  // is the older idiom for the same "compute once" intent).
  const [sheetId] = useState(() => nextSheetId++)

  const isActive = useSheetStore((s) => s.stack.at(-1) === sheetId)
  const isCovered = useSheetStore((s) => s.stack.includes(sheetId) && s.stack.at(-1) !== sheetId)
  // The top of the sheet this one covers, once both are open.
  const coveredTop = useSheetStore((s) => {
    const below = s.stack[s.stack.indexOf(sheetId) - 1]
    return stacked && below !== undefined ? s.tops[below] : undefined
  })
  // The live top of the sheet stacked on this one.
  const abovePosition = useSheetStore((s) => {
    const index = s.stack.indexOf(sheetId)
    const above = index === -1 ? undefined : s.stack[index + 1]
    return above === undefined ? undefined : s.positions[above]
  })

  useEffect(() => {
    if (Platform.OS === 'web') return
    useSheetStore.setState((state) => {
      if (!isOpen) return withoutSheet(state, sheetId)
      if (state.stack.includes(sheetId)) return state
      // A plain open displaces every open sheet; a stacked one covers them.
      if (!stacked) return { ...state, stack: [sheetId] }
      // Seed the covered sheet's top now, so this sheet opens at its final height.
      const below = state.stack.at(-1)
      const belowPosition = below === undefined ? undefined : state.positions[below]
      const tops =
        below === undefined || belowPosition === undefined
          ? state.tops
          : { ...state.tops, [below]: Math.round(belowPosition.value) }
      return { ...state, stack: [...state.stack, sheetId], tops }
    })
  }, [isOpen, sheetId, stacked])

  useEffect(() => {
    return () => {
      if (Platform.OS === 'web') return
      useSheetStore.setState((state) => withoutSheet(state, sheetId))
    }
  }, [sheetId])

  if (Platform.OS === 'web') return null

  return (
    <Portal name={`native-sheet-${sheetId}`} hostName={HOST_NAME}>
      <SheetHost
        sheetId={sheetId}
        coveredTop={coveredTop}
        abovePosition={abovePosition}
        isActive={isActive}
        isCovered={isCovered}
        isOpen={isOpen}
        openKey={openKey}
        contentStyle={contentStyle}
        enableContentPanningGesture={enableContentPanningGesture}
        onClose={onClose}
        onDismissKeyboardStart={onDismissKeyboardStart}
        onClosed={onClosed}
        onOpened={onOpened}
        modal={modal}
        panActiveOffsetY={panActiveOffsetY}
        theme={theme}
        backgroundColor={backgroundColor}
        bottomInsetColor={bottomInsetColor}
        keyboardBehavior={keyboardBehavior}
        keyboardBlurBehavior={keyboardBlurBehavior}
        showHeader={showHeader}
        headerTitle={headerTitle}
      >
        {children}
      </SheetHost>
    </Portal>
  )
}

function SheetHost({
  sheetId,
  coveredTop,
  abovePosition,
  isActive,
  isCovered,
  isOpen,
  openKey,
  contentStyle,
  enableContentPanningGesture,
  onClose,
  onDismissKeyboardStart,
  onClosed,
  onOpened,
  modal,
  panActiveOffsetY,
  children,
  theme,
  backgroundColor,
  bottomInsetColor,
  keyboardBehavior,
  keyboardBlurBehavior,
  showHeader,
  headerTitle,
}: {
  sheetId: number
  coveredTop: number | undefined
  abovePosition: SharedValue<number> | undefined
  isActive: boolean
  isCovered: boolean
  isOpen: boolean
  openKey?: number
  contentStyle?: StyleProp<ViewStyle>
  enableContentPanningGesture?: boolean
  onClose: () => void
  onDismissKeyboardStart?: () => void
  onClosed?: () => void
  onOpened?: () => void
  modal: boolean
  panActiveOffsetY?: [number, number]
  children: ReactNode
  theme?: Theme
  backgroundColor?: string
  bottomInsetColor?: string
  keyboardBehavior?: 'interactive' | 'extend' | 'fillParent'
  keyboardBlurBehavior?: 'none' | 'restore'
  showHeader?: boolean
  headerTitle?: string
}) {
  const { bottom } = useSafeAreaInsets()
  const { width: windowWidth, height: windowHeight } = useWindowDimensions()
  const [containerHeight, setContainerHeight] = useState(0)
  const keyboard = useKeyboardFrame(coveredTop !== undefined)
  const position = useSharedValue(windowHeight)

  useEffect(() => {
    useSheetStore.setState((state) => ({ positions: { ...state.positions, [sheetId]: position } }))
    return () => {
      useSheetStore.setState((state) => {
        const { [sheetId]: _unmounted, ...positions } = state.positions
        return { positions }
      })
    }
  }, [position, sheetId])

  // Gorhom reports onChange only when the snap index changes, so a covered sheet whose
  // height changes at the same index would leave a stale top. Track it live instead.
  const recordTop = useCallback(
    (top: number) => {
      useSheetStore.setState((state) =>
        state.tops[sheetId] === top ? state : { tops: { ...state.tops, [sheetId]: top } },
      )
    },
    [sheetId],
  )
  useAnimatedReaction(
    () => (isCovered ? Math.round(position.value) : null),
    (top, previous) => {
      if (top !== null && top !== previous) runOnJS(recordTop)(top)
    },
    [isCovered, recordTop],
  )

  // Keep following the sheet above after it leaves the stack, so a lifted covered
  // sheet rides down with it as it closes instead of snapping back.
  const [followed, setFollowed] = useState(abovePosition)
  useEffect(() => {
    if (abovePosition !== undefined) setFollowed(abovePosition)
  }, [abovePosition])

  // A covered sheet rises with the sheet above it, so its edge always shows above that sheet.
  const liftStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: followed === undefined ? 0 : coveredSheetLift(followed.value, position.value),
      },
    ],
  }))
  const { t } = useSdkTranslation()
  const sheetRef = useRef<BottomSheet>(null)
  const wasActiveRef = useRef(false)
  const lastOpenKeyRef = useRef(openKey)
  const closingRef = useRef(false)
  const openedRef = useRef(false)
  const showSafeAreaFooter = bottom > 0
  // Safe-area spacing is rendered as a dedicated footer inset (below) rather
  // than paddingBottom here, so it can carry its own color (bottomInsetColor)
  // independent of the sheet surface.
  // A stacked sheet grows to just under the sheet it covers, like an iOS sheet stack.
  const stackedMinHeight =
    coveredTop === undefined || containerHeight === 0
      ? undefined
      : stackedSheetMinHeight({
          containerHeight,
          coveredTop,
          keyboardCovered: keyboardCoveredHeight(windowHeight, keyboard),
        })
  const bottomSheetContentStyle = useMemo(
    () =>
      StyleSheet.flatten([
        styles.content,
        contentStyle,
        stackedMinHeight === undefined ? undefined : { minHeight: stackedMinHeight },
      ]),
    [contentStyle, stackedMinHeight],
  )

  // Cap and center the sheet surface on wide screens (iPad, landscape). The
  // margin lives on Gorhom's `style` prop (the BottomSheetBody, which contains
  // handle, header, content, and footer) so the whole surface is capped while
  // the sibling backdrop keeps covering the full screen. It applies to inactive
  // pre-warmed hosts too, so matchContents WebViews measure at the final width.
  // See lib/native-sheet-max-width.ts for why a margin instead of maxWidth.
  const sheetStyle = useMemo(() => {
    const margin = sheetHorizontalMargin(windowWidth)
    return margin > 0 ? [styles.sheet, { marginHorizontal: margin }] : styles.sheet
  }, [windowWidth])

  const surfaceColor = backgroundColor ?? (theme ? SHEET_SURFACE[theme] : undefined)
  // The shadow is keyed off `theme`, not `surfaceColor`. An explicit
  // `backgroundColor` on an unthemed sheet gets no shadow instead of a guessed
  // one. The shadow rides on `backgroundStyle` because Gorhom's default
  // background is a bare View that spreads it, with nothing between that View
  // and the window to clip it.
  const backgroundStyle = useMemo<StyleProp<ViewStyle>>(() => {
    if (!surfaceColor) return undefined
    if (!theme) return { backgroundColor: surfaceColor }
    return { backgroundColor: surfaceColor, boxShadow: SHEET_TOP_SHADOW[theme] }
  }, [surfaceColor, theme])
  const handleIndicatorStyle = useMemo<StyleProp<ViewStyle>>(
    () => (theme ? [styles.handle, { backgroundColor: SHEET_HANDLE[theme] }] : styles.handle),
    [theme],
  )

  // Android 12 needs an inert closed host; on iOS it breaks pre-warmed WebView sizing.
  // A covered sheet stays on screen under the stacked one, so it is not suppressed.
  const suppressInactiveSheet = Platform.OS === 'android' && !isActive && !isCovered
  // A covered sheet still shows, but screen readers must not reach past the sheet on top of it.
  const hiddenFromA11y = suppressInactiveSheet || isCovered

  // iOS uses box-none so the full-screen wrapper doesn't swallow taps; Android locks inactive sheets to none (ADR 0006).
  // A non-modal active sheet needs box-none on Android too. Without it the
  // wrapper eats the taps the dropped backdrop was supposed to let through.
  const outerPointerEvents: 'none' | 'box-none' | 'auto' =
    Platform.OS === 'android' ? (isActive ? (modal ? 'auto' : 'box-none') : 'none') : 'box-none'

  useEffect(() => {
    // A second footnote tap may keep isActive=true, so use openKey to snap open
    // again even when the boolean state did not change.
    const openKeyChanged = openKey !== lastOpenKeyRef.current
    if (isActive && (!wasActiveRef.current || openKeyChanged)) {
      closingRef.current = false
      sheetRef.current?.snapToIndex(0)
    } else if (!isActive && wasActiveRef.current && !isCovered) {
      closingRef.current = true
      sheetRef.current?.close()
      // If another sheet displaced this one, call onClose to keep the parent's isOpen in sync (so it can re-open).
      if (isOpen) onClose()
    }
    // A covered sheet is still shown: uncovering it does not snap it open again.
    wasActiveRef.current = isActive || isCovered
    lastOpenKeyRef.current = openKey
  }, [isActive, isCovered, isOpen, openKey, onClose])

  const handleSheetChange = useCallback(
    (index: number) => {
      if (index !== -1) {
        closingRef.current = false
        if (!openedRef.current) {
          openedRef.current = true
          onOpened?.()
        }
        return
      }
      openedRef.current = false
      // User pan/backdrop dismiss while the parent still thinks the sheet is open.
      // Do not clear `closingRef` here — `handleSheetClosed` owns that so a
      // parent-driven close still sees the guard when Gorhom fires `onClose`
      // after `onChange(-1)`.
      if (!closingRef.current && wasActiveRef.current) onClose()
    },
    [onClose, onOpened],
  )

  // Gorhom's `onClose` runs whenever a close animation finishes at -1, including
  // when close interrupts an unfinished open (index never left -1, so
  // `onChange(-1)` is skipped). That path is what drains pending verse actions.
  const handleSheetClosed = useCallback(() => {
    const finishedDismiss = closingRef.current || wasActiveRef.current
    closingRef.current = false
    openedRef.current = false
    if (finishedDismiss) onClosed?.()
  }, [onClosed])

  const handleSheetAnimate = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (toIndex === -1 && fromIndex >= 0) onDismissKeyboardStart?.()
    },
    [onDismissKeyboardStart],
  )

  const renderSheetBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        pressBehavior="close"
        appearsOnIndex={0}
        disappearsOnIndex={-1}
      />
    ),
    [],
  )

  return (
    <Animated.View
      testID="native-sheet-inert-host"
      pointerEvents={outerPointerEvents}
      accessibilityElementsHidden={hiddenFromA11y}
      importantForAccessibility={hiddenFromA11y ? 'no-hide-descendants' : 'auto'}
      collapsable={false}
      style={[StyleSheet.absoluteFill, liftStyle]}
      onLayout={(event) => setContainerHeight(event.nativeEvent.layout.height)}
    >
      <BottomSheet
        ref={sheetRef}
        index={-1}
        animatedPosition={position}
        animateOnMount={!suppressInactiveSheet}
        detached={suppressInactiveSheet && bottom > 0}
        bottomInset={suppressInactiveSheet ? bottom : 0}
        containerStyle={suppressInactiveSheet ? styles.inactiveContainer : undefined}
        enablePanDownToClose={!suppressInactiveSheet}
        enableDynamicSizing
        enableHandlePanningGesture={!suppressInactiveSheet}
        enableContentPanningGesture={
          suppressInactiveSheet ? false : (enableContentPanningGesture ?? true)
        }
        keyboardBehavior={keyboardBehavior}
        keyboardBlurBehavior={keyboardBlurBehavior}
        activeOffsetY={panActiveOffsetY}
        backdropComponent={suppressInactiveSheet || !modal ? renderNoBackdrop : renderSheetBackdrop}
        backgroundComponent={suppressInactiveSheet ? null : undefined}
        backgroundStyle={backgroundStyle}
        handleComponent={suppressInactiveSheet ? null : undefined}
        accessible={!hiddenFromA11y}
        accessibilityElementsHidden={hiddenFromA11y}
        importantForAccessibility={hiddenFromA11y ? 'no-hide-descendants' : 'auto'}
        onChange={handleSheetChange}
        onClose={handleSheetClosed}
        onAnimate={handleSheetAnimate}
        style={sheetStyle}
        handleIndicatorStyle={handleIndicatorStyle}
      >
        <BottomSheetView
          pointerEvents={suppressInactiveSheet ? 'none' : 'auto'}
          accessibilityElementsHidden={hiddenFromA11y}
          importantForAccessibility={hiddenFromA11y ? 'no-hide-descendants' : 'auto'}
          style={bottomSheetContentStyle}
        >
          {showHeader && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingBottom: 16,
                paddingHorizontal: 16,
              }}
            >
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={t('cancel')}
                testID="native-sheet-cancel-button"
                style={{ flex: 1 }}
              >
                <Text style={{ color: theme === 'dark' ? 'white' : 'black', fontSize: 16 }}>
                  {t('cancel')}
                </Text>
              </Pressable>
              <Text
                accessibilityLabel={headerTitle}
                testID="native-sheet-header-title"
                style={{
                  color: theme === 'dark' ? 'white' : 'black',
                  fontSize: 16,
                  fontWeight: 'bold',
                }}
              >
                {headerTitle}
              </Text>
              <View style={{ flex: 1 }} />
            </View>
          )}
          {children}
          {showSafeAreaFooter ? (
            <View
              testID="native-sheet-bottom-inset"
              style={{ height: bottom, backgroundColor: bottomInsetColor }}
            />
          ) : null}
        </BottomSheetView>
      </BottomSheet>
    </Animated.View>
  )
}

registerDefault('NativeSheet', NativeSheetImpl)

export function NativeSheet(props: NativeSheetProps): ReactNode {
  const Impl = getImpl('NativeSheet')
  return <Impl {...props} />
}

const renderNoBackdrop = () => null

export function NativeSheetProvider({ children }: { children: ReactNode }): ReactNode {
  if (Platform.OS === 'web') return <>{children}</>
  return (
    <>
      {children}
      <PortalHost name={HOST_NAME} />
    </>
  )
}

const styles = StyleSheet.create({
  sheet: {
    zIndex: 1000,
  },
  inactiveContainer: {
    transform: [{ translateY: 1000 }],
  },
  handle: {
    backgroundColor: SHEET_HANDLE.light,
  },
  content: {
    paddingHorizontal: SHEET_CONTENT_PADDING,
  },
})
