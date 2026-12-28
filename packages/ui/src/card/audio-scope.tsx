import { createContext, use, useEffect, useId, type ReactNode } from 'react'

import { loadBibleAudioSession } from '../audio/bible-audio-session-runtime'

const BibleCardAudioScopeContext = createContext<string | null>(null)

export function BibleCardAudioPlaybackScope({
  children,
  active = true,
}: {
  children: ReactNode
  active?: boolean
}): ReactNode {
  const scopeId = useId()
  useEffect(() => {
    if (!active) {
      loadBibleAudioSession().stopScopeIfInitialized(scopeId)
    }
  }, [active, scopeId])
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
