import { useEffect, useState } from 'react'
import { Keyboard, type KeyboardEvent } from 'react-native'

import type { KeyboardFrame } from '../../lib/search-list-keyboard-padding'

/** The software keyboard's frame while `active`, or null when it is hidden. */
export function useKeyboardFrame(active: boolean): KeyboardFrame | null {
  const [keyboard, setKeyboard] = useState<KeyboardFrame | null>(null)

  useEffect(() => {
    if (!active) {
      setKeyboard(null)
      return
    }

    const onShow = (event: KeyboardEvent) => {
      const { screenY, height } = event.endCoordinates
      setKeyboard((current) => {
        if (current?.screenY === screenY && current.height === height) {
          return current
        }
        return { screenY, height }
      })
    }
    const onHide = () => {
      setKeyboard(null)
    }
    const subscriptions = [
      Keyboard.addListener('keyboardWillShow', onShow),
      Keyboard.addListener('keyboardDidShow', onShow),
      Keyboard.addListener('keyboardWillHide', onHide),
      Keyboard.addListener('keyboardDidHide', onHide),
    ]
    return () => {
      for (const subscription of subscriptions) {
        subscription.remove()
      }
    }
  }, [active])

  return keyboard
}
