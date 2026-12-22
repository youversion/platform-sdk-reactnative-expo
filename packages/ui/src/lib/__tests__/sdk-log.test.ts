import { logSdkError, logSdkWarn } from '../sdk-log'

describe('sdk log helpers', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('prefixes console.error and keeps the error level', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const cause = new Error('boom')

    logSdkError('Something failed', cause)

    expect(error).toHaveBeenCalledWith('[YouVersion SDK] Something failed', cause)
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
