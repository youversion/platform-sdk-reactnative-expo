/**
 * Success-or-failure value used by the SDK API helpers. Import Result, ok,
 * and err from this module. ok wraps a value; err wraps an error.
 */
export type Result<Value, Error> = { ok: true; value: Value } | { ok: false; error: Error }

export function ok<Value>(value: Value): Result<Value, never> {
  return { ok: true, value }
}

export function err<Error>(error: Error): Result<never, Error> {
  return { ok: false, error }
}
