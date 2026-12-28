import { ensureDomImpls } from './lib/register-dom-impls'

ensureDomImpls()

export {
  BibleCard,
  type AudioBiblePassage,
  type AudioBibleSelection,
  type BibleCardAudioPlaybackOptions,
  type BibleCardProps,
} from './card/bible-card'
export { BibleCardAudioPlaybackScope } from './card/audio-scope'
export { BibleChapterPicker, type BibleChapterPickerProps } from './pickers/bible-chapter-picker'
export {
  BibleChapterPickerSheet,
  type BibleChapterPickerSheetProps,
} from './pickers/bible-chapter-picker-sheet'
export {
  BibleReader,
  type BibleReaderHandle,
  type BibleReaderProps,
  type BibleReaderShareData,
  type BibleReaderVerseSelection,
  type HighlightWriteError,
} from './reader/bible-reader'
export {
  BibleReaderNavigation,
  createBibleReaderNavigation,
  type BibleReaderNavigationRequest,
} from './reader/bible-reader-navigation'
export {
  BibleReaderSettingsSheet,
  type BibleReaderSettingsSheetProps,
} from './reader/bible-reader-settings-sheet'
export type {
  BibleReaderBuiltInVerseAction,
  BibleReaderCustomVerseAction,
  BibleReaderVerseAction,
  BibleReaderVerseRange,
  VerseIndicatorStyle,
  VerseIndicatorStyleResolver,
  VerseIndicatorTarget,
} from './types/verse-hook-types'
export { BibleTextView, type BibleTextViewProps } from './text-view/bible-text-view'
export {
  BibleVersionPickerSheet,
  type BibleVersionPickerSheetProps,
} from './pickers/bible-version-picker-sheet'
export { VerseOfTheDay, type VerseOfTheDayProps } from './votd/verse-of-the-day'
export {
  YouVersionAuthButton,
  type YouVersionAuthButtonProps,
} from './auth/youversion-auth-button'
export {
  YouVersionProvider,
  type YouVersionProviderProps,
  type YouVersionTheme,
} from './youversion-provider'
export {
  useChapterNotes,
  type UseChapterNotesOptions,
  type UseChapterNotesResult,
} from './notes/use-chapter-notes'
export { useSignOutGuard } from './reader/use-sign-out-guard'
export { useTokens } from './hooks'
export { getTokens } from './theme'
export type { Tokens } from './theme'
