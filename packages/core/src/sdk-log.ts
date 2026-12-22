const PREFIX = '[YouVersion SDK]'

/** Log an SDK error. Level stays `console.error`. */
export function logSdkError(message: string, cause?: unknown): void {
  if (cause === undefined) {
    console.error(`${PREFIX} ${message}`)
    return
  }
  console.error(`${PREFIX} ${message}`, cause)
}

/** Log an SDK warning. Level stays `console.warn`. */
export function logSdkWarn(message: string): void {
  console.warn(`${PREFIX} ${message}`)
}
