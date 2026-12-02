import type {
  AuthContextValue,
  HookOverrides,
  UseHighlightPermissionFlowResult,
  UseHighlightsOptions,
  UseHighlightsResult,
  UseSearchResult,
} from '@youversion/platform-react-native-expo-core'

export function emptyHighlights(options: UseHighlightsOptions): UseHighlightsResult {
  return {
    highlights: [],
    scope: {
      versionId: options.versionId,
      book: options.book,
      chapter: options.chapter,
    },
    isRefreshing: false,
    error: null,
    refresh: async () => undefined,
    apply: async () => ({ status: 'noop' }),
    remove: async () => ({ status: 'noop' }),
  }
}

export function signedOutAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    isAuthenticated: false,
    accessToken: null,
    userInfo: null,
    error: null,
    signIn: async () => undefined,
    signOut: async () => undefined,
    refreshNow: async () => undefined,
    getAccessToken: async () => ({ status: 'unavailable', reason: 'signed-out' }),
    isLoading: false,
    requestedPermissions: [],
    grantedPermissions: null,
    grantedScopes: null,
    hasPermission: () => false,
    invalidatePermissions: () => undefined,
    invalidateGrantedScopes: () => undefined,
    requestPermissions: async () => ({ status: 'cancel' }),
    ...overrides,
  }
}

export function defaultPermissionFlow(
  options: UseHighlightsOptions,
): UseHighlightPermissionFlowResult {
  return {
    highlights: emptyHighlights(options),
    isConfirming: false,
    apply: async () => ({ status: 'noop' }),
    confirm: () => undefined,
    decline: () => undefined,
    flowError: null,
  }
}

export function emptySearch(): UseSearchResult {
  return {
    suggestedQueries: async () => ({ ok: true, value: { queries: [] } }),
    trendingQueries: async () => ({ ok: true, value: { queries: [] } }),
    verses: async () => ({ ok: true, value: { verses: [], didYouMean: [] } }),
    topics: async () => ({ ok: true, value: { topics: [], didYouMean: [], totalSize: 0 } }),
    images: async () => ({ ok: true, value: { images: [], nextPageToken: null } }),
    videos: async () => ({
      ok: true,
      value: { videos: [], didYouMean: [], searchInsteadFor: null, nextPageToken: null },
    }),
  }
}

export const defaultHookOverrides: HookOverrides = {
  useYVAuth: signedOutAuth(),
  useHighlights: emptyHighlights,
  useHighlightPermissionFlow: defaultPermissionFlow,
  useSearch: emptySearch,
}
