import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import { Suspense, startTransition, useState, type ReactNode } from 'react'
import { Pressable, Text } from 'react-native'

import { AuthProvider } from '../auth-provider'
import * as http from '../http'
import * as tokenStorage from '../token-storage'

const never = new Promise<never>(() => undefined)

function Suspender({ suspend }: { suspend: boolean }): ReactNode {
  if (suspend) {
    throw never
  }
  return <Text testID="ready">ready</Text>
}

function Harness({ suspendOnSwitch }: { suspendOnSwitch: boolean }): ReactNode {
  const [host, setHost] = useState('host-a.example')
  const [suspend, setSuspend] = useState(false)

  return (
    <>
      <Pressable
        testID="switch-host"
        onPress={() => {
          startTransition(() => {
            setHost('host-b.example')
            if (suspendOnSwitch) {
              setSuspend(true)
            }
          })
        }}
      >
        <Text>switch</Text>
      </Pressable>
      <Suspense fallback={<Text testID="fallback">fallback</Text>}>
        <AuthProvider config={{ redirectUri: 'https://app/cb' }} appKey={host} apiHost={host}>
          <Suspender suspend={suspend} />
        </AuthProvider>
      </Suspense>
    </>
  )
}

describe('AuthProvider bootstrap host', () => {
  let resolveTokens: ((value: tokenStorage.StoredTokens) => void) | undefined
  let refresh: jest.SpiedFunction<typeof http.refreshTokens>

  beforeEach(() => {
    resolveTokens = undefined
    jest.spyOn(tokenStorage, 'loadTokens').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveTokens = resolve
        }),
    )
    jest.spyOn(tokenStorage, 'saveTokens').mockResolvedValue(undefined)
    refresh = jest.spyOn(http, 'refreshTokens').mockResolvedValue({
      access_token: 'new-access',
      refresh_token: 'new-refresh',
      expires_in: '3600',
      token_type: 'Bearer',
    })
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  async function resolveExpiredTokens(): Promise<void> {
    await act(async () => {
      resolveTokens?.({
        accessToken: 'stale-access',
        refreshToken: 'stale-refresh',
        expiryDate: new Date(Date.now() - 1000),
      })
    })
  }

  it('refreshes against the committed host when a later host change suspends', async () => {
    const screen = render(<Harness suspendOnSwitch />)

    await act(async () => {
      fireEvent.press(screen.getByTestId('switch-host'))
    })

    expect(screen.getByTestId('ready')).toBeTruthy()
    expect(screen.queryByTestId('fallback')).toBeNull()

    await resolveExpiredTokens()

    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(refresh).toHaveBeenCalledWith({
      apiHost: 'host-a.example',
      appKey: 'host-a.example',
      refreshToken: 'stale-refresh',
    })
  })

  it('refreshes against the new host after that host commits', async () => {
    const screen = render(<Harness suspendOnSwitch={false} />)

    await act(async () => {
      fireEvent.press(screen.getByTestId('switch-host'))
    })

    expect(screen.getByTestId('ready')).toBeTruthy()

    await resolveExpiredTokens()

    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(refresh).toHaveBeenCalledWith({
      apiHost: 'host-b.example',
      appKey: 'host-b.example',
      refreshToken: 'stale-refresh',
    })
  })
})
