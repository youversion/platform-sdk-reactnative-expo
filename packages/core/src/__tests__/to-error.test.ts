import { toError } from '../to-error'

describe('toError', () => {
  it('returns the same Error instance', () => {
    const caught = new Error('already an error')
    expect(toError(caught)).toBe(caught)
  })

  it('wraps a non-Error value', () => {
    expect(toError('nope')).toEqual(new Error('nope'))
  })
})
