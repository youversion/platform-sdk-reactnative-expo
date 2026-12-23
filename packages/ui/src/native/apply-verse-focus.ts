import { logSdkError } from '../lib/sdk-log'
import type { BibleReaderVerseFocus } from './bible-reader-navigation'

export type VerseFocusCaller = {
  focusReference: (
    reference: { versionId: number; passageId: string },
    scrollsToVerse?: boolean,
  ) => void
}

/** Seq this reader already applied, scoped to one navigation stream. */
export type HandledVerseFocus = {
  stream: number
  seq: number
}

/**
 * Seq already applied for `stream`. A different navigation object restarts at 1,
 * so an older stream's seq must not count.
 */
export function handledSeqForStream(handled: HandledVerseFocus, stream: number): number {
  if (handled.stream !== stream) {
    return 0
  }
  return handled.seq
}

/**
 * Apply one verse focus in the native reader.
 *
 * `handledSeq` is what this reader instance already applied. `appliedSeq` is
 * the highest seq the reader has reported finished. That stays 0 until the
 * report, so a focus that arrived before the chapter was ready still runs.
 * A remount of a finished focus carries the reported seq and does not run
 * again. If `focusReference` throws, the error is logged and the seq is still
 * marked handled so the same focus does not retry.
 */
export function applyMountedVerseFocus(
  caller: VerseFocusCaller,
  verseFocus: BibleReaderVerseFocus,
  handledSeq: number,
  appliedSeq: number = handledSeq,
): number {
  const acknowledged = Math.max(handledSeq, appliedSeq)
  if (!verseFocus.shouldFocus || verseFocus.seq <= acknowledged) {
    return acknowledged
  }
  try {
    caller.focusReference(
      { versionId: verseFocus.versionId, passageId: verseFocus.passageId },
      verseFocus.scrollsToVerse,
    )
  } catch (error) {
    logSdkError('BibleReader verse focus failed:', error)
  }
  return verseFocus.seq
}
