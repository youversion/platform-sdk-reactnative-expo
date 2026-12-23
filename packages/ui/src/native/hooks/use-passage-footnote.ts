import { useState } from 'react'

import type { FootnoteData } from '../../types/bible-ui-types'

type OpenFootnote = {
  data: FootnoteData
  passageKey: string
}

export type PassageFootnoteInput = {
  passageId: string | null | undefined
  versionId: number | undefined
  versionRefused: boolean
  permittedLanguageTags: readonly string[] | undefined
}

function passageFootnoteKey({
  passageId,
  versionId,
  versionRefused,
  permittedLanguageTags,
}: PassageFootnoteInput): string {
  // Omitted and [] must differ: [] refuses every language, omitted does not.
  let languagePart = '0'
  if (permittedLanguageTags !== undefined) {
    languagePart = `1:${permittedLanguageTags.join(',')}`
  }
  let refusedPart = '0'
  if (versionRefused) {
    refusedPart = '1'
  }
  return `${passageId ?? ''}|${versionId ?? ''}|${refusedPart}|${languagePart}`
}

export type PassageFootnote = {
  footnoteData: FootnoteData | null
  isFootnoteOpen: boolean
  footnoteOpenKey: number
  openFootnote: (data: FootnoteData) => void
  closeFootnote: () => void
}

/** Open footnote for the current passage. A new passage closes it on this render. */
export function usePassageFootnote(input: PassageFootnoteInput): PassageFootnote {
  const passageKey = passageFootnoteKey(input)
  const [footnote, setFootnote] = useState<OpenFootnote | null>(null)
  // footnote data can stay set across repeated taps, so track each tap as an open event.
  const [footnoteOpenKey, setFootnoteOpenKey] = useState(0)
  if (footnote !== null && footnote.passageKey !== passageKey) {
    setFootnote(null)
  }
  const footnoteData =
    footnote !== null && footnote.passageKey === passageKey ? footnote.data : null

  return {
    footnoteData,
    isFootnoteOpen: footnoteData !== null,
    footnoteOpenKey,
    openFootnote: (data) => {
      setFootnote({ data, passageKey })
      setFootnoteOpenKey((key) => key + 1)
    },
    closeFootnote: () => {
      setFootnote(null)
    },
  }
}
