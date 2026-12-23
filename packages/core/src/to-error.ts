/**
 * Turns a caught value into an Error.
 *
 * `catch` binds `unknown`. Callers convert at the boundary with this helper
 * so later code only ever sees an Error.
 */
export function toError(cause: unknown): Error {
  if (cause instanceof Error) {
    return cause
  }
  return new Error(String(cause))
}
