import type { HookOverrides } from '@youversion/platform-react-native-expo-core'
import type { ComponentType, ReactNode } from 'react'

import { YouVersionProvider, type YouVersionTheme } from '../native/youversion-provider'
import { defaultHookOverrides } from './default-hook-overrides'

type YouVersionTestWrapper = ComponentType<{ children: ReactNode }> & {
  setTheme: (theme: YouVersionTheme) => void
  setLocale: (locale: string | undefined) => void
}

/** RTL `wrapper` factory shared by native component tests that need `YouVersionProvider`. */
export function youVersionProviderWrapper(
  providerTheme: YouVersionTheme = 'light',
  locale?: string,
  hookOverrides?: HookOverrides,
  apiHost?: string,
): YouVersionTestWrapper {
  const themeHolder = { current: providerTheme }
  const localeHolder = { current: locale }

  function YouVersionTestWrapper({ children }: { children: ReactNode }) {
    return (
      <YouVersionProvider
        appKey="test-key"
        theme={themeHolder.current}
        locale={localeHolder.current}
        apiHost={apiHost}
        hookOverrides={{ ...defaultHookOverrides, ...hookOverrides }}
      >
        {children}
      </YouVersionProvider>
    )
  }

  /** Mutates the holder only. Tests must still call `rerender(undefined)` so RTL reads the wrapper again. */
  function setTheme(theme: YouVersionTheme) {
    themeHolder.current = theme
  }

  function setLocale(next: string | undefined) {
    localeHolder.current = next
  }

  return Object.assign(YouVersionTestWrapper, { setTheme, setLocale })
}
