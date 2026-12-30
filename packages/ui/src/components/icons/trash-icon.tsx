import type { ReactNode } from 'react'
import Svg, { Path, type SvgProps } from 'react-native-svg'

/**
 * The swipe Delete glyph: a filled bin whose slats are cut out.
 *
 * Decorative: the swipe button carries the localized label.
 */
export function TrashIcon({ color, size = 24, ...props }: SvgProps & { size?: number }): ReactNode {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      {...props}
    >
      <Path
        d="M9 4.5V3.75A1.75 1.75 0 0 1 10.75 2h2.5A1.75 1.75 0 0 1 15 3.75v.75h4.25a.75.75 0 0 1 0 1.5H4.75a.75.75 0 0 1 0-1.5H9Zm1.5 0h3v-.75a.25.25 0 0 0-.25-.25h-2.5a.25.25 0 0 0-.25.25v.75Z"
        fill={color}
      />
      <Path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M5.5 7h13l-1 12.2A2 2 0 0 1 15.5 21h-7a2 2 0 0 1-2-1.8L5.5 7Zm3.75 2.5h1.5v9h-1.5v-9Zm2 0h1.5v9h-1.5v-9Zm2 0h1.5v9h-1.5v-9Z"
        fill={color}
      />
    </Svg>
  )
}
