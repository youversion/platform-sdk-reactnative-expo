import type { ReactNode } from 'react'
import Svg, { Path, type SvgProps } from 'react-native-svg'

export function EyeIcon({
  color,
  size = 16,
  ...props
}: SvgProps & { size?: number }): ReactNode {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 14 14"
      fill="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      {...props}
    >
      <Path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8.75 7C8.75 7.9665 7.9665 8.75 7 8.75C6.0335 8.75 5.25 7.9665 5.25 7C5.25 6.0335 6.0335 5.25 7 5.25C7.9665 5.25 8.75 6.0335 8.75 7ZM7.58333 7C7.58333 7.32217 7.32217 7.58333 7 7.58333C6.67783 7.58333 6.41667 7.32217 6.41667 7C6.41667 6.67783 6.67783 6.41667 7 6.41667C7.32217 6.41667 7.58333 6.67783 7.58333 7Z"
        fill={color}
      />
      <Path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M1.75 6.85708C1.75 6.75948 1.77379 6.66443 1.8252 6.58147C2.19395 5.98633 3.91889 3.5 7 3.5C10.0811 3.5 11.806 5.98633 12.1748 6.58147C12.2262 6.66443 12.25 6.75948 12.25 6.85708V7.14292C12.25 7.24052 12.2262 7.33557 12.1748 7.41853C11.806 8.01367 10.0811 10.5 7 10.5C3.91889 10.5 2.19396 8.01367 1.8252 7.41853C1.77379 7.33557 1.75 7.24052 1.75 7.14292V6.85708ZM7 4.66667C9.18724 4.66667 10.5591 6.28311 11.0544 7C10.5591 7.71689 9.18724 9.33333 7 9.33333C4.81276 9.33333 3.44092 7.71689 2.94562 7C3.44092 6.28311 4.81276 4.66667 7 4.66667Z"
        fill={color}
      />
    </Svg>
  )
}
