import { touchSlop } from '../touch-target'

describe('touchSlop', () => {
  it('grows a short control to 44pt on iOS and 48dp on Android', () => {
    expect(touchSlop(44, 24, 'ios')).toEqual({ top: 10, bottom: 10, left: 0, right: 0 })
    expect(touchSlop(44, 24, 'android')).toEqual({ top: 12, bottom: 12, left: 2, right: 2 })
  })

  it('grows a narrow control sideways', () => {
    expect(touchSlop(32, 44, 'ios')).toEqual({ top: 0, bottom: 0, left: 6, right: 6 })
  })

  it('adds nothing to a control already large enough', () => {
    expect(touchSlop(58, 58, 'android')).toEqual({ top: 0, bottom: 0, left: 0, right: 0 })
  })
})
