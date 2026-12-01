import { createContext } from 'react'
import type { DataExchangeOutcome } from './data-exchange'
import type { AuthPermission, AuthScope, YVUserInfo } from './types'

/**
 * What {@link AuthContextValue.getAccessToken} resolves to. `refresh-failed`
 * means the refresh did not land (endpoint down, network out) — the session
 * itself is still intact, so treat it as transient, not as signed out.
 *
 * Without `{ force: true }`, `ok` is not "freshly minted": it may be an
 * unexpired leftover no refresh was owed for. With `force: true`, `ok` means
 * the endpoint minted on this call: a force caller joins any in-flight refresh,
 * then mints again, so the token is newer than the 401 that provoked the force.
 * `refresh-failed` includes a force that did not land even if an unexpired
 * leftover remains.
 *
 * `userId` is whose token this is, read in the same synchronous block as the
 * token itself. A caller that captured an identity earlier must compare against
 * this, not against a `userInfo` it read from a render: the provider writes both
 * refs together on sign-in, so anything reading identity through React state
 * lags the token by a render and can pass an owner check it should have failed.
 */
export type AccessTokenResult =
  | { status: 'ok'; token: string; userId: string | null }
  | { status: 'unavailable'; reason: 'signed-out' | 'refresh-failed' }

export type GetAccessTokenOptions = {
  /** Hit the token endpoint even when the current token is still inside leeway. */
  force?: boolean
}

export type SignInOptions = {
  /**
   * OAuth scopes for this attempt. Merged with `auth.scopes` (or the defaults
   * when the host set none), then with `read_notes` / `write_notes`. Duplicates
   * drop. Does not change `auth.permissions`.
   */
  scopes?: readonly AuthScope[]
}

export type AuthContextValue = {
  isAuthenticated: boolean
  accessToken: string | null
  userInfo: YVUserInfo | null
  error: Error | null
  signIn: (options?: SignInOptions) => Promise<void>
  signOut: () => Promise<void>
  refreshNow: () => Promise<void>
  /**
   * Resolve a token that is verifiably fresh, or say why one is unavailable.
   * Refreshes **only if the token is at or near expiry**, unless
   * `{ force: true }` — that always hits the token endpoint, like
   * {@link refreshNow}, and reports whether the mint landed. Cheap enough to
   * await on every user gesture without `force`.
   *
   * It reports whether the refresh worked, so a caller can tell "refreshed" from
   * "still expired" and stop a doomed request before it 401s and gets misread as
   * a revoked grant. Exists so an expired token cannot be mistaken for a missing
   * permission (Swift's `hasValidToken()` parity). A forced call that fails
   * reports `refresh-failed` even when an unexpired leftover is still in hand —
   * that leftover is what a 401 just refused.
   *
   * Await it on the **send** path, immediately before an auth-sensitive request
   * — not in front of whatever the user just tapped. When a refresh is due this
   * costs a full token round-trip, so anything optimistic should have painted
   * already. `useHighlights` is the worked example. The highlight write-queue
   * drain is the worked example of `{ force: true }`.
   *
   * Single-flight for a non-force caller: a refresh already in flight is
   * **joined**, not skipped, so once this resolves the token is the current one.
   * A force caller joins that run, then starts its own mint. It never rejects,
   * and a failed refresh also surfaces through {@link error}, exactly as the
   * periodic refresh does.
   */
  getAccessToken: (options?: GetAccessTokenOptions) => Promise<AccessTokenResult>
  isLoading: boolean
  /**
   * What the app **asked for** on its `auth` config — never what was granted.
   * Always an array; `[]` when `auth` is unconfigured. Pairs with
   * {@link grantedPermissions}, which answers the different question.
   */
  requestedPermissions: readonly AuthPermission[]
  /**
   * Three-state grant: `null` = unknown / never requested, `[]` = requested and
   * denied, populated = granted. Unrecognized values are kept verbatim so a
   * server-side addition never reads as a denial.
   *
   * Seeded synchronously from a per-user cache, so it is populated on the first
   * render while `isLoading` is still `true` — gate real work on
   * `isAuthenticated` / `isLoading` too.
   */
  grantedPermissions: readonly string[] | null
  /**
   * Scopes from the token response `scope` string, cached per user.
   * An empty array means the token sent an empty scope. Tokens this SDK does
   * not name are kept. A refresh that omits `scope` leaves this list alone; a
   * present refresh `scope` is unioned with the cache so note extras are not
   * dropped. A sign-in that omits `scope` resolves to the scopes we asked for,
   * unioned with this user's cache (RFC 6749), so `null` is mainly "never
   * learned a grant for this user yet."
   */
  grantedScopes: readonly string[] | null
  /**
   * Whether `permission` is in {@link grantedPermissions}; false when unknown.
   * Advisory — the server remains the enforcement point.
   */
  hasPermission: (permission: AuthPermission) => boolean
  /** Drop a stale cached grant (e.g. after a 401/403 write) so the next pre-flight re-prompts. */
  invalidatePermissions: () => void
  /**
   * Drop cached OAuth scopes (e.g. after a notes 401/403) so the next sign-in
   * can request `write_notes` again instead of trusting a stale grant.
   */
  invalidateGrantedScopes: () => void
  /**
   * Asks an already signed-in user to grant `permissions` on the spot, via
   * YouVersion's hosted consent page — no sign-out required. A `granted`
   * outcome merges into {@link grantedPermissions}, so `hasPermission` answers
   * true on the next render. Fails immediately with `not-signed-in` when there
   * is no token.
   */
  requestPermissions: (permissions: readonly AuthPermission[]) => Promise<DataExchangeOutcome>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
