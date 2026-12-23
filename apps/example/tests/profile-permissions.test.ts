import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { grantedPermissionLabels } from '../src/lib/profile-permissions.ts'

describe('Profile permissions', () => {
  it('shows only the granted subset, with read and write listed separately', () => {
    const session = {
      grantedScopes: ['openid', 'profile', 'read_notes', 'read_highlights'],
      grantedPermissions: [],
    }
    assert.deepEqual(grantedPermissionLabels(session), [
      'OpenID',
      'Profile',
      'Read notes',
      'Read highlights',
    ])
    assert.deepEqual(
      grantedPermissionLabels({
        ...session,
        grantedScopes: [...session.grantedScopes, 'write_highlights'],
      }),
      ['OpenID', 'Profile', 'Read notes', 'Read highlights', 'Write highlights'],
    )
  })

  it('includes a later highlights grant without inventing individual scopes', () => {
    const grantedScopes = ['email', 'write_notes']
    assert.deepEqual(grantedPermissionLabels({ grantedScopes, grantedPermissions: null }), [
      'Email',
      'Write notes',
    ])
    assert.deepEqual(
      grantedPermissionLabels({ grantedScopes, grantedPermissions: ['highlights'] }),
      ['Email', 'Write notes', 'Highlights'],
    )
  })

  it('does not infer grants from missing or empty data', () => {
    assert.deepEqual(grantedPermissionLabels({ grantedScopes: null, grantedPermissions: null }), [])
    assert.deepEqual(grantedPermissionLabels({ grantedScopes: [], grantedPermissions: [] }), [])
  })
})
