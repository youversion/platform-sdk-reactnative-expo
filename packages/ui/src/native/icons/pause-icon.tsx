import type { ReactNode } from 'react'
import Svg, { Path, type SvgProps } from 'react-native-svg'

export function PauseIcon({ color, size = 24, ...props }: SvgProps & { size?: number }): ReactNode {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="11.5 9.5 18 21"
      fill="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      {...props}
    >
      <Path
        d="M24.6143 29.25C23.3089 29.25 22.25 28.1911 22.25 26.8857L22.25 12.4473C22.2503 11.1421 23.309 10.084 24.6143 10.084L25.6367 10.084C26.9418 10.0842 27.9997 11.1422 28 12.4473L28 26.8857C28 28.191 26.942 29.2498 25.6367 29.25L24.6143 29.25ZM15.0312 29.25C13.7259 29.25 12.667 28.1911 12.667 26.8857L12.667 12.4473C12.6673 11.1421 13.726 10.084 15.0313 10.084L16.0537 10.084C17.3589 10.0841 18.4167 11.1422 18.417 12.4473L18.417 26.8857C18.417 28.1911 17.359 29.2499 16.0537 29.25L15.0312 29.25Z"
        fill={color}
      />
    </Svg>
  )
}
