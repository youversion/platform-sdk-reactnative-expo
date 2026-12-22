import { act, fireEvent, render } from '@testing-library/react-native'
import * as Network from 'expo-network'
import { Suspense, startTransition, useState, type ReactNode } from 'react'
import { AppState, Pressable, Text } from 'react-native'

import type { AuthContextValue } from '../../auth/auth-context'
import YouVersionProvider from '../../youversion-provider'
import * as api from '../api'
import * as drainModule from '../drain'
import { HighlightQueueDrainHost } from '../highlight-queue-drain-host'

const never = new Promise<never>(() => undefined)

const drain = {
  drainNow: jest.fn(),
  noteParkedWrite: jest.fn(),
  stop: jest.fn(),
}

function signedInAuth(userId: string, token: string): AuthContextValue {
  return {
    isAuthenticated: true,
    accessToken: token,
    userInfo: { id: userId },
    error: null,
    signIn: jest.fn(async () => undefined),
    signOut: jest.fn(async () => undefined),
    refreshNow: jest.fn(async () => undefined),
    getAccessToken: jest.fn(),
    isLoading: false,
    requestedPermissions: ['highlights'],
    grantedPermissions: null,
    grantedScopes: null,
    hasPermission: jest.fn(() => false),
    invalidatePermissions: jest.fn(),
    invalidateGrantedScopes: jest.fn(),
    requestPermissions: jest.fn(),
  }
}

const authA = signedInAuth('user-a', 'token-a')
const authB = signedInAuth('user-b', 'token-b')

function Suspender({ suspend }: { suspend: boolean }): ReactNode {
  if (suspend) {
    throw never
  }
  return <Text testID="ready">ready</Text>
}

function Harness({ suspendOnSwitch }: { suspendOnSwitch: boolean }): ReactNode {
  const [host, setHost] = useState('host-a.example')
  const [suspend, setSuspend] = useState(false)
  const auth = host === 'host-a.example' ? authA : authB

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
        <YouVersionProvider appKey={host} apiHost={host} hookOverrides={{ useYVAuth: auth }}>
          <HighlightQueueDrainHost />
          <Suspender suspend={suspend} />
        </YouVersionProvider>
      </Suspense>
    </>
  )
}

describe('HighlightQueueDrainHost committed auth', () => {
  beforeEach(() => {
    drain.drainNow.mockReset()
    drain.noteParkedWrite.mockReset()
    drain.stop.mockReset()
    jest.spyOn(api, 'createHighlightsApi').mockReturnValue({
      getHighlights: jest.fn(),
      createHighlight: jest.fn(),
      deleteHighlight: jest.fn(),
    })
    jest.spyOn(drainModule, 'startHighlightQueueDrain').mockReturnValue(drain)
    jest.spyOn(Network, 'addNetworkStateListener').mockReturnValue({ remove: jest.fn() })
    jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() })
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('keeps the committed auth on the running drain while a host change suspends', async () => {
    const screen = render(<Harness suspendOnSwitch />)

    const firstCall = jest.mocked(drainModule.startHighlightQueueDrain).mock.calls[0]
    if (firstCall === undefined) {
      throw new Error('expected startHighlightQueueDrain to have been called')
    }

    await act(async () => {
      fireEvent.press(screen.getByTestId('switch-host'))
    })

    expect(screen.getByTestId('ready')).toBeTruthy()
    expect(screen.queryByTestId('fallback')).toBeNull()
    expect(drainModule.startHighlightQueueDrain).toHaveBeenCalledTimes(1)
    expect(firstCall[0].getAuth()).toEqual(
      expect.objectContaining({
        userId: 'user-a',
        accessToken: 'token-a',
      }),
    )
  })

  it('reads the new auth after the new host commits', async () => {
    const screen = render(<Harness suspendOnSwitch={false} />)

    await act(async () => {
      fireEvent.press(screen.getByTestId('switch-host'))
    })

    const calls = jest.mocked(drainModule.startHighlightQueueDrain).mock.calls
    const latest = calls[calls.length - 1]
    if (latest === undefined) {
      throw new Error('expected startHighlightQueueDrain to have been called')
    }

    expect(screen.getByTestId('ready')).toBeTruthy()
    expect(latest[0].getAuth()).toEqual(
      expect.objectContaining({
        userId: 'user-b',
        accessToken: 'token-b',
      }),
    )
  })
})
