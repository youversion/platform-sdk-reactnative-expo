import { logSdkError, logSdkWarn } from '../sdk-log'

describe('sdk log helpers', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('prefixes console.error and keeps the error level', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const cause = new Error('boom')

    logSdkError('Something failed', cause)

    expect(error).toHaveBeenCalledWith(cause, '[YouVersion SDK] Something failed')
  })

  it('logs a rejected callback without mutating the host error', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const hostError = new Error('hostHandler')
    const originalStack = hostError.stack
    const originalMessage = hostError.message

    await Promise.reject(hostError).catch((cause: unknown) => {
      logSdkError('An onNotesChanged listener threw.', cause)
    })

    expect(error).toHaveBeenCalledWith(
      hostError,
      '[YouVersion SDK] An onNotesChanged listener threw.',
    )
    expect(error.mock.calls[0]?.[0]).toBe(hostError)
    expect(hostError.stack).toBe(originalStack)
    expect(hostError.message).toBe(originalMessage)
  })

  it('logs a message with no cause', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined)

    logSdkError('Something failed')

    expect(error).toHaveBeenCalledWith('[YouVersion SDK] Something failed')
  })

  it('prefixes console.warn and keeps the warn level', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)

    logSdkWarn('Something to check')

    expect(warn).toHaveBeenCalledWith('[YouVersion SDK] Something to check')
  })
})
