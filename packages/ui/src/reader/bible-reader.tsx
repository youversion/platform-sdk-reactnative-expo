import { useControllableState } from '@radix-ui/react-use-controllable-state'
import { getHttpStatus } from '@youversion/platform-core'
import {
  deriveServerColors,
  useHighlightPermissionFlow,
  useYouVersion,
  useYVAuthOptional,
  type HighlightColor,
  type HighlightScope,
} from '@youversion/platform-react-native-expo-core'
import * as Clipboard from 'expo-clipboard'
import type { DOMProps } from 'expo/dom'
import * as WebBrowser from 'expo-web-browser'
import type { Ref } from 'react'
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Platform, Share, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useShallow } from 'zustand/react/shallow'
import { getImpl } from '../lib/component-impls'
import { useBibleBookTitle } from '../hooks/use-bible-book-title'
import { useBibleVersionAbbreviation } from '../hooks/use-bible-version-abbreviation'
import { ThemeContext, useTheme } from '../hooks/use-theme'
import { useLocale } from '../i18n/locale-context'
import { adjacentBookChapter, chapterLabelForBook } from '../lib/bible-book-title'
import { logSdkError } from '../lib/sdk-log'
import type {
  BibleChapterPickerPressData,
  BibleReaderShareData,
  BibleReaderVerseSelection,
  BibleVersionPickerPressData,
  FootnoteData,
} from '../types/bible-ui-types'
import type { AudioBibleSelection } from '../audio/bible-audio-types'
import type { ChapterTextFailure, ChapterVerseText } from './bible-reader-body-props'
import { ReaderAudioChromeContext } from './reader-audio-chrome'
import { readerPlayCanPress, readerPlayPresentation } from './reader-audio-availability'
import { ReaderAudioDrawer } from './reader-audio-drawer'
import { ReaderLyricsLiveView } from './lyrics/reader-lyrics-view'
import { useReaderLyrics } from './use-reader-lyrics'
import { readAlongDrawerCoveredHeight } from './read-along'
import { useReaderReadAlong } from './use-reader-read-along'
import { DEFAULT_BIBLE_VERSION_ID } from '../lib/constants'
import {
  readerChapterEndPadding,
  readerLyricsBottomChromeInset,
} from '../lib/reader-bottom-scroll-padding'
import {
  reportHighlightWriteError,
  type HighlightWriteError,
} from '../lib/report-highlight-write-error'
import { buildVerseActionSwatches, type VerseActionSwatch } from '../lib/verse-action-swatches'
import { DEFAULT_VERSE_ACTIONS, mergeVerseRanges, resolveVerseActions } from '../lib/verse-actions'
import type { NoteDraft } from '../lib/note-draft'
import { BibleNoteComposer, type NoteSheetMode, type SavedNoteItem } from '../notes/bible-note-composer'
import { useNoteDraft } from '../notes/use-note-draft'
import { useNoteEditor } from '../notes/use-note-editor'
import { useChapterNotes } from '../notes/use-chapter-notes'
import { useDeletedNoteIds } from '../notes/use-deleted-note-ids'
import { buildVerseReference } from '../scripture/selection'
import {
  countNotesOnVerses,
  formatNotePassage,
  noteCoversVerse,
  notesForVerse,
} from '../lib/note-passages'
import type {
  BibleReaderCustomVerseAction,
  BibleReaderVerseAction,
  BibleReaderVerseRange,
} from '../types/verse-hook-types'
import { useReaderLocationStore } from '../stores/reader-location-store'
import { useReaderSettingsStore } from '../stores/reader-settings-store'
import {
  acknowledgeBibleReaderVerseFocus,
  bibleReaderFocusStream,
  createBibleReaderNavigation,
  useBibleReaderAppliedFocusSeq,
  useBibleReaderVerseFocus,
  useConsumedNavigationRequest,
  type BibleReaderNavigation,
  type BibleReaderVerseFocusAcknowledgment,
} from './bible-reader-navigation'
import { BibleChapterPickerSheet } from '../pickers/bible-chapter-picker-sheet'
import type { BibleReaderBodyProps } from './bible-reader-body-props'
import { BibleReaderSearchSheet } from './bible-reader-search-sheet'
import { BibleReaderSettingsSheet } from './bible-reader-settings-sheet'
import { BibleReaderToolbar } from './bible-reader-toolbar'
import { BibleVerseActionSheet, type VerseActionTile } from '../sheets/bible-verse-action-sheet'
import { BibleVersionPickerSheet } from '../pickers/bible-version-picker-sheet'
import { HighlightConsentSheet } from '../sheets/highlight-consent-sheet'
import { NativeSheet } from '../sheets/sheet'
import { resolveRtl, useVersionDirections } from '../scripture/use-version-directions'
import { SignInWithYouVersionSheet } from '../sheets/sign-in-with-youversion-sheet'
import { useSignOutGuard } from '../auth/use-sign-out-guard'

const EMPTY_FOOTNOTE: FootnoteData = {
  verseNum: '',
  notes: [],
  verseHtml: '',
}

const DEFAULT_BOOK = 'JHN'
const DEFAULT_CHAPTER = '1'

/**
 * A swatch press the reader holds while it asks the user something. The press
 * outlives the selection. The action sheet closes before the prompt opens, so
 * `verseSelection` is already `null` when the answer comes back.
 *
 * `scope` is load-bearing, because verse numbers alone are not a passage.
 * Replayed through a location the reader has since left, they would paint text
 * the user never selected. Core's Pending Highlight carries the same contract
 * (ADR 0016).
 */
type PendingSwatchIntent = { color: HighlightColor; verses: number[]; scope: HighlightScope }

/**
 * Which prompt the reader is showing on its own account. For `'sign-in'` it also
 * carries the passage the prompt was raised for. The scope is held here instead
 * of read off {@link PendingSwatchIntent}, because the discard below runs during
 * render, and `react-hooks/refs` forbids touching a ref there.
 */
type PromptState = { kind: 'none' } | { kind: 'sign-in'; scope: HighlightScope }

type AuthGate = 'unconfigured' | 'settling' | 'signed-out' | 'ready'

const IDLE_NOTE_DRAFT: NoteDraft = {
  ranges: [],
  title: '',
  versionId: 0,
  passageId: '',
  verses: [],
  text: '',
  visibility: 'private',
  color: null,
  requestId: '',
  account: null,
  writeOnSave: false,
  authRetried: false,
}

function resolveAuthGate(auth: ReturnType<typeof useYVAuthOptional>): AuthGate {
  if (auth === null) return 'unconfigured'
  // A token in hand is ready even if `isLoading` is still true. `isAuthenticated`
  // is `accessToken !== null`, not the seeded `userInfo`. A stored session is
  // therefore *not* authenticated during the loading window.
  if (auth.isAuthenticated) return 'ready'
  if (auth.isLoading) return 'settling'
  return 'signed-out'
}

/** Stable identity, so the render-time discard cannot re-trigger itself. */
const NO_PROMPT: PromptState = { kind: 'none' }

function sameScope(a: HighlightScope, b: HighlightScope): boolean {
  return a.versionId === b.versionId && a.book === b.book && a.chapter === b.chapter
}

export type { BibleReaderShareData, BibleReaderVerseSelection } from '../types/bible-ui-types'
export type { HighlightWriteError } from '../lib/report-highlight-write-error'

/**
 * The imperative surface of `BibleReader`, reached through a `ref`.
 *
 * ```tsx
 * const reader = useRef<BibleReaderHandle>(null)
 * useFocusEffect(useCallback(() => { void reader.current?.refreshHighlights() }, []))
 * <BibleReader ref={reader} />
 * ```
 */
export type BibleReaderHandle = {
  /**
   * Re-fetch the highlights for the chapter on screen, picking up anything
   * created on another device or in the YouVersion app.
   *
   * Safe to call at any time: it de-dupes against a fetch already in flight,
   * no-ops when signed out, and never clears what is already painted.
   */
  refreshHighlights: () => Promise<void>
}

