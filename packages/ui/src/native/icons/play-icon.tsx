import type { ReactNode } from 'react'
import Svg, { Path, type SvgProps } from 'react-native-svg'

export function PlayIcon({ color, size = 24, ...props }: SvgProps & { size?: number }): ReactNode {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="32 19 48 58"
      fill="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      {...props}
    >
      <Path
        d="M39.811 20.146L78.133 44.672C80.5623 46.1744 80.5623 49.8256 78.133 51.328L39.81 75.854C37.041 77.626 33.332 75.721 33.332 72.526V23.474C33.332 20.279 37.043 18.374 39.811 20.146Z"
        fill={color}
      />
    </Svg>
  )
}
