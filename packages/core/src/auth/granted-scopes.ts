import { z } from 'zod'

import { mmkvStorage } from '../storage/mmkv-storage'
import { DEFAULT_SCOPES, MMKV_AUTH_KEYS } from './constants'
import type { AuthScope } from './types'

const cachedScopesSchema = z.object({
  userId: z.string(),
  scopes: z.array(z.string()),
})

/**
 * `undefined` means the token response omitted `scope`, so the grant is unknown.
 * A present string is the grant, including an empty one.
 * Unknown tokens stay. The server can add a scope this SDK does not name yet.
 */
export function parseGrantedScopes(scope: string | undefined): string[] | null {
  if (scope === undefined) {
    return null
  }
  return scope.split(/\s+/).filter((part) => part.length > 0)
}

/**
 * Resolve scopes after a successful sign-in.
 *
 * When the token omits `scope`, RFC 6749 says the grant matches what we asked
 * for. Union that with the same user's cache so a host-only re-sign-in does not
 * drop earlier extras (`write_notes`) the server may still have granted.
 */
export function resolveGrantedScopesAfterSignIn(
  tokenScope: string | undefined,
  userId: string | null,
  requested: readonly string[],
): string[] | null {
  const parsed = parseGrantedScopes(tokenScope)
  if (parsed !== null) {
    return parsed
  }
  const cached = loadCachedGrantedScopes(userId)
  if (cached === null && requested.length === 0) {
    return null
  }
  return [...new Set([...(cached ?? []), ...requested])]
}

/**
 * Resolve scopes after a token refresh.
 *
 * `null` means the response omitted `scope` — leave the grant alone.
 * A present string is unioned with this user's cache so a narrower refresh
 * cannot drop extras (e.g. `write_notes`) from an earlier notes sign-in.
 */
export function resolveGrantedScopesAfterRefresh(
  tokenScope: string | undefined,
  userId: string | null,
): string[] | null {
  const parsed = parseGrantedScopes(tokenScope)
  if (parsed === null) {
    return null
  }
  const cached = loadCachedGrantedScopes(userId)
  return [...new Set([...(cached ?? []), ...parsed])]
}

export function loadCachedGrantedScopes(userId: string | null): string[] | null {
  if (userId === null) {
    return null
  }
  try {
    const raw = mmkvStorage.getString(MMKV_AUTH_KEYS.grantedScopes)
    if (raw == null) {
      return null
    }
    const parsed = cachedScopesSchema.safeParse(JSON.parse(raw))
    if (!parsed.success || parsed.data.userId !== userId) {
      return null
    }
    return parsed.data.scopes
  } catch {
    return null
  }
}

export function saveGrantedScopes(userId: string | null, scopes: readonly string[]): void {
  if (userId === null) {
    return
  }
  try {
    mmkvStorage.set(MMKV_AUTH_KEYS.grantedScopes, JSON.stringify({ userId, scopes }))
  } catch {
    // The in-memory list is what this session reads. A failed cache write must not fail sign-in.
  }
}

export function clearGrantedScopes(): void {
  try {
    mmkvStorage.remove(MMKV_AUTH_KEYS.grantedScopes)
  } catch {
    // Callers still drop the in-memory list.
  }
}

/**
 * Host scopes win as the base. Extra scopes from this call are appended and duplicates drop.
 * No host list means the defaults, so an extra-only call still asks for profile and email.
 */
export function mergeSignInScopes(
  configured: readonly AuthScope[] | undefined,
  extra: readonly AuthScope[] | undefined,
): readonly AuthScope[] | undefined {
  if (extra === undefined) {
    return configured
  }
  const base = configured ?? DEFAULT_SCOPES
  return [...new Set([...base, ...extra])]
}