export type BibleReaderProps = Omit<
  BibleReaderBodyProps,
  | 'highlights'
  | 'fontSize'
  | 'fontFamily'
  | 'lineSpacing'
  | 'onFootnotePress'
  | 'fetchBibleContent'
  | 'onExternalLinkPress'
  // The reader owns its bottom scroll padding (tab bar + home indicator on iOS).
  | 'bottomScrollPadding'
  | 'verseFocus'
  | 'focusStream'
  // The reader loads its own notes and opens the composer from a marker tap.
  | 'hasNote'
  | 'onNoteIndicatorPress'
  // The reader feeds Lyrics its own chapter text.
  | 'onChapterVerses'
  // Read Along is driven by drawer-mode playback, not by the host.
  | 'readAlong'
  // `onVerseSelect` and `clearSelectionSignal` are deliberately kept. They are
  // the consumer's only handle on a selection. The reader taps both on the way
  // past: it mirrors the payload to raise the native verse action sheet, and it
  // adds its own clears to the consumer's counter.
> & {
  theme?: 'light' | 'dark' | 'system'
  defaultBook?: string
  defaultChapter?: string
  defaultVersionId?: number
  showToolbar?: boolean
  onBookChange?: (book: string) => Promise<void>
  onChapterChange?: (chapter: string) => Promise<void>
  onVersionChange?: (versionId: number) => Promise<void>
  onChapterPickerPress?: (data: BibleChapterPickerPressData) => Promise<void>
  onFootnotePress?: (data: FootnoteData) => Promise<void>
  onVersionPickerPress?: (data: BibleVersionPickerPressData) => Promise<void>
  /**
   * Handle Copy yourself instead of the SDK's `expo-clipboard` fallback. The
   * native verse action sheet's Copy button fires it, with the same payload
   * `onVerseSelect` already carried.
   */

  onCopy?: (data: BibleReaderShareData) => void | Promise<void>
  /** Share's counterpart to {@link BibleReaderProps.onCopy}. Falls back to RN's `Share.share`. */
  onShare?: (data: BibleReaderShareData) => void | Promise<void>
  /**
   * The verse action sheet's row, in order. Built-ins are `'highlight'` (the
   * swatch tray), `'save'`, `'copy'`, and `'share'`; omit one to drop it.
   * `'highlight'` and `'save'` also drop when `auth` is not configured. A custom
   * action gets the selection as sorted, contiguous-merged ranges after the
   * sheet closes. Ids must be unique; a duplicate is ignored. `[]` shows no sheet.
   *
   * @default ['highlight', 'save', 'copy', 'share']
   */
  verseActions?: readonly BibleReaderVerseAction[]
  /**
   * A highlight has not reached the server yet — queued and retrying, or a
   * transient failure the write queue will keep retrying. The paint stays on
   * screen; render an offline or pending hint rather than an error toast.
   */
  onHighlightError?: (error: HighlightWriteError) => void
  /**
   * Imperative handle — see {@link BibleReaderHandle}. React 19 passes `ref`
   * as an ordinary prop, so there is no `forwardRef` here.
   */
  ref?: Ref<BibleReaderHandle>
  /**
   * Pending-request object from {@link BibleReaderNavigation}. Pass one object
   * to one Reader. Call `request` or `focusReference` before or after mount.
   * One pending request; a newer call replaces an older one; this reader
   * consumes it once.
   *
   * `request` loads the chapter. `focusReference` also focuses the verse.
   */
  navigation?: BibleReaderNavigation
  /**
   * Chooses which audio recordings Lyrics can play, in preference order.
   * Omit it to keep the server's order. An empty list hides Play.
   */
  audioBibleSelection?: AudioBibleSelection
  /**
   * How Play presents chapter audio. Omit this, or pass `"lyrics"`, to keep
   * today's Lyrics view. `"drawer"` opens a bottom drawer over the chapter.
   */
  audioMode?: 'lyrics' | 'drawer'
  /**
   * Where the reader toolbar sits. Omit this, or pass `"top"`, to keep today's
   * top bar. `"bottom"` puts the chapter and version pickers on a bottom bar.
   */
  toolbarPlacement?: 'top' | 'bottom'
  /**
   * @deprecated Ignored. Text renders natively. Will be removed in the next major.
   */
  dom?: DOMProps
  /**
   * Ignored on native. The reader takes auth from `YouVersionProvider`.
   * Kept so an app that still passes it compiles.
   */
  includeAuth?: boolean
  /**
   * Ignored on native. The reader takes the redirect from `YouVersionProvider`.
   * Kept so an app that still passes it compiles.
   */
  authRedirectUrl?: string
}

