import { renderHook } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import type { AuthContextValue } from '../../auth/auth-context'
import type { HookOverrides } from '../../hook-overrides'
import YouVersionProvider from '../../youversion-provider'
import type { UseAudioBiblesResult } from '../use-audio-bibles'
import { useAudioBibles } from '../use-audio-bibles'

const mockFetch: jest.MockedFunction<typeof fetch> = jest.fn()

beforeEach(() => {
  mockFetch.mockReset()
  global.fetch = mockFetch
})

function signedInAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    isAuthenticated: true,
    accessToken: 'user-token',
    userInfo: { id: 'user-1' },
    error: null,
    signIn: jest.fn(async () => undefined),
    signOut: jest.fn(async () => undefined),
    refreshNow: jest.fn(async () => undefined),
    getAccessToken: jest.fn(async () =>
      Promise.resolve({ status: 'ok' as const, token: 'user-token', userId: 'user-1' }),
    ),
    isLoading: false,
    requestedPermissions: [],
    grantedPermissions: null,
    grantedScopes: null,
    hasPermission: jest.fn(() => false),
    invalidatePermissions: jest.fn(),
    invalidateGrantedScopes: jest.fn(),
    requestPermissions: jest.fn(),
    ...overrides,
  }
}

function Wrapper({
  children,
  hookOverrides,
}: {
  children: ReactNode
  hookOverrides?: HookOverrides
}) {
  return (
    <YouVersionProvider appKey="app-key" apiHost="api.example.com" hookOverrides={hookOverrides}>
      {children}
    </YouVersionProvider>
  )
}

describe('useAudioBibles', () => {
  it('throws when used outside YouVersionProvider', () => {
    expect(() => renderHook(() => useAudioBibles())).toThrow(
      /useYouVersion must be used inside of YouVersionProvider/,
    )
  })

  it('sends Authorization when getAccessToken returns a token', async () => {
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'rec-1',
          stable_id: 'stable-rec-1',
          title: 'NIV',
          dramatized: false,
          has_timings: true,
          copyright: null,
          organization_id: null,
          bible_ids: [111],
          language_tag: 'en',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    )

    const { result } = renderHook(() => useAudioBibles(), {
      wrapper: ({ children }) => (
        <Wrapper hookOverrides={{ useYVAuth: signedInAuth() }}>{children}</Wrapper>
      ),
    })

    await result.current.get('rec-1')

    const headers = new Headers(mockFetch.mock.calls[0]?.[1]?.headers)
    expect(headers.get('Authorization')).toBe('Bearer user-token')
  })

  it('sends Authorization on list when getAccessToken returns a token', async () => {
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({ data: [], next_page_token: null, total_size: 0 }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    )

    const { result } = renderHook(() => useAudioBibles(), {
      wrapper: ({ children }) => (
        <Wrapper hookOverrides={{ useYVAuth: signedInAuth() }}>{children}</Wrapper>
      ),
    })

    await result.current.list({ bible_id: 111 })

    expect(new Headers(mockFetch.mock.calls[0]?.[1]?.headers).get('Authorization')).toBe(
      'Bearer user-token',
    )
  })

  it('resolves Authorization from getAccessToken at send time', async () => {
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'rec-1',
          stable_id: 'stable-rec-1',
          title: 'NIV',
          dramatized: false,
          has_timings: true,
          copyright: null,
          organization_id: null,
          bible_ids: [111],
          language_tag: 'en',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    )

    const getAccessToken = jest.fn(async () =>
      Promise.resolve({ status: 'ok' as const, token: 'fresh-token', userId: 'user-1' }),
    )
    const { result } = renderHook(() => useAudioBibles(), {
      wrapper: ({ children }) => (
        <Wrapper
          hookOverrides={{
            useYVAuth: signedInAuth({ accessToken: 'stale-token', getAccessToken }),
          }}
        >
          {children}
        </Wrapper>
      ),
    })

    await result.current.get('rec-1')

    expect(getAccessToken).toHaveBeenCalled()
    expect(new Headers(mockFetch.mock.calls[0]?.[1]?.headers).get('Authorization')).toBe(
      'Bearer fresh-token',
    )
  })

  it('omits Authorization when getAccessToken is unavailable even if accessToken is set', async () => {
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'rec-1',
          stable_id: 'stable-rec-1',
          title: 'NIV',
          dramatized: false,
          has_timings: true,
          copyright: null,
          organization_id: null,
          bible_ids: [111],
          language_tag: 'en',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    )

    const getAccessToken = jest.fn(async () =>
      Promise.resolve({ status: 'unavailable' as const, reason: 'refresh-failed' as const }),
    )
    const { result } = renderHook(() => useAudioBibles(), {
      wrapper: ({ children }) => (
        <Wrapper
          hookOverrides={{
            useYVAuth: signedInAuth({ accessToken: 'stale-token', getAccessToken }),
          }}
        >
          {children}
        </Wrapper>
      ),
    })

    await result.current.get('rec-1')

    expect(new Headers(mockFetch.mock.calls[0]?.[1]?.headers).get('Authorization')).toBeNull()
  })

  it('works signed out without Authorization', async () => {
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'rec-1',
          stable_id: 'stable-rec-1',
          title: 'NIV',
          dramatized: false,
          has_timings: true,
          copyright: null,
          organization_id: null,
          bible_ids: [111],
          language_tag: 'en',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    )

    const { result } = renderHook(() => useAudioBibles(), {
      wrapper: ({ children }) => <Wrapper hookOverrides={{ useYVAuth: null }}>{children}</Wrapper>,
    })

    await result.current.get('rec-1')

    expect(new Headers(mockFetch.mock.calls[0]?.[1]?.headers).get('Authorization')).toBeNull()
  })

  it('returns the hookOverrides stub instead of calling fetch', async () => {
    const stub: UseAudioBiblesResult = {
      list: jest.fn(async () => ({ ok: true as const, value: { data: [], next_page_token: null } })),
      get: jest.fn(async () => ({
        ok: true as const,
        value: {
          id: 'stub',
          stable_id: 'stable-stub',
          title: 'stub',
          dramatized: false,
          has_timings: false,
          copyright: null,
          organization_id: null,
          bible_ids: [],
          language_tag: 'en',
        },
      })),
      getIndex: jest.fn(async () => ({ ok: true as const, value: { books: [] } })),
      getBooks: jest.fn(async () => ({ ok: true as const, value: [] })),
      getBook: jest.fn(async () => ({
        ok: true as const,
        value: {
          id: 'JHN' as const,
          title: 'John',
          full_title: 'John',
          canon: 'new_testament' as const,
        },
      })),
      getChapters: jest.fn(async () => ({ ok: true as const, value: [] })),
      getChapter: jest.fn(async () => ({ ok: true as const, value: null })),
    }

    const { result } = renderHook(() => useAudioBibles(), {
      wrapper: ({ children }) => (
        <Wrapper hookOverrides={{ useAudioBibles: () => stub }}>{children}</Wrapper>
      ),
    })

    expect(result.current).toBe(stub)
    await result.current.list({ bible_id: 111 })
    expect(mockFetch).not.toHaveBeenCalled()
  })
})