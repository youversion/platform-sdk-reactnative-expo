/**
 * Toolbar Play while a chapter's audio lookup is in flight or has finished.
 * `confirmed` is the last finished lookup. Null until the first one finishes.
 */
export type ReaderPlayLookup = {
  confirmed: boolean | null
  checking: boolean
}

/** What the toolbar should do with Play for this lookup. */
export type ReaderPlayPresentation = 'hidden' | 'disabled' | 'enabled'

/**
 * Play stays hidden until a lookup confirms audio, unless the previous chapter
 * had audio. Then it stays in place, disabled, until this lookup finishes.
 * A finished miss hides Play. There is no crossed-out state.
 */
export function readerPlayPresentation(lookup: ReaderPlayLookup): ReaderPlayPresentation {
  if (lookup.checking) {
    if (lookup.confirmed === true) {
      return 'disabled'
    }
    return 'hidden'
  }
  if (lookup.confirmed === true) {
    return 'enabled'
  }
  return 'hidden'
}

/** A visible Play should fade out when the new lookup finds no audio. */
export function readerPlayShouldFadeOut(
  previous: ReaderPlayPresentation,
  next: ReaderPlayPresentation,
): boolean {
  return previous !== 'hidden' && next === 'hidden'
}

/** Disabled and hidden Play cannot start or reopen playback. */
export function readerPlayCanPress(presentation: ReaderPlayPresentation): boolean {
  return presentation === 'enabled'
}
