import type { AuthContextValue } from '@youversion/platform-react-native-expo-core'

export function grantedPermissionLabels({
  grantedScopes,
  grantedPermissions,
}: Pick<AuthContextValue, 'grantedScopes' | 'grantedPermissions'>): string[] {
  // Highlights can arrive as a single permission, separate from OAuth scopes.
  const grants = new Set([...(grantedScopes ?? []), ...(grantedPermissions ?? [])])
  return Array.from(grants, (grant) => {
    if (grant === 'openid') return 'OpenID'
    return grant.charAt(0).toUpperCase() + grant.slice(1).replaceAll('_', ' ')
  })
}
