import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Resolves after the next commit, so code awaiting a sign-in reads the auth
 * state that sign-in rendered rather than the closure's stale copy.
 */
export function useNextRender(): () => Promise<void> {
  const waiters = useRef<Array<() => void>>([])
  const [, bump] = useState(0)

  useEffect(() => {
    const pending = waiters.current
    waiters.current = []
    for (const resolve of pending) {
      resolve()
    }
  })

  return useCallback(
    () =>
      new Promise<void>((resolve) => {
        waiters.current.push(resolve)
        bump((count) => count + 1)
      }),
    [],
  )
}
