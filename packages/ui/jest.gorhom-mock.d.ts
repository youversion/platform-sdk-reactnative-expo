import type { ReactElement, ReactNode } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'

export type BackdropRenderProps = {
  animatedIndex: { value: number }
}

export type BackdropElement = ReactElement<{ onPress?: () => void; pressBehavior?: string }>

export type CapturedBottomSheetProps = {
  backdropComponent?: (props: BackdropRenderProps) => BackdropElement | null
  onAnimate?: (fromIndex: number, toIndex: number) => void
  style?: StyleProp<ViewStyle>
  detached?: boolean
  bottomInset?: number
  containerStyle?: ViewStyle
  handleComponent?: ReactNode
  backgroundComponent?: ReactNode
  enablePanDownToClose?: boolean
  enableHandlePanningGesture?: boolean
  enableContentPanningGesture?: boolean
  accessible?: boolean
  accessibilityElementsHidden?: boolean
  importantForAccessibility?: string
  backgroundStyle?: ViewStyle
  handleIndicatorStyle?: ViewStyle | ViewStyle[]
  activeOffsetY?: [number, number]
}

export const latestBottomSheetProps: CapturedBottomSheetProps & {
  onChange?: (index: number) => void
  onClose?: () => void
  onAnimate?: (fromIndex: number, toIndex: number) => void
}

export function resetLatestBottomSheetProps(): void

/** When true, `snapToIndex` starts an open without firing `onChange`. */
export function setDeferOpenCompletion(value: boolean): void

/** When true, `close()` has no effect while a deferred open has not completed yet. */
export function setIgnoreCloseWhileOpening(value: boolean): void

/** Finish a deferred open, as Gorhom does when the open animation ends. */
export function completePendingOpen(): void

/** When true, `close()` waits for `completePendingClose()` to fire `onChange` / `onClose`. */
export function setDeferCloseCompletion(value: boolean): void

/** Finish a deferred close, as Gorhom does when the close animation ends. */
export function completePendingClose(): void

/** When true, `snapToIndex` skips `onChange` if the sheet is already at that index. */
export function setSkipOnChangeWhenSnapToCurrentIndex(value: boolean): void

export function createGorhomMock(): {
  __esModule: true
  default: unknown
  BottomSheetBackdrop: unknown
  BottomSheetView: unknown
}
