import { createContext, use, useMemo } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import * as PopoverPrimitive from '@rn-primitives/popover'
import { StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { StyleProp, ViewStyle } from 'react-native'

import { useTokens } from '../../hooks/index'
import { SDK_POPOVER_HOST_NAME } from '../../lib/sdk-portal-hosts'
import { createVariants } from '../../lib/variants'
import { sansFace } from '../../theme/fonts'
import { Text } from './text'
import type { TextProps } from './text'

const CONTENT_WIDTH = 288
const CONTENT_PADDING = 16
const CONTENT_SIDE_OFFSET = 4
/** Gap kept between the content and the safe area when it would otherwise collide. */
const EDGE_MARGIN = 8
const DISABLED_OPACITY = 0.5

const popoverContentVariants = createVariants((tokens) => ({
  base: {
    width: CONTENT_WIDTH,
    padding: CONTENT_PADDING,
    borderRadius: tokens.radius.surface,
    borderWidth: 1,
    borderColor: tokens.border,
    backgroundColor: tokens.popover,
    shadowColor: tokens.foreground,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 3,
  },
}))

const styles = StyleSheet.create({
  disabled: { opacity: DISABLED_OPACITY },
})

type PopoverContentContextValue = {
  readonly foreground: string
  readonly accent: string
}

const PopoverContentContext = createContext<PopoverContentContextValue | null>(null)

function usePopoverContentContext(): PopoverContentContextValue {
  const context = use(PopoverContentContext)
  if (context === null) {
    throw new Error('Popover.Text and Popover.Close must be rendered inside <Popover.Content>')
  }
  return context
}

export type PopoverProps = Omit<PopoverPrimitive.RootProps, 'style'> & {
  style?: StyleProp<ViewStyle>
}

function PopoverRoot({ style, ...props }: PopoverProps): ReactNode {
  return <PopoverPrimitive.Root {...props} style={style} />
}

export type PopoverTriggerProps = Omit<ComponentProps<typeof PopoverPrimitive.Trigger>, 'style'> & {
  style?: StyleProp<ViewStyle>
}

function PopoverTrigger({ style, disabled, ...props }: PopoverTriggerProps): ReactNode {
  return (
    <PopoverPrimitive.Trigger
      disabled={disabled}
      {...props}
      style={[style, disabled === true && styles.disabled]}
    />
  )
}

export type PopoverContentProps = Omit<PopoverPrimitive.ContentProps, 'style'> & {
  style?: StyleProp<ViewStyle>
}

function PopoverContent({
  style,
  align = 'center',
  sideOffset = CONTENT_SIDE_OFFSET,
  ...props
}: PopoverContentProps): ReactNode {
  const tokens = useTokens()
  const context = useMemo(
    () => ({ foreground: tokens.popoverForeground, accent: tokens.accent }),
    [tokens.popoverForeground, tokens.accent],
  )
  // Collision avoidance clamps to the raw screen edge without insets, which
  // put the lowest menu rows under Android's gesture bar.
  const safeArea = useSafeAreaInsets()
  const insets = useMemo(
    () => ({
      top: safeArea.top + EDGE_MARGIN,
      bottom: safeArea.bottom + EDGE_MARGIN,
      left: safeArea.left + EDGE_MARGIN,
      right: safeArea.right + EDGE_MARGIN,
    }),
    [safeArea.top, safeArea.bottom, safeArea.left, safeArea.right],
  )

  return (
    <PopoverPrimitive.Portal hostName={SDK_POPOVER_HOST_NAME}>
      <PopoverPrimitive.Overlay style={StyleSheet.absoluteFill} testID="popover-overlay" />
      <PopoverContentContext.Provider value={context}>
        <PopoverPrimitive.Content
          align={align}
          sideOffset={sideOffset}
          insets={insets}
          {...props}
          style={StyleSheet.flatten([popoverContentVariants(tokens), style])}
        />
      </PopoverContentContext.Provider>
    </PopoverPrimitive.Portal>
  )
}

export type PopoverTextProps = Omit<TextProps, 'variant'>

function PopoverText({ style, ...props }: PopoverTextProps): ReactNode {
  const context = usePopoverContentContext()
  const tokens = useTokens()
  return (
    <Text
      {...props}
      variant="body"
      style={[
        {
          color: context.foreground,
          ...sansFace(tokens.fontFamily.sans, 500),
          ...tokens.typography.sm,
        },
        style,
      ]}
    />
  )
}

export type PopoverCloseProps = Omit<PopoverPrimitive.CloseProps, 'style'> & {
  style?: StyleProp<ViewStyle>
}

function PopoverClose({ style, disabled, ...props }: PopoverCloseProps): ReactNode {
  const context = usePopoverContentContext()
  const tokens = useTokens()
  return (
    <PopoverPrimitive.Close
      accessibilityRole="button"
      disabled={disabled}
      {...props}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          borderRadius: tokens.radius.full,
        },
        style,
        // Ghost Button: fill with accent while pressed so a menu row looks live.
        // Accent comes from Content, which resolves tokens before the portal —
        // the host tree is the provider scheme, not a nested Reader theme.
        pressed && { backgroundColor: context.accent },
        disabled === true && styles.disabled,
      ]}
    />
  )
}

/** Themed popover primitive. Internal — see UI Primitives in AGENTS.md. */
export const Popover = Object.assign(PopoverRoot, {
  Trigger: PopoverTrigger,
  Content: PopoverContent,
  Text: PopoverText,
  Close: PopoverClose,
})
