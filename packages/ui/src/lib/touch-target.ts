import { Platform, type Insets } from 'react-native'

/** Apple's 44pt and Material's 48dp minimum touch targets. */
export function minTouchTarget(platform: string = Platform.OS): number {
  return platform === 'android' ? 48 : 44
}

/** Grows a control's touch area to the platform minimum without enlarging what it draws. */
export function touchSlop(width: number, height: number, platform: string = Platform.OS): Insets {
  const target = minTouchTarget(platform)
  const horizontal = Math.max(0, (target - width) / 2)
  const vertical = Math.max(0, (target - height) / 2)
  return { top: vertical, bottom: vertical, left: horizontal, right: horizontal }
}
