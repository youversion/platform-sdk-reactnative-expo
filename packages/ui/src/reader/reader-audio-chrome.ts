import { createContext, useContext } from 'react'

/**
 * Internal reader audio chrome. Read Along uses this so auto-scroll can clear
 * the open drawer. Not part of the public package API.
 */
export type ReaderAudioChrome = {
  /**
   * Bottom inset, in points, that the open reader audio drawer covers over the
   * chapter. `0` when the drawer is closed or the reader is in Lyrics.
   */
  readerAudioDrawerInset: number
  /** True while the reader audio drawer is open over the chapter. */
  readerAudioDrawerOpen: boolean
}

const CLOSED: ReaderAudioChrome = {
  readerAudioDrawerInset: 0,
  readerAudioDrawerOpen: false,
}

export const ReaderAudioChromeContext = createContext<ReaderAudioChrome>(CLOSED)

/** Reads the open drawer's covered height. Defaults to closed outside a Reader. */
export function useReaderAudioChrome(): ReaderAudioChrome {
  return useContext(ReaderAudioChromeContext)
}
