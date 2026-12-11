import { createContext, use, useEffect, useId, type ReactNode } from 'react'

import { loadBibleAudioSession } from './bible-audio-session-runtime'

const BibleCardAudioScopeContext = createContext<string | null>(null)

export function BibleCardAudioPlaybackScope({ children }: { children: ReactNode }): ReactNode {
  const scopeId = useId()
  useEffect(() => {
    return () => {
      loadBibleAudioSession().stopScopeIfInitialized(scopeId)
    }
  }, [scopeId])
  return (
    <BibleCardAudioScopeContext.Provider value={scopeId}>
      {children}
    </BibleCardAudioScopeContext.Provider>
  )
}

export function useBibleCardAudioScopeId(): string | null {
  return use(BibleCardAudioScopeContext)
}
