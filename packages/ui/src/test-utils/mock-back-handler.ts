import { act } from '@testing-library/react-native'
import { BackHandler } from 'react-native'

type BackListener = Parameters<typeof BackHandler.addEventListener>[1]

/** Jest resolves the iOS no-op BackHandler. This follows Android: newest first, until one returns true. */
export function mockBackHandler() {
  const listeners: BackListener[] = []
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.push(listener)
    return {
      remove: () => {
        const index = listeners.indexOf(listener)
        if (index !== -1) listeners.splice(index, 1)
      },
    }
  })
  return {
    listeners,
    /** True when a listener consumed Back; false means Android would leave the app. */
    pressBack(): boolean {
      const event = { type: 'hardwareBackPress', timeStamp: 0 }
      let consumed = false
      act(() => {
        consumed = [...listeners].reverse().some((listener) => listener(event) === true)
      })
      return consumed
    },
  }
}