export function BibleReader({
  theme,
  book: controlledBook,
  defaultBook = DEFAULT_BOOK,
  onBookChange,
  chapter: controlledChapter,
  defaultChapter = DEFAULT_CHAPTER,
  onChapterChange,
  versionId: controlledVersionId,
  defaultVersionId = DEFAULT_BIBLE_VERSION_ID,
  onVersionChange,
  showToolbar = true,
  onChapterPickerPress: consumerOnChapterPickerPress,
  onVersionPickerPress: consumerOnVersionPickerPress,
  onFootnotePress: consumerOnFootnotePress,
  onVerseSelect,
  // Defaulted to `0` so a number always crosses the bridge from first mount.
  // The Web SDK treats the value it sees at mount as a baseline and clears the
  // selection on every change after that. Leaving this `undefined` means a
  // consumer who starts passing the signal later trips `undefined !== 0` and
  // fires a spurious clear on their first render with the prop. The prop stays
  // optional in the public type — this is a default, not a requirement.
  clearSelectionSignal = 0,
  onCopy: consumerOnCopy,
  onShare: consumerOnShare,
  verseActions = DEFAULT_VERSE_ACTIONS,
  onHighlightError,
  backgroundColor,
  foregroundColor,
  dom: _dom,
  ref,
  navigation,
  audioBibleSelection,
  audioMode = 'lyrics',
  toolbarPlacement = 'top',
}: BibleReaderProps): ReactNode {
  const context = useYouVersion()
  const { lng } = useLocale()
  // Read for sign-in and the sign-out guard. The access token stays out of the chapter.
  const auth = useYVAuthOptional()
  const signIn = auth?.signIn
  const guardedSignOut = useSignOutGuard(auth)
  const resolvedTheme = useTheme(theme)

  const { fontSize, fontFamily, lineSpacing } = useReaderSettingsStore()

  const {
    book: storedBook,
    chapter: storedChapter,
    versionId: storedVersionId,
    setLocation,
  } = useReaderLocationStore(
    useShallow((s) => ({
      book: s.book,
      chapter: s.chapter,
      versionId: s.versionId,
      setLocation: s.setLocation,
    })),
  )

  type LocationPatch = Parameters<typeof setLocation>[0]
  // Combined navigations persist one patch, then call setBook/setChapter. Those
  // onChanges run in an effect and would persist each field alone; skip a field
  // that this patch already wrote. Compare fields, not a boolean — a stuck patch
  // after a no-op controlled setter must not swallow the next version persist.
  const lastAppliedRef = useRef<LocationPatch | null>(null)

  const [book, setBook] = useControllableState({
    prop: controlledBook,
    defaultProp: controlledBook !== undefined ? defaultBook : (storedBook ?? defaultBook),
    onChange: (newBook) => {
      if (
        controlledBook === undefined &&
        lastAppliedRef.current?.book !== newBook &&
        useReaderLocationStore.getState().book !== newBook
      ) {
        setLocation({ book: newBook })
      }
      void onBookChange?.(newBook)
    },
  })

  const [chapter, setChapter] = useControllableState({
    prop: controlledChapter,
    defaultProp:
      controlledChapter !== undefined ? defaultChapter : (storedChapter ?? defaultChapter),
    onChange: (newChapter) => {
      if (
        controlledChapter === undefined &&
        lastAppliedRef.current?.chapter !== newChapter &&
        useReaderLocationStore.getState().chapter !== newChapter
      ) {
        setLocation({ chapter: newChapter })
      }
      void onChapterChange?.(newChapter)
    },
  })

  const [versionId, setVersionId] = useControllableState({
    prop: controlledVersionId,
    defaultProp:
      controlledVersionId !== undefined ? defaultVersionId : (storedVersionId ?? defaultVersionId),
    onChange: (newVersionId) => {
      if (
        controlledVersionId === undefined &&
        lastAppliedRef.current?.versionId !== newVersionId &&
        useReaderLocationStore.getState().versionId !== newVersionId
      ) {
        setLocation({ versionId: newVersionId })
      }
      void onVersionChange?.(newVersionId)
    },
  })

  // Uncontrolled onChange runs in an effect. Keep the applied patch visible
  // through that, then drop it so a later change to the same book or chapter
  // can persist. A render that never comes leaves the patch in place; field
  // compares still let an unrelated versionId change through.
  useEffect(() => {
    lastAppliedRef.current = null
  })

  const commitReaderLocationPatch = (next: LocationPatch) => {
    lastAppliedRef.current = next
    const storePatch: LocationPatch = {}
    if (controlledBook === undefined && next.book !== undefined) {
      storePatch.book = next.book
    }
    if (controlledChapter === undefined && next.chapter !== undefined) {
      storePatch.chapter = next.chapter
    }
    if (controlledVersionId === undefined && next.versionId !== undefined) {
      storePatch.versionId = next.versionId
    }
    if (
      storePatch.book !== undefined ||
      storePatch.chapter !== undefined ||
      storePatch.versionId !== undefined
    ) {
      setLocation(storePatch)
    }
  }

  const fallbackNavigation = useMemo(() => createBibleReaderNavigation(), [])
  const resolvedNavigation = navigation ?? fallbackNavigation
  const pendingNavigation = useConsumedNavigationRequest(resolvedNavigation)
  const verseFocus = useBibleReaderVerseFocus(resolvedNavigation)
  const appliedFocusSeq = useBibleReaderAppliedFocusSeq(resolvedNavigation)
  const focusStream = bibleReaderFocusStream(resolvedNavigation)
  const handleVerseFocusApplied = useCallback(
    (acknowledgment: BibleReaderVerseFocusAcknowledgment) => {
      acknowledgeBibleReaderVerseFocus(resolvedNavigation, acknowledgment)
    },
    [resolvedNavigation],
  )
  let appliedBook = book
  let appliedChapter = chapter
  let appliedVersionId = versionId
  if (pendingNavigation) {
    const {
      bookId,
      chapter: requestedChapterNumber,
      versionId: requestedVersionId,
    } = pendingNavigation.reference
    const requestedBook = bookId
    const requestedChapter = String(requestedChapterNumber)
    if (requestedBook !== book && controlledBook === undefined) {
      appliedBook = requestedBook
    }
    if (requestedChapter !== chapter && controlledChapter === undefined) {
      appliedChapter = requestedChapter
    }
    if (requestedVersionId !== versionId && controlledVersionId === undefined) {
      appliedVersionId = requestedVersionId
    }
  }

  // Overlay paints the jump on this render. Persist one location after commit
  // so a discarded render cannot notify the host or save a mixed book/chapter.
  useLayoutEffect(() => {
    if (!pendingNavigation) {
      return
    }
    const {
      bookId,
      chapter: requestedChapterNumber,
      versionId: requestedVersionId,
    } = pendingNavigation.reference
    const requestedBook = bookId
    const requestedChapter = String(requestedChapterNumber)
    if (
      requestedBook === book &&
      requestedChapter === chapter &&
      requestedVersionId === versionId
    ) {
      return
    }
    commitReaderLocationPatch({
      book: requestedBook,
      chapter: requestedChapter,
      versionId: requestedVersionId,
    })
    if (requestedBook !== book) {
      setBook(requestedBook)
    }
    if (requestedChapter !== chapter) {
      setChapter(requestedChapter)
    }
    if (requestedVersionId !== versionId) {
      setVersionId(requestedVersionId)
    }
  }, [pendingNavigation, book, chapter, versionId, setBook, setChapter, setVersionId])

  const resolvedVersionId = appliedVersionId ?? DEFAULT_BIBLE_VERSION_ID
  const resolvedBook = appliedBook ?? DEFAULT_BOOK
  const showNativeToolbar = Platform.OS !== 'web' && showToolbar
  const currentScope: HighlightScope = useMemo(
    () => ({
      versionId: appliedVersionId,
      book: appliedBook,
      chapter: appliedChapter,
    }),
    [appliedVersionId, appliedBook, appliedChapter],
  )
  const chapterNotesState = useChapterNotes({
    ...currentScope,
    enabled: Platform.OS !== 'web' && auth !== null,
  })
  const chapterNotes = chapterNotesState.notes
  const chapterNotesLoading = chapterNotesState.loading
  // Lost access (401, 403) is an answer: there are no notes to read. Anything else can be retried.
  const chapterNotesErrorStatus = getHttpStatus(chapterNotesState.error)
  const chapterNotesFailed =
    chapterNotesState.error !== null &&
    chapterNotesErrorStatus !== 401 &&
    chapterNotesErrorStatus !== 403
  // The audio drawer shows the book and version names, and needs the book list to reach the next chapter.
  const [drawerNeedsLookups, setDrawerNeedsLookups] = useState(false)
  const {
    abbreviation: versionAbbreviation,
    languageId: versionLanguageId,
    isLoading: isVersionMetaLoading,
  } = useBibleVersionAbbreviation(resolvedVersionId, {
    enabled: showNativeToolbar || drawerNeedsLookups,
  })
  const versionLabel = versionAbbreviation ?? ''
  const {
    title: bookTitle,
    entry: bookEntry,
    isLoading: isBookTitleLoading,
    catalog: bookCatalog,
  } = useBibleBookTitle(resolvedVersionId, resolvedBook, {
    // Marker drafts and saved-note labels name the book even with the toolbar hidden.
    enabled: showNativeToolbar || drawerNeedsLookups || chapterNotes.length > 0,
  })
  const bookLabel = bookTitle ?? ''
  const resolvedChapter = appliedChapter ?? DEFAULT_CHAPTER
  // Intro chapters carry a non-numeric id ("INTRO"); show the catalog's title, not the id.
  const chapterLabel = chapterLabelForBook(bookEntry, resolvedChapter)
  const previousChapter = adjacentBookChapter(
    bookCatalog,
    resolvedBook,
    resolvedChapter,
    'previous',
  )
  const nextChapter = adjacentBookChapter(bookCatalog, resolvedBook, resolvedChapter, 'next')

  const applyReaderLocation = (next: LocationPatch) => {
    commitReaderLocationPatch(next)
    if (next.book !== undefined && next.book !== resolvedBook) {
      setBook(next.book)
    }
    if (next.chapter !== undefined && next.chapter !== resolvedChapter) {
      setChapter(next.chapter)
    }
    if (next.versionId !== undefined && next.versionId !== resolvedVersionId) {
      setVersionId(next.versionId)
    }
  }

  const [chapterVerses, setChapterVerses] = useState<ChapterVerseText | ChapterTextFailure | null>(
    null,
  )
  const [drawerCoveredHeight, setDrawerCoveredHeight] = useState(0)
  const [bottomToolbarHostHeight, setBottomToolbarHostHeight] = useState(0)
  const { bottom: bottomSafeArea } = useSafeAreaInsets()
  const onChapterVerses = useCallback((next: ChapterVerseText | ChapterTextFailure | null) => {
    setChapterVerses(next)
  }, [])
  const verseKey = `${appliedVersionId}:${appliedBook}.${appliedChapter}`
  const chapterReport = chapterVerses?.key === verseKey ? chapterVerses : null
  const chapterTextFailed = chapterReport !== null && 'failed' in chapterReport
  const lyricsVerses = chapterReport !== null && !('failed' in chapterReport) ? chapterReport : null
  const lyrics = useReaderLyrics({
    enabled: Platform.OS !== 'web',
    versionId: appliedVersionId,
    book: appliedBook,
    chapter: appliedChapter,
    verseNumbers: lyricsVerses?.numbers ?? null,
    textFailed: chapterTextFailed,
    selection: audioBibleSelection,
    nextChapter,
    nextChapterPending: isBookTitleLoading,
    previousChapter,
    onChapterChange: applyReaderLocation,
  })
  // Under iOS NativeTabs the bottom inset already includes the tab bar, which floats over the chapter.
  // The bottom toolbar sits below the chapter and pads that inset itself.
  const bottomToolbarBelowChapter = showNativeToolbar && toolbarPlacement === 'bottom'
  const reservedBelowChapter = bottomToolbarBelowChapter ? bottomToolbarHostHeight : 0
  const collapsedCoveredHeight = bottomToolbarBelowChapter ? 0 : bottomSafeArea
  const openCoveredHeight = readAlongDrawerCoveredHeight(
    drawerCoveredHeight,
    reservedBelowChapter,
  )
  // Off while a chapter loads: the recording still belongs to the previous one.
  const readAlongChrome =
    audioMode === 'drawer' &&
    lyrics.readerSession &&
    !lyrics.showsLyrics &&
    !lyrics.changingChapter
      ? {
          active: true,
          open: lyrics.showsDrawer,
          coveredHeight: lyrics.showsDrawer ? openCoveredHeight : collapsedCoveredHeight,
        }
      : null
  const readAlong = useReaderReadAlong(lyrics, readAlongChrome)

  const highlightPermissionFlow = useHighlightPermissionFlow({
    versionId: appliedVersionId,
    book: appliedBook,
    chapter: appliedChapter,
  })
  const {
    highlights,
    scope: highlightScope,
    remove: removeHighlight,
    refresh: refreshHighlights,
  } = highlightPermissionFlow.highlights

  useImperativeHandle(ref, () => ({ refreshHighlights }), [refreshHighlights])

  const [footnoteData, setFootnoteData] = useState<FootnoteData | null>(null)
  const isFootnoteOpen = footnoteData !== null
  // footnoteData can remain non-null across repeated taps, so track each tap as an open event.
  const [footnoteOpenKey, setFootnoteOpenKey] = useState(0)
  // The version the open note came from: a version change must not flip its direction.
  const [footnoteVersionId, setFootnoteVersionId] = useState(appliedVersionId)
  const [isPickerOpen, setIsPickerOpen] = useState(false)
  const [isVersionPickerOpen, setIsVersionPickerOpen] = useState(false)
  const [isSettingsSheetOpen, setIsSettingsSheetOpen] = useState(false)
  const [isSearchOpen, setIsSearchOpen] = useState(false)

  // Hiding the toolbar unmounts the built-in sheets. Clear the open flags on
  // the same render so showing the toolbar again cannot remount a sheet the
  // user already left. An effect would leave one frame with the old flags.
  if (
    !showToolbar &&
    (isPickerOpen || isVersionPickerOpen || isSettingsSheetOpen || isSearchOpen)
  ) {
    setIsPickerOpen(false)
    setIsVersionPickerOpen(false)
    setIsSettingsSheetOpen(false)
    setIsSearchOpen(false)
  }

  // ── Verse actions ────────────────────────────────────────────────────────
  // The reader owns the committed selection so it can raise a native sheet over it.
  const [verseSelection, setVerseSelection] = useState<BibleReaderVerseSelection | null>(null)
  // Bumped on every exit from the sheet. The count is added to the consumer's
  // `clearSelectionSignal` instead of replacing it, so both the public prop and
  // the reader's own exits can clear.
  const [internalClearCount, setInternalClearCount] = useState(0)

  // The consent prompt is not in here. The flow owns that one, gated on
  // `highlightPermissionFlow.isConfirming`.
  const [prompt, setPrompt] = useState<PromptState>(NO_PROMPT)
  // A ref, not state: nothing renders from it, and the sign-in sheet's confirm
  // needs the value on the same tick it fires.
  const pendingIntentRef = useRef<PendingSwatchIntent | null>(null)

  // Discard a pending sign-in prompt when the reader leaves the passage the
  // prompt belonged to. A controlled consumer can change book, chapter, or
  // versionId while the prompt is up. This is the same "adjust state when props
  // change" pattern as the Permission Flow's RESET. An effect would leave one
  // frame where the sheet for the old chapter is still open over the new one.
  // `renderedPrompt` is what this frame paints, because `setPrompt` alone would
  // still leave the sheet open for one render.
  //
  // The stale intent on the ref is left alone. Closing the sheet means nothing
  // can fire `onConfirm`, the next swatch press overwrites the intent, and the
  // confirm handler re-checks the scope anyway.
  const [composerOpenKey, setComposerOpenKey] = useState(0)
  const scopeRef = useRef(currentScope)
  scopeRef.current = currentScope
  let renderedPrompt = prompt
  if (prompt.kind === 'sign-in' && !sameScope(prompt.scope, currentScope)) {
    renderedPrompt = NO_PROMPT
    setPrompt(NO_PROMPT)
  }

  // Held until the verse sheet's dismiss animation finishes (`onClosed`), so a
  // host action or Save cannot stack another surface on the still-visible sheet.
  const pendingCustomActionRef = useRef<{
    action: BibleReaderCustomVerseAction
    ranges: BibleReaderVerseRange[]
  } | null>(null)
  const pendingSaveRef = useRef<{
    ranges: ReturnType<typeof mergeVerseRanges>
    title: string
    verses: number[]
    writeOnSave?: boolean
  } | null>(null)
  const startNoteRef = useRef<
    (input: {
      ranges: ReturnType<typeof mergeVerseRanges>
      title: string
      verses: number[]
      writeOnSave?: boolean
    }) => boolean
  >(() => false)

  const handleVerseSelect = async (next: BibleReaderVerseSelection) => {
    if (
      next.verses.length > 0 &&
      (pendingCustomActionRef.current !== null || pendingSaveRef.current !== null)
    ) {
      setInternalClearCount((count) => count + 1)
      return
    }
    // A new non-empty selection is the user picking other verses. Drop a
    // held tap so settle cannot prompt for the old ones. An empty payload is
    // our own `closeVerseActions` after the swatch press — keep the hold.
    if (next.verses.length > 0 && prompt.kind === 'none' && pendingIntentRef.current !== null) {
      pendingIntentRef.current = null
    }
    setVerseSelection(next.verses.length > 0 ? next : null)
    await onVerseSelect?.(next)
  }

  const closeVerseActions = () => {
    setVerseSelection(null)
    setInternalClearCount((count) => count + 1)
  }

  // True from the verse sheet opening until its close animation ends.
  const verseSheetShownRef = useRef(false)
  const pendingHandoffTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clearPendingHandoffTimer = useCallback(() => {
    if (pendingHandoffTimerRef.current !== null) {
      clearTimeout(pendingHandoffTimerRef.current)
      pendingHandoffTimerRef.current = null
    }
  }, [])
  const releasePendingVerseSheetHandoff = useCallback(() => {
    clearPendingHandoffTimer()
    verseSheetShownRef.current = false
    const save = pendingSaveRef.current
    if (save !== null) {
      pendingSaveRef.current = null
      const range = save.ranges[0]
      const scope = scopeRef.current
      if (
        range !== undefined &&
        range.versionId === scope.versionId &&
        range.book === scope.book &&
        range.chapter === scope.chapter
      ) {
        startNoteRef.current(save)
      }
      return
    }
    const pending = pendingCustomActionRef.current
    if (pending === null) {
      return
    }
    pendingCustomActionRef.current = null
    const { action, ranges } = pending
    void (async () => {
      try {
        await action.onPress(ranges)
      } catch (error) {
        logSdkError(`BibleReader verse action "${action.id}" failed:`, error)
      }
    })()
  }, [clearPendingHandoffTimer])
  const schedulePendingHandoffFallback = useCallback(() => {
    clearPendingHandoffTimer()
    pendingHandoffTimerRef.current = setTimeout(() => {
      pendingHandoffTimerRef.current = null
      if (pendingSaveRef.current !== null || pendingCustomActionRef.current !== null) {
        releasePendingVerseSheetHandoff()
      }
    }, 500)
  }, [clearPendingHandoffTimer, releasePendingVerseSheetHandoff])
  const handleVerseSheetClosed = useCallback(() => {
    releasePendingVerseSheetHandoff()
  }, [releasePendingVerseSheetHandoff])

  useEffect(() => {
    pendingSaveRef.current = null
    pendingCustomActionRef.current = null
    verseSheetShownRef.current = false
    clearPendingHandoffTimer()
  }, [appliedVersionId, appliedBook, appliedChapter, clearPendingHandoffTimer])

  const applyHighlight = highlightPermissionFlow.apply
  const authGate = resolveAuthGate(auth)
  const notes = useNoteDraft({
    gate: authGate,
    scope: currentScope,
  })
  startNoteRef.current = notes.start

  const notesUserId = auth?.isAuthenticated === true ? (auth.userInfo?.id ?? null) : null
  const deletedNotesScopeKey = useMemo(
    () =>
      `${notesUserId ?? ''}|${currentScope.versionId}|${currentScope.book}|${currentScope.chapter}`,
    [notesUserId, currentScope],
  )
  // Deleted notes leave the list at once instead of waiting for the reload.
  const [deletedNoteIds, setDeletedNoteIds] = useDeletedNoteIds(deletedNotesScopeKey)

  const visibleChapterNotes = useMemo(() => {
    if (deletedNoteIds.size === 0) {
      return chapterNotes
    }
    return chapterNotes.filter((note) => !deletedNoteIds.has(note.id))
  }, [chapterNotes, deletedNoteIds])

  const hasNote = useMemo(() => {
    if (visibleChapterNotes.length === 0) {
      return undefined
    }
    return (verse: number) =>
      visibleChapterNotes.some((note) => noteCoversVerse(note, currentScope, verse))
  }, [visibleChapterNotes, currentScope])
  // The verse whose marker opened the drawer. Null when Save on a selection opened it.
  const [savedVerse, setSavedVerse] = useState<number | null>(null)
  const [focusNoteId, setFocusNoteId] = useState<string | null>(null)

  const dismissComposerRef = useRef<() => void>(() => undefined)
  const editor = useNoteEditor({
    scope: currentScope,
    onDiscardClose: () => {
      dismissComposerRef.current()
    },
  })
  const composerOpen =
    notes.draft !== null && (notes.composing || savedVerse !== null || notes.signInPromptOpen)
  const editing = composerOpen ? editor.session : null
  // An edit never outlives the composer it was opened in.
  const cancelEdit = editor.cancel
  useEffect(() => {
    if (!composerOpen) cancelEdit()
  }, [composerOpen, cancelEdit])

  // Which circles the tray shows, projected from the painted highlights.
  // A swatch can never disagree with the passage behind it.
  // No `auth` config means highlighting cannot succeed and the sign-in prompt
  // has nowhere to go, so the tray is empty — Copy and Share still render.
  const swatches = useMemo(() => {
    if (authGate === 'unconfigured') {
      return []
    }
    return buildVerseActionSwatches({
      verses: verseSelection?.verses ?? [],
      colors: deriveServerColors(highlights, highlightScope),
    })
  }, [authGate, verseSelection, highlights, highlightScope])

  const replayPendingIntent = useCallback(() => {
    const pending = pendingIntentRef.current
    pendingIntentRef.current = null
    if (!pending) return
    // Backstop for the during-render discard above. A confirm that races a
    // controlled location change must not hand verse numbers to the current
    // location-scoped flow.
    if (!sameScope(pending.scope, currentScope)) return
    void applyHighlight(pending.color, pending.verses).then((outcome) =>
      reportHighlightWriteError(outcome, onHighlightError),
    )
  }, [applyHighlight, onHighlightError, currentScope])

  const handleSwatchPress = (swatch: VerseActionSwatch) => {
    const verses = verseSelection?.verses ?? []
    // Read the selection first: closing drops the mirror this reads from.
    closeVerseActions()
    if (verses.length === 0) return
    // `remove` goes straight to the unguarded write: a user looking at a
    // highlight already has the permissions it needs (ADR 0016).
    if (swatch.state === 'remove') {
      void removeHighlight(swatch.color, verses).then((outcome) =>
        reportHighlightWriteError(outcome, onHighlightError),
      )
      return
    }
    switch (authGate) {
      case 'settling':
      case 'signed-out': {
        // The flow calls `signIn()` with no UI of its own, so the reader owns
        // this pre-step: hold the intent, ask, hand it over on confirm.
        // While bootstrap is still settling, hold the intent and wait. Opening
        // the sheet now would prompt a stored session; applying now would drop
        // a signed-out tap after the write reverts.
        pendingIntentRef.current = {
          color: swatch.color,
          verses,
          scope: currentScope,
        }
        if (authGate === 'signed-out') {
          setPrompt({ kind: 'sign-in', scope: currentScope })
        }
        return
      }
      case 'unconfigured':
      case 'ready':
        // Fire-and-forget: the paint is optimistic inside `useHighlights`, so
        // the verse changes color on this frame instead of after the round-trip.
        void applyHighlight(swatch.color, verses).then((outcome) =>
          reportHighlightWriteError(outcome, onHighlightError),
        )
        return
      default: {
        const _exhaustive: never = authGate
        return _exhaustive
      }
    }
  }

  const handleSignInConfirm = () => {
    setPrompt(NO_PROMPT)
    // Straight back into the flow, which signs in, asks for consent if the grant
    // is still missing, and writes. The user never reselects the verse.
    replayPendingIntent()
  }

  // "No Thanks", a swipe-down, a backdrop tap, and displacement all land here.
  // Every one discards the intent, and nothing is written.
  const handleSignInDismiss = () => {
    pendingIntentRef.current = null
    setPrompt(NO_PROMPT)
  }

  useEffect(() => {
    if (authGate === 'unconfigured' || authGate === 'settling') return
    if (prompt.kind !== 'none') return
    const pending = pendingIntentRef.current
    if (pending === null) return
    if (!sameScope(pending.scope, currentScope)) {
      pendingIntentRef.current = null
      return
    }
    switch (authGate) {
      case 'signed-out':
        setPrompt({ kind: 'sign-in', scope: pending.scope })
        return
      case 'ready':
        replayPendingIntent()
        return
      default: {
        const _exhaustive: never = authGate
        return _exhaustive
      }
    }
  }, [authGate, prompt.kind, currentScope, replayPendingIntent])

  const handleOpenBibleThemeSettings = () => {
    setIsSettingsSheetOpen(true)
  }

  const onFootnotePress =
    Platform.OS !== 'web'
      ? (consumerOnFootnotePress ??
        (async (data: FootnoteData) => {
          setFootnoteData(data)
          setFootnoteVersionId(appliedVersionId)
          setFootnoteOpenKey((key) => key + 1)
        }))
      : undefined

  const handleChapterPickerPress = async (data: BibleChapterPickerPressData) => {
    if (Platform.OS === 'web' || !showToolbar) return
    if (consumerOnChapterPickerPress) {
      await consumerOnChapterPickerPress(data)
    } else {
      setIsPickerOpen(true)
    }
  }

  const handleVersionPickerPress = async (data: BibleVersionPickerPressData) => {
    if (Platform.OS === 'web' || !showToolbar) return
    if (consumerOnVersionPickerPress) {
      await consumerOnVersionPickerPress(data)
    } else {
      setIsVersionPickerOpen(true)
    }
  }

  // The consumer override wins. Otherwise the reader copies with expo-clipboard.
  const handleCopy = async (data: BibleReaderShareData) => {
    try {
      if (consumerOnCopy) {
        await consumerOnCopy(data)
        return
      }
      await Clipboard.setStringAsync(data.text)
    } catch (error) {
      // Swallowed. A failed copy reads to the user like a dismissed sheet,
      // and there is nothing useful to say about it.
      logSdkError('BibleReader copy failed:', error)
    }
  }

  const handleShare = async (data: BibleReaderShareData) => {
    try {
      if (consumerOnShare) {
        await consumerOnShare(data)
        return
      }
      await Share.share({ message: data.text })
    } catch (error) {
      logSdkError('BibleReader share failed:', error)
    }
  }

  // `shareData` arrives on `onVerseSelect`. Read it before `closeVerseActions` drops the selection.
  const handleCopyPress = () => {
    const data = verseSelection?.shareData
    closeVerseActions()
    if (data) void handleCopy(data)
  }

  const handleSharePress = () => {
    const data = verseSelection?.shareData
    closeVerseActions()
    if (data) void handleShare(data)
  }

  const verseActionItems = useMemo(
    () =>
      resolveVerseActions(verseActions, {
        hasSwatches: swatches.length > 0,
        canSave: authGate !== 'unconfigured',
      }),
    [verseActions, swatches, authGate],
  )
  // Yielded, not displaced. A prompt that takes over the sheet host would fire
  // this sheet's `onClose`, which clears the selection the prompt's answer needs.
  // An empty row shows no sheet (Swift); selection still reaches `onVerseSelect`.
  const verseSheetOpen =
    verseSelection !== null &&
    verseActionItems.length > 0 &&
    renderedPrompt.kind === 'none' &&
    !highlightPermissionFlow.isConfirming
  if (verseSheetOpen) {
    verseSheetShownRef.current = true
  }

  const handleSavePress = () => {
    if (pendingCustomActionRef.current !== null || pendingSaveRef.current !== null) {
      return
    }
    // Composer, auth wait, or in-flight save already owns a draft.
    if (notes.draft !== null) {
      return
    }
    const selection = verseSelection
    if (selection === null || selection.verses.length === 0) {
      return
    }
    const ranges = mergeVerseRanges(selection)
    if (ranges.length === 0) {
      return
    }
    setSavedVerse(null)
    pendingSaveRef.current = {
      ranges,
      title: selection.reference,
      verses: selection.verses,
    }
    schedulePendingHandoffFallback()
    closeVerseActions()
  }

  const noteIndicatorPressRef = useRef<(verse: number) => void>(() => undefined)
  noteIndicatorPressRef.current = (verse: number) => {
    if (
      pendingCustomActionRef.current !== null ||
      pendingSaveRef.current !== null ||
      notes.draft !== null
    ) {
      return
    }
    const { versionId, book, chapter } = currentScope
    const input = {
      ranges: [
        {
          versionId,
          book,
          chapter,
          verseStart: verse,
          verseEnd: verse,
          passageId: `${book}.${chapter}.${verse}`,
        },
      ],
      title: buildVerseReference(bookLabel || book, chapter, [verse], ''),
      // No selection to restore when the drawer closes.
      verses: [],
      writeOnSave: true,
    }
    setSavedVerse(verse)
    // Same hand-off as Save, also while the sheet is still sliding closed:
    // the composer opens once the verse sheet has closed.
    if (verseSheetShownRef.current) {
      pendingSaveRef.current = input
      schedulePendingHandoffFallback()
      if (verseSheetOpen) {
        closeVerseActions()
      }
      return
    }
    // A sheet that never opened never fires `onClosed`, so start the draft now.
    if (verseSelection !== null) {
      closeVerseActions()
    }
    if (!notes.start(input)) {
      setSavedVerse(null)
    }
  }
  // Stable: blocks compare this by identity, so a new closure per render repaints the chapter.
  const handleNoteIndicatorPress = useCallback(
    (verse: number) => noteIndicatorPressRef.current(verse),
    [],
  )

  const savedNotes = useMemo(() => {
    if (savedVerse === null || notes.draft === null) {
      return undefined
    }
    const { book } = currentScope
    return notesForVerse(visibleChapterNotes, currentScope, savedVerse).map((note) => ({
      note,
      passage: formatNotePassage(note.passage?.passage_id ?? '', book, bookLabel || book),
    }))
  }, [savedVerse, notes.draft, visibleChapterNotes, currentScope, bookLabel])

  // Save's badge: saved notes on any selected verse, each counted once.
  const selectionNoteCount = useMemo(
    () => countNotesOnVerses(visibleChapterNotes, currentScope, verseSelection?.verses ?? []),
    [visibleChapterNotes, currentScope, verseSelection],
  )

  const dismissComposer = useCallback(() => {
    if (notes.requestDismiss()) {
      setComposerOpenKey((key) => key + 1)
    }
  }, [notes])
  dismissComposerRef.current = dismissComposer

  const handleBackFromEdit = () => {
    if (!editor.requestDismiss('back')) {
      setFocusNoteId(null)
    }
  }

  const sheetMode: NoteSheetMode =
    editing !== null
      ? { view: 'edit', canSave: editor.canSave, onBack: handleBackFromEdit }
      : {
          view:
            savedVerse !== null && (notes.draft?.text.length ?? 0) === 0 ? 'savedNotes' : 'create',
        }
  const sheetView = sheetMode.view

  const savedNotesReference = useMemo(() => {
    if (savedVerse === null) {
      return ''
    }
    const { book, chapter } = currentScope
    return buildVerseReference(bookLabel || book, chapter, [savedVerse], '')
  }, [savedVerse, currentScope, bookLabel])

  useEffect(() => {
    if (!composerOpen || sheetView !== 'savedNotes' || savedVerse === null) {
      return
    }
    if (focusNoteId !== null) {
      const focusedVisible = savedNotes?.some((item) => item.note.id === focusNoteId) ?? false
      // Back lands on the card, or the card is gone. Either way the hold ends.
      if (focusedVisible || !chapterNotesLoading) {
        setFocusNoteId(null)
      } else {
        return
      }
    }
    // A failed refresh does not prove the verse is empty, so the sheet offers a retry.
    if (chapterNotesLoading || chapterNotesFailed) {
      return
    }
    if ((savedNotes?.length ?? 0) > 0) {
      return
    }
    dismissComposer()
    setSavedVerse(null)
  }, [
    composerOpen,
    sheetView,
    chapterNotesLoading,
    chapterNotesFailed,
    focusNoteId,
    savedVerse,
    savedNotes,
    dismissComposer,
  ])

  const handleEditSaved = (item: SavedNoteItem) => {
    if (editor.deletingId === null) {
      setFocusNoteId(item.note.id)
      editor.start(item.note, item.passage)
    }
  }

  const handleNoteClose = () => {
    if (sheetView === 'edit') {
      if (editor.requestDismiss('close')) {
        return
      }
      editor.cancel()
      dismissComposer()
      setSavedVerse(null)
      setFocusNoteId(null)
      return
    }
    dismissComposer()
    setSavedVerse(null)
    setFocusNoteId(null)
  }

  const handleDeleteSaved = async (item: SavedNoteItem): Promise<boolean> => {
    const deleted = await editor.deleteNote(item.note)
    if (deleted) {
      setDeletedNoteIds((current) => new Set(current).add(item.note.id))
    }
    return deleted
  }

  const handleActionPress = (item: VerseActionTile) => {
    // The sheet can still take a tap while it slides closed. Keep the first action.
    if (pendingCustomActionRef.current !== null || pendingSaveRef.current !== null) return
    if (item.kind === 'copy') return handleCopyPress()
    if (item.kind === 'share') return handleSharePress()
    if (item.kind === 'save') return handleSavePress()
    // Snapshot before clear; `onPress` waits for `handleVerseSheetClosed`.
    const ranges = verseSelection ? mergeVerseRanges(verseSelection) : []
    if (ranges.length > 0) {
      pendingCustomActionRef.current = { action: item.action, ranges }
    }
    closeVerseActions()
  }

  const onExternalLinkPress = async (url: string) => {
    try {
      await WebBrowser.openBrowserAsync(url, {
        dismissButtonStyle: 'close',
      })
    } catch (error) {
      logSdkError('BibleReader external link failed', error)
    }
  }

  const showFootnoteSheet = Platform.OS !== 'web' && !consumerOnFootnotePress
  const showPickerSheet = Platform.OS !== 'web' && showToolbar && !consumerOnChapterPickerPress
  const showVersionPickerSheet =
    Platform.OS !== 'web' && showToolbar && !consumerOnVersionPickerPress
  const showSettingsSheet = Platform.OS !== 'web' && showToolbar

  const lyricsBottomChromeInset = readerLyricsBottomChromeInset(bottomSafeArea, Platform.OS)
  const readerAudioDrawerOpen =
    audioMode === 'drawer' && lyrics.readerSession && lyrics.showsDrawer && !lyrics.showsLyrics
  // Set during render so the lookups never miss a commit; `useReaderLyrics` needs their result first.
  if (readerAudioDrawerOpen !== drawerNeedsLookups) {
    setDrawerNeedsLookups(readerAudioDrawerOpen)
  }
  // With the drawer collapsed, the toolbar holds the only audio control. Stop rather than play on without one.
  const audioLostControls =
    !showNativeToolbar && lyrics.readerSession && !lyrics.showsLyrics && !readerAudioDrawerOpen
  const dismissAudioRef = useRef(lyrics.dismiss)
  dismissAudioRef.current = lyrics.dismiss
  useEffect(() => {
    if (audioLostControls) {
      dismissAudioRef.current()
    }
  }, [audioLostControls])
  const readerAudioDrawerInset = readerAudioDrawerOpen ? drawerCoveredHeight : 0
  const playPresentation = readerPlayPresentation({
    confirmed: lyrics.audioConfirmed,
    checking: lyrics.audioChecking,
  })
  const playEnabled = readerPlayCanPress(playPresentation)
  const onOpenAudio = playEnabled
    ? () => {
        if (audioMode === 'drawer') {
          if (readerAudioDrawerOpen) {
            lyrics.collapseReaderDrawer()
            return
          }
          lyrics.openReaderDrawer()
          return
        }
        lyrics.openLyrics()
      }
    : undefined
  const readerChrome = {
    readerAudioDrawerInset,
    readerAudioDrawerOpen,
  }
  // Pad the chapter so the closing copyright clears whatever covers it.
  // NativeTabs adjusts ScrollViews automatically, but the reader opts out. Clearance is owned here.
  const chapterScrollPadding = readerChapterEndPadding({
    bottomSafeArea,
    platform: Platform.OS,
    toolbarBelowChapter: bottomToolbarBelowChapter,
    openDrawerOverlap: readerAudioDrawerOpen ? openCoveredHeight : null,
  })

  const versionDirections = useVersionDirections(context.fetchBibleContent, appliedVersionId)
  // Same rule as the Reader's text, so tapping Play never flips the passage's direction.
  const lyricsRtl = resolveRtl(versionDirections.get(appliedVersionId), lyricsVerses?.rtl ?? false)

  const BibleReaderNative = getImpl('BibleReaderNative')
  const FootnoteContent = getImpl('FootnoteContent')

  const toolbarProps = {
    bookLabel,
    isBookTitleLoading,
    chapter: chapterLabel,
    versionLabel,
    isVersionLoading: isVersionMetaLoading,
    showAuth: authGate === 'signed-out' || authGate === 'ready',
    signedIn: authGate === 'ready',
    onChapterPress: () => {
      void handleChapterPickerPress({
        book: resolvedBook,
        chapter: resolvedChapter,
        versionId: resolvedVersionId,
      })
    },
    onVersionPress: () => {
      void handleVersionPickerPress({
        versionId: resolvedVersionId,
        languageId: versionLanguageId ?? '',
      })
    },
    canGoPrevious: previousChapter !== null,
    canGoNext: nextChapter !== null,
    onPreviousChapterPress: () => {
      if (previousChapter === null) {
        return
      }
      applyReaderLocation({
        book: previousChapter.bookId,
        chapter: previousChapter.chapterId,
      })
    },
    onNextChapterPress: () => {
      if (nextChapter === null) {
        return
      }
      applyReaderLocation({
        book: nextChapter.bookId,
        chapter: nextChapter.chapterId,
      })
    },
    onSearchPress: () => setIsSearchOpen(true),
    onSettingsPress: handleOpenBibleThemeSettings,
    onSignInPress: () => {
      void signIn?.()
    },
    onSignOutPress: () => {
      void guardedSignOut?.()
    },
    onOpenAudio,
    audioPresentation: playPresentation,
    audioDisabled: playPresentation === 'disabled',
    audioDrawer: audioMode === 'drawer',
    audioLive: lyrics.live,
    audioDrawerOpen: readerAudioDrawerOpen,
    audioSessionOpen: lyrics.readerSession,
    toolbarPlacement,
  }

  return (
    <>
      <View style={[lyrics.showsLyrics ? styles.lyricsHost : styles.readerHost]}>
        <ThemeContext.Provider value={resolvedTheme}>
          <ReaderAudioChromeContext.Provider value={readerChrome}>
          {/* Lyrics covers the toolbar; unmounted, its shadow can't bleed past Lyrics' top edge or VoiceOver reach it. */}
          {showNativeToolbar && !lyrics.showsLyrics && toolbarPlacement === 'bottom' ? (
            <BibleReaderToolbar {...toolbarProps} chrome="actions" />
          ) : null}
          {showNativeToolbar && !lyrics.showsLyrics && toolbarPlacement !== 'bottom' ? (
            <BibleReaderToolbar {...toolbarProps} chrome="full" />
          ) : null}
          <View
            style={lyrics.showsLyrics ? styles.lyricsNativeHost : styles.readerNativeHost}
            // Lyrics covers the body but leaves it mounted; keep screen readers off it.
            accessibilityElementsHidden={lyrics.showsLyrics}
            importantForAccessibility={lyrics.showsLyrics ? 'no-hide-descendants' : 'auto'}
          >
            <BibleReaderNative
              fetchBibleContent={context.fetchBibleContent}
              permittedVersionIds={context.permittedVersionIds}
              excludedVersionIds={context.excludedVersionIds}
              permittedLanguageTags={context.permittedLanguageTags}
              locale={lng}
              highlights={highlights}
              onVerseSelect={handleVerseSelect}
              clearSelectionSignal={clearSelectionSignal + internalClearCount}
              selectionRestore={notes.restore}
              verseFocus={verseFocus}
              appliedFocusSeq={appliedFocusSeq}
              focusStream={focusStream}
              onVerseFocusApplied={handleVerseFocusApplied}
              book={appliedBook}
              chapter={appliedChapter}
              versionId={appliedVersionId}
              versionDirections={versionDirections}
              fontSize={fontSize}
              fontFamily={fontFamily}
              lineSpacing={lineSpacing}
              onFootnotePress={onFootnotePress}
              onExternalLinkPress={Platform.OS !== 'web' ? onExternalLinkPress : undefined}
              backgroundColor={backgroundColor}
              foregroundColor={foregroundColor}
              bottomScrollPadding={chapterScrollPadding}
              hasNote={hasNote}
              onNoteIndicatorPress={handleNoteIndicatorPress}
              onChapterVerses={onChapterVerses}
              readAlong={readAlong}
            />
          </View>
          {lyrics.showsLyrics && (
            <ReaderLyricsLiveView
              title={`${bookLabel} ${chapterLabel}`.trim()}
              titleLoading={isBookTitleLoading}
              versionLabel={versionLabel}
              versionLoading={isVersionMetaLoading}
              blocks={lyricsVerses?.blocks ?? null}
              rtl={lyricsRtl}
              book={appliedBook}
              chapter={appliedChapter}
              fontSize={fontSize}
              fontFamily={fontFamily}
              lineSpacing={lineSpacing}
              foregroundColor={foregroundColor}
              live={lyrics.live}
              showsDrawer={lyrics.showsDrawer}
              changingChapter={lyrics.changingChapter}
              rate={lyrics.rate}
              sleepMinutes={lyrics.sleepMinutes}
              recording={lyrics.recording}
              recordings={lyrics.recordings}
              narratorsPending={lyrics.narratorsPending}
              canPreviousChapter={lyrics.canPreviousChapter}
              canNextChapter={lyrics.canNextChapter}
              onBack={() => lyrics.dismiss()}
              onToggleDrawer={() => lyrics.toggleDrawer()}
              onTogglePlay={() => lyrics.togglePlay()}
              onPreviousVerse={() => lyrics.previousVerse()}
              onNextVerse={() => lyrics.nextVerse()}
              onPreviousChapter={() => lyrics.previousChapter()}
              onNextChapter={() => lyrics.nextChapter()}
              onSeek={(seconds) => lyrics.seek(seconds)}
              onRate={(rate) => lyrics.setRate(rate)}
              onSleep={(minutes) => lyrics.setSleep(minutes)}
              onSelectNarrator={(id) => lyrics.selectNarrator(id)}
              bottomChromeInset={lyricsBottomChromeInset}
            />
          )}
          {audioMode === 'drawer' && !lyrics.showsLyrics ? (
            <ReaderAudioDrawer
              open={readerAudioDrawerOpen}
              title={`${bookLabel} ${chapterLabel}`.trim()}
              titleLoading={isBookTitleLoading}
              versionLabel={versionLabel}
              versionLoading={isVersionMetaLoading}
              blocks={lyricsVerses?.blocks ?? null}
              rtl={lyricsRtl}
              book={appliedBook}
              chapter={appliedChapter}
              fontSize={fontSize}
              fontFamily={fontFamily}
              lineSpacing={lineSpacing}
              foregroundColor={foregroundColor}
              lyrics={lyrics}
              bottomChromeInset={lyricsBottomChromeInset}
              onCoveredHeight={setDrawerCoveredHeight}
            />
          ) : null}
          {showNativeToolbar && !lyrics.showsLyrics && toolbarPlacement === 'bottom' ? (
            // The drawer is shorter than this bar's bottom edge. Stay mounted so the chapter keeps its height.
            <View
              testID="reader-toolbar-bottom-host"
              style={{ paddingBottom: bottomSafeArea, opacity: readerAudioDrawerOpen ? 0 : 1 }}
              pointerEvents={readerAudioDrawerOpen ? 'none' : 'auto'}
              accessibilityElementsHidden={readerAudioDrawerOpen}
              importantForAccessibility={readerAudioDrawerOpen ? 'no-hide-descendants' : 'auto'}
              onLayout={(event) => {
                setBottomToolbarHostHeight(event.nativeEvent.layout.height)
              }}
            >
              <BibleReaderToolbar {...toolbarProps} chrome="bottom" />
            </View>
          ) : null}
          </ReaderAudioChromeContext.Provider>
        </ThemeContext.Provider>
      </View>
      {showSettingsSheet && (
        <BibleReaderSettingsSheet
          isSettingsSheetOpen={isSettingsSheetOpen}
          onClose={() => setIsSettingsSheetOpen(false)}
          theme={resolvedTheme}
        />
      )}
      {showNativeToolbar && (
        <BibleReaderSearchSheet
          isOpen={isSearchOpen}
          onClose={() => setIsSearchOpen(false)}
          versionId={resolvedVersionId}
          languageTag={versionLanguageId}
          theme={resolvedTheme}
          fetchBibleContent={context.fetchBibleContent}
          onSelectReference={(reference) => {
            setIsSearchOpen(false)
            resolvedNavigation.focusReference(reference)
          }}
        />
      )}
      {Platform.OS !== 'web' && (
        <BibleVerseActionSheet
          isOpen={verseSheetOpen}
          reference={verseSelection?.reference ?? ''}
          items={verseActionItems}
          swatches={swatches}
          onSwatchPress={handleSwatchPress}
          onActionPress={handleActionPress}
          onClose={closeVerseActions}
          onClosed={handleVerseSheetClosed}
          saveNoteCount={selectionNoteCount}
          theme={resolvedTheme}
        />
      )}
      {Platform.OS !== 'web' && (
        <BibleNoteComposer
          // Stay mounted like the verse action sheet. Mounting already-open races
          // Gorhom after the action sheet closes and the composer never appears.
          isOpen={composerOpen}
          {...sheetMode}
          draft={
            editing === null
              ? (notes.draft ?? IDLE_NOTE_DRAFT)
              : { title: editing.passage, ...editing.fields }
          }
          saving={editing === null ? notes.saving : editing.saving}
          theme={resolvedTheme}
          onChangeText={editing === null ? notes.setText : editor.setText}
          onToggleVisibility={() => {
            const current = editing === null ? notes.draft?.visibility : editing.fields.visibility
            const next = current === 'public' ? 'private' : 'public'
            if (editing === null) {
              notes.setVisibility(next)
            } else {
              editor.setVisibility(next)
            }
          }}
          onSelectColor={editing === null ? notes.setColor : editor.setColor}
          openKey={composerOpenKey}
          onDismiss={handleNoteClose}
          onSave={() => {
            if (editing !== null) {
              const noteId = editing.note.id
              void editor.save().then(() => {
                setFocusNoteId(noteId)
              })
              return
            }
            void notes.save()
          }}
          savedNotes={savedNotes}
          savedNotesLoading={chapterNotesLoading}
          savedNotesFailed={chapterNotesFailed}
          onRetrySavedNotes={() => {
            void chapterNotesState.refresh()
          }}
          savedNotesReference={savedNotesReference}
          focusNoteId={focusNoteId}
          onEditSaved={handleEditSaved}
          onDeleteSaved={handleDeleteSaved}
          deletingId={editor.deletingId}
        />
      )}
      {Platform.OS !== 'web' && (
        <SignInWithYouVersionSheet
          isOpen={renderedPrompt.kind === 'sign-in' || notes.signInPromptOpen}
          onConfirm={() => {
            if (notes.signInPromptOpen) {
              void notes.confirmSignIn()
              return
            }
            handleSignInConfirm()
          }}
          onDismiss={() => {
            if (notes.signInPromptOpen) {
              notes.cancelSignIn()
              return
            }
            handleSignInDismiss()
          }}
          theme={resolvedTheme}
        />
      )}
      {Platform.OS !== 'web' && (
        <HighlightConsentSheet
          isOpen={highlightPermissionFlow.isConfirming}
          onConfirm={highlightPermissionFlow.confirm}
          onDismiss={highlightPermissionFlow.decline}
          theme={resolvedTheme}
        />
      )}
      {showFootnoteSheet && (
        <NativeSheet
          isOpen={isFootnoteOpen}
          openKey={footnoteOpenKey}
          onClose={() => setFootnoteData(null)}
          theme={resolvedTheme}
          enableContentPanningGesture={false}
        >
          <FootnoteContent
            data={footnoteData ?? EMPTY_FOOTNOTE}
            theme={resolvedTheme}
            versionAbbreviation={versionAbbreviation}
            scriptureDirection={versionDirections.get(footnoteVersionId)}
            lineSpacing={lineSpacing}
            fontSize={fontSize}
          />
        </NativeSheet>
      )}
      {showPickerSheet && (
        <BibleChapterPickerSheet
          isOpen={isPickerOpen}
          onClose={() => setIsPickerOpen(false)}
          book={appliedBook}
          chapter={appliedChapter}
          versionId={appliedVersionId}
          theme={resolvedTheme}
          onSelect={async (data) => {
            applyReaderLocation({
              book: data.book,
              chapter: data.chapter,
              versionId: data.versionId,
            })
          }}
        />
      )}
      {showVersionPickerSheet && (
        <BibleVersionPickerSheet
          isOpen={isVersionPickerOpen}
          onClose={() => setIsVersionPickerOpen(false)}
          versionId={appliedVersionId}
          theme={resolvedTheme}
          onSelect={async (newVersionId) => {
            setVersionId(newVersionId)
          }}
        />
      )}
    </>
  )
}

const styles = StyleSheet.create({
  // Keep the toolbar's zIndex above the chapter without lifting it above portaled sheets.
  readerHost: { flex: 1, isolation: 'isolate' },
  lyricsHost: { flex: 1, overflow: 'visible' },
  readerNativeHost: { flex: 1 },
  lyricsNativeHost: { flex: 1, overflow: 'hidden' },
})
