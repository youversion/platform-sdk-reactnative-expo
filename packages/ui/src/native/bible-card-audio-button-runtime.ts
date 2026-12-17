import type { ComponentType } from 'react'

import type { AudioCatalogSource } from './bible-audio-catalog-cache'
import type { AudioBiblesClipApi } from './bible-audio-source'
import type {
  AudioBiblePassage,
  AudioBibleSelection,
  BibleCardAudioPlaybackOptions,
} from './bible-audio-types'

export type BibleCardAudioButtonRuntimeProps = {
  api: AudioBiblesClipApi
  source: AudioCatalogSource
  passage: AudioBiblePassage
  selection: AudioBibleSelection | undefined
  options: BibleCardAudioPlaybackOptions
  ownerId: string
  scopeId: string
  diameter: number
}

let cachedButton: ComponentType<BibleCardAudioButtonRuntimeProps> | null = null

export function loadBibleCardAudioButton(): ComponentType<BibleCardAudioButtonRuntimeProps> {
  if (cachedButton === null) {
    // SAFETY: local SDK module; props match BibleCardAudioButtonRuntimeProps by construction.
    cachedButton = require('./bible-card-audio-button')
      .BibleCardAudioButton as ComponentType<BibleCardAudioButtonRuntimeProps>
  }
  return cachedButton
}