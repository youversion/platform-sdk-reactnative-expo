export const SECURE_STORAGE_KEYS = {
  accessToken: 'yvp.accessToken',
  refreshToken: 'yvp.refreshToken',
} as const

export const MMKV_AUTH_KEYS = {
  expiryDateISO: 'yvp.expiryDate',
  cachedUserInfo: 'yvp.userInfo',
  grantedPermissions: 'yvp.grantedPermissions',
  grantedScopes: 'yvp.grantedScopes',
} as const

export const DEFAULT_SCOPES = ['profile', 'email', 'read_notes', 'write_notes'] as const
export type DefaultScope = (typeof DEFAULT_SCOPES)[number]

/** Always merged into every `signIn`, including when the host sets a custom `scopes` list. */
export const NOTE_SCOPES = ['read_notes', 'write_notes'] as const satisfies readonly DefaultScope[]

export const REFRESH_LEEWAY_SECONDS = 60 // 60 seconds
