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
import { PortalHost } from '@rn-primitives/portal'
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { create } from 'zustand'
import { sheetHorizontalMargin } from '../lib/native-sheet-max-width'
import { SHEET_HANDLE, SHEET_SURFACE, SHEET_TOP_SHADOW } from '../lib/native-sheet-theme'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import type { Theme } from '../lib/resolve-theme'
import { getImpl, registerDefault } from '../lib/component-impls'

const HOST_NAME = 'native-sheet-host'
/** Horizontal padding the sheet puts around its content. */
export const SHEET_CONTENT_PADDING = 8
let nextSheetId = 0

type SheetState = {
  activeSheetId: number | null
}

const useSheetStore = create<SheetState>(() => ({
  activeSheetId: null,
}))

// @rn-primitives/portal publishes children in useEffect, so the host paints the
// previous sheet for one frame. Footnotes close on the passage-change render,
// and that late publish is what still shows the old note. Publish before paint.
const useSheetPortalStore = create<{ nodes: Record<string, ReactNode> }>(() => ({
  nodes: {},
}))

function SheetPortal({ name, children }: { name: string; children: ReactNode }) {
  useLayoutEffect(() => {
    useSheetPortalStore.setState((state) => ({
      nodes: { ...state.nodes, [name]: children },
    }))
  }, [name, children])
  useLayoutEffect(() => {
    return () => {
      useSheetPortalStore.setState((state) => {
        const nodes = { ...state.nodes }
        delete nodes[name]
        return { nodes }
      })
    }
  }, [name])
  return null
}

function SheetPortalHost() {
  const nodes = useSheetPortalStore((state) => state.nodes)
  return (
    <>
      {Object.entries(nodes).map(([name, node]) => (
        <Fragment key={name}>{node}</Fragment>
      ))}
    </>
  )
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
  // false drops the backdrop entirely, so content behind the sheet stays bright
  // and interactive. The backdrop is removed instead of made transparent because
  // Gorhom reads `enableTouchThrough` only for the initial pointerEvents, then
  // overwrites it to 'auto' on open. An invisible backdrop would still swallow
  // every tap. Tap-to-dismiss goes with the backdrop, so a non-modal caller owns
  // its own dismissal.
  modal?: boolean
  // false stops a pan down, a backdrop tap, or displacement by another sheet
  // from closing the sheet, so the caller's own buttons are the only way out.
  // The sheet yields the host while covered, then reclaims it when the other
  // sheet closes. Panning still drags it.
  dismissible?: boolean
  // Replaces the default Android Back behavior while this sheet is active. Use it
  // instead of a second BackHandler listener, whose order would not be guaranteed.
  onHardwareBackPress?: () => void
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
}

function NativeSheetImpl({
  isOpen,
  openKey,
  contentStyle,
  enableContentPanningGesture,
  onClose,
  onDismissKeyboardStart,
  onClosed,
  modal = true,
  dismissible = true,
  onHardwareBackPress,
  panActiveOffsetY,
  children,
  theme,
  backgroundColor,
  bottomInsetColor,
  keyboardBehavior,
  keyboardBlurBehavior,
  showHeader = false,
  headerTitle,
}: NativeSheetProps) {
  // Stable per-sheet ID, assigned once on first render. useState with a lazy
  // initializer keeps this out of the render-phase ref reads the new
  // react-hooks/refs rule flags (a useRef + .current assignment during render
  // is the older idiom for the same "compute once" intent).
  const [sheetId] = useState(() => nextSheetId++)

  const activeSheetId = useSheetStore((s) => s.activeSheetId)
  const isActive = activeSheetId === sheetId

  useLayoutEffect(() => {
    if (Platform.OS === 'web') return
    useSheetStore.setState((state) => {
      if (isOpen) return { activeSheetId: sheetId }
      if (state.activeSheetId === sheetId) return { activeSheetId: null }
      return state
    })
  }, [isOpen, sheetId])

  // A locked sheet keeps isOpen through displacement. When the covering sheet
  // clears the host, reclaim it so the locked sheet can snap back open.
  useLayoutEffect(() => {
    if (Platform.OS === 'web') return
    if (isOpen && activeSheetId === null) {
      useSheetStore.setState({ activeSheetId: sheetId })
    }
  }, [isOpen, activeSheetId, sheetId])

  useEffect(() => {
    return () => {
      if (Platform.OS === 'web') return
      useSheetStore.setState((state) =>
        state.activeSheetId === sheetId ? { activeSheetId: null } : state,
      )
    }
  }, [sheetId])

  if (Platform.OS === 'web') return null

  return (
    <SheetPortal name={`native-sheet-${sheetId}`}>
      <SheetHost
        isActive={isActive}
        isOpen={isOpen}
        openKey={openKey}
        contentStyle={contentStyle}
        enableContentPanningGesture={enableContentPanningGesture}
        onClose={onClose}
        onDismissKeyboardStart={onDismissKeyboardStart}
        onClosed={onClosed}
        modal={modal}
        dismissible={dismissible}
        onHardwareBackPress={onHardwareBackPress}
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
    </SheetPortal>
  )
}

