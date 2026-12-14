import type { ReactNode } from 'react'
import Svg, { Path, type SvgProps } from 'react-native-svg'

/** Decorative. The button around it carries the localized label. */
export function PlayIcon({
  color,
  size = 18,
  ...props
}: SvgProps & { size?: number }): ReactNode {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" {...props}>
      <Path d="M8 5v14l11-7L8 5z" fill={color} />
    </Svg>
  )
}
