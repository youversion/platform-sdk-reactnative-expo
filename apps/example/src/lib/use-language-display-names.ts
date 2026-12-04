import { LanguagesClient } from '@youversion/platform-core'
import { useYouVersion } from '@youversion/platform-react-native-expo-core'
import { createApiClient } from '@youversion/platform-react-native-expo-core/api-client'
import { useEffect, useState } from 'react'

import { preferredLanguageDisplayName } from './playlist-videos'

const EMPTY_NAMES: ReadonlyMap<string, string> = new Map()

/**
 * Language id → display label from `GET /v1/languages` `display_names`.
 * English when present (matches the version picker's primary label).
 */
export function useLanguageDisplayNames(): ReadonlyMap<string, string> {
  const { appKey, apiHost, installationId } = useYouVersion()
  const [names, setNames] = useState<ReadonlyMap<string, string>>(EMPTY_NAMES)

  useEffect(() => {
    let current = true
    const client = new LanguagesClient(createApiClient({ appKey, apiHost, installationId }))
    void client
      .getLanguages({ fields: ['id', 'display_names'], page_size: '*' })
      .then((response) => {
        if (!current) return
        const next = new Map<string, string>()
        for (const language of response.data ?? []) {
          const id = language.id.trim()
          if (id === '') continue
          next.set(id, preferredLanguageDisplayName(language.display_names ?? {}, id))
        }
        setNames(next)
      })
      .catch(() => {
        if (!current) return
        setNames(EMPTY_NAMES)
      })
    return () => {
      current = false
    }
  }, [appKey, apiHost, installationId])

  return names
}