function SheetHost({
  isActive,
  isOpen,
  openKey,
  contentStyle,
  enableContentPanningGesture,
  onClose,
  onDismissKeyboardStart,
  onClosed,
  modal,
  dismissible,
  onHardwareBackPress,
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
  isActive: boolean
  isOpen: boolean
  openKey?: number
  contentStyle?: StyleProp<ViewStyle>
  enableContentPanningGesture?: boolean
  onClose: () => void
  onDismissKeyboardStart?: () => void
  onClosed?: () => void
  modal: boolean
  dismissible: boolean
  onHardwareBackPress?: () => void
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
  const { width: windowWidth } = useWindowDimensions()
  const { t } = useSdkTranslation()
  const sheetRef = useRef<BottomSheet>(null)
  const wasActiveRef = useRef(false)
  const lastOpenKeyRef = useRef(openKey)
  const closingRef = useRef(false)
  const openedRef = useRef(false)
  const pendingBackDismissRef = useRef(false)
  const userDismissNotifiedRef = useRef(false)
  const showSafeAreaFooter = bottom > 0
  // Safe-area spacing is rendered as a dedicated footer inset (below) rather
  // than paddingBottom here, so it can carry its own color (bottomInsetColor)
  // independent of the sheet surface.
  const bottomSheetContentStyle = useMemo(
    () => StyleSheet.flatten([styles.content, contentStyle]),
    [contentStyle],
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
  // A pre-warmed iOS host can cast a shadow from below the viewport. Follow
  // the animation because isActive turns false before the sheet starts closing.
  const [showShadow, setShowShadow] = useState(false)
  const backgroundStyle = useMemo<StyleProp<ViewStyle>>(() => {
    if (!surfaceColor) return undefined
    // The theme determines the shadow. An explicit backgroundColor alone gets none.
    if (!showShadow || !theme) return { backgroundColor: surfaceColor }
    return { backgroundColor: surfaceColor, boxShadow: SHEET_TOP_SHADOW[theme] }
  }, [showShadow, surfaceColor, theme])
  const handleIndicatorStyle = useMemo<StyleProp<ViewStyle>>(
    () => (theme ? [styles.handle, { backgroundColor: SHEET_HANDLE[theme] }] : styles.handle),
    [theme],
  )

  // Keep closed sheets out of the accessibility tree without changing iOS layout.
  const hideSheetFromAccessibility = !isActive
  // Android 12 also needs the closed host moved out of the way.
  const suppressInactiveSheet = Platform.OS === 'android' && !isActive

  // iOS uses box-none so the full-screen wrapper doesn't swallow taps; Android locks inactive sheets to none (ADR 0006).
  // A non-modal active sheet needs box-none on Android too. Without it the
  // wrapper eats the taps the dropped backdrop was supposed to let through.
  const outerPointerEvents: 'none' | 'box-none' | 'auto' =
    Platform.OS === 'android' ? (isActive ? (modal ? 'auto' : 'box-none') : 'none') : 'box-none'

  // One dismissal can reach both the Gorhom callbacks and displacement when the
  // parent opens another sheet from onClose before it clears isOpen.
  const notifyClosedOnce = useCallback(() => {
    if (userDismissNotifiedRef.current) return
    userDismissNotifiedRef.current = true
    onClose()
  }, [onClose])

  useLayoutEffect(() => {
    // A second footnote tap may keep isActive=true, so use openKey to snap open
    // again even when the boolean state did not change.
    const openKeyChanged = openKey !== lastOpenKeyRef.current
    if (isActive && (!wasActiveRef.current || openKeyChanged)) {
      pendingBackDismissRef.current = false
      userDismissNotifiedRef.current = false
      closingRef.current = false
      sheetRef.current?.snapToIndex(0)
      setShowShadow(true)
    } else if (!isActive && wasActiveRef.current) {
      pendingBackDismissRef.current = false
      closingRef.current = true
      sheetRef.current?.close()
      // Dismissible sheets sync the parent closed so a later open is a real
      // state change. Locked sheets keep isOpen and reclaim the host later.
      if (isOpen && dismissible) notifyClosedOnce()
    }
    wasActiveRef.current = isActive
    lastOpenKeyRef.current = openKey
  }, [isActive, isOpen, openKey, notifyClosedOnce, dismissible])

  const notifyUserDismissed = useCallback(() => {
    if (closingRef.current || !wasActiveRef.current) return
    notifyClosedOnce()
  }, [notifyClosedOnce])

  // Close through Gorhom, like a backdrop tap, so the dismiss callbacks still fire.
  // Keep the dismiss intent until the sheet settles: on Android reopen, an early
  // close() during the opening animation can no-op inside Gorhom, so
  // handleSheetAnimate and handleSheetChange retry close() once Gorhom accepts it.
  useEffect(() => {
    if (!isActive || !dismissible || onHardwareBackPress) {
      pendingBackDismissRef.current = false
    }
    if (Platform.OS !== 'android' || !isActive) return
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (onHardwareBackPress) {
        onHardwareBackPress()
        return true
      }
      if (dismissible) {
        pendingBackDismissRef.current = true
        sheetRef.current?.close()
      }
      return true
    })
    return () => subscription.remove()
  }, [isActive, dismissible, onHardwareBackPress])

  const handleSheetChange = useCallback(
    (index: number) => {
      if (index !== -1) {
        openedRef.current = true
        userDismissNotifiedRef.current = false
        closingRef.current = false
        if (pendingBackDismissRef.current) {
          pendingBackDismissRef.current = false
          if (dismissible && !onHardwareBackPress && wasActiveRef.current) {
            sheetRef.current?.close()
          }
        }
        return
      }
      pendingBackDismissRef.current = false
      // User pan/backdrop dismiss while the parent still thinks the sheet is open.
      // Do not clear `closingRef` here — `handleSheetClosed` owns that so a
      // parent-driven close still sees the guard when Gorhom fires `onClose`
      // after `onChange(-1)`.
      notifyUserDismissed()
    },
    [notifyUserDismissed, dismissible, onHardwareBackPress],
  )

  // Gorhom's `onClose` runs whenever a close animation finishes at -1, including
  // when close interrupts an unfinished open (index never left -1, so
  // `onChange(-1)` is skipped). That path is what drains pending verse actions.
  const handleSheetClosed = useCallback(() => {
    const finishedDismiss = closingRef.current || wasActiveRef.current
    const notifySkippedChange = !openedRef.current
    pendingBackDismissRef.current = false
    openedRef.current = false
    closingRef.current = false
    setShowShadow(false)
    // Back can interrupt an unfinished open, which skips `onChange(-1)`.
    if (notifySkippedChange) notifyUserDismissed()
    if (finishedDismiss) onClosed?.()
  }, [notifyUserDismissed, onClosed])

  const handleSheetAnimate = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (toIndex === -1 && fromIndex >= 0) {
        onDismissKeyboardStart?.()
        return
      }
      if (
        toIndex >= 0 &&
        pendingBackDismissRef.current &&
        dismissible &&
        !onHardwareBackPress &&
        wasActiveRef.current
      ) {
        sheetRef.current?.close()
      }
    },
    [onDismissKeyboardStart, dismissible, onHardwareBackPress],
  )

  const renderSheetBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        pressBehavior={dismissible ? 'close' : 'none'}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
      />
    ),
    [dismissible],
  )

  return (
    <View
      testID="native-sheet-inert-host"
      pointerEvents={outerPointerEvents}
      accessibilityElementsHidden={hideSheetFromAccessibility}
      importantForAccessibility={suppressInactiveSheet ? 'no-hide-descendants' : 'auto'}
      collapsable={false}
      style={StyleSheet.absoluteFill}
    >
      <BottomSheet
        ref={sheetRef}
        index={-1}
        animateOnMount={!suppressInactiveSheet}
        detached={suppressInactiveSheet && bottom > 0}
        bottomInset={suppressInactiveSheet ? bottom : 0}
        containerStyle={suppressInactiveSheet ? styles.inactiveContainer : undefined}
        enablePanDownToClose={!suppressInactiveSheet && dismissible}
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
        accessible={Platform.OS === 'android' && !suppressInactiveSheet}
        accessibilityElementsHidden={hideSheetFromAccessibility}
        importantForAccessibility={suppressInactiveSheet ? 'no-hide-descendants' : 'auto'}
        onChange={handleSheetChange}
        onClose={handleSheetClosed}
        onAnimate={handleSheetAnimate}
        style={sheetStyle}
        handleIndicatorStyle={handleIndicatorStyle}
      >
        <BottomSheetView
          pointerEvents={suppressInactiveSheet ? 'none' : 'auto'}
          accessibilityElementsHidden={hideSheetFromAccessibility}
          importantForAccessibility={suppressInactiveSheet ? 'no-hide-descendants' : 'auto'}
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
    </View>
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
      <SheetPortalHost />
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
