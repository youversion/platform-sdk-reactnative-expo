import { act, renderHook } from '@testing-library/react-native'
import { Keyboard } from 'react-native'

import { useKeyboardFrame } from '../hooks/use-keyboard-frame'

afterEach(() => {
  jest.restoreAllMocks()
})

describe('useKeyboardFrame', () => {
  it('is null while inactive, even with the keyboard up', () => {
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true)
    jest
      .spyOn(Keyboard, 'metrics')
      .mockReturnValue({ screenX: 0, screenY: 500, width: 390, height: 344 })
    const { result } = renderHook(() => useKeyboardFrame(false))
    expect(result.current).toBeNull()
  })

  it('starts from a keyboard that is already up when it becomes active', async () => {
    // Android sends no show event when focus moves between fields under an open keyboard.
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true)
    jest
      .spyOn(Keyboard, 'metrics')
      .mockReturnValue({ screenX: 0, screenY: 500, width: 390, height: 344 })
    const { result, rerender } = renderHook(
      ({ active }: { active: boolean }) => useKeyboardFrame(active),
      {
        initialProps: { active: false },
      },
    )
    await act(async () => {
      rerender({ active: true })
    })
    expect(result.current).toEqual({ screenY: 500, height: 344 })
  })

  it('stays null when no keyboard is up', async () => {
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false)
    const { result } = renderHook(() => useKeyboardFrame(true))
    await act(async () => {})
    expect(result.current).toBeNull()
  })
})
