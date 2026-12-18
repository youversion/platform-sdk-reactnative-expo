/**
 * Guards the public API surface of the UI package, the way
 * `packages/core/src/highlights/__tests__/exports.test.ts` guards core's. The
 * nine components plus `BibleReaderNavigation`, `createBibleReaderNavigation`,
 * `useChapterNotes`, `useSignOutGuard`, `getTokens`, and `useTokens` are the supported surface;
 * the sheets the SDK wires for itself stay off the package namespace,
 * so a consumer cannot couple to them and an accidental re-export from
 * `index.ts` reds the suite.
 *
 * The namespace is inspected, plus `theme: 'system'` on the card and verse
 * props. Nothing renders, so the DOM components the native wrappers import
 * stay unmocked. Importing them is safe. Mounting them is what the layer-3
 * convention forbids.
 */
import * as ui from '../index'
import type {
  AudioBiblePassage,
  AudioBibleSelection,
  BibleCardAudioPlaybackOptions,
  BibleCardProps,
  BibleReaderBuiltInVerseAction,
  BibleReaderCustomVerseAction,
  BibleReaderVerseAction,
  BibleReaderVerseRange,
  VerseIndicatorStyle,
  VerseIndicatorStyleResolver,
  VerseIndicatorTarget,
  VerseOfTheDayProps,
} from '../index'

const PUBLIC_COMPONENTS = [
  'BibleCard',
  'BibleCardAudioPlaybackScope',
  'BibleChapterPicker',
  'BibleChapterPickerSheet',
  'BibleReader',
  'BibleReaderSettingsSheet',
  'BibleTextView',
  'BibleVersionPickerSheet',
  'VerseOfTheDay',
  'YouVersionAuthButton',
  'YouVersionProvider',
] as const

describe('package exports', () => {
  // Named one by one rather than looped over `PUBLIC_COMPONENTS`: a computed
  // read off the namespace is something neither ESLint nor tsc can check, so
  // the loop would pass on a name no longer exported.
  it('exposes the public components, reader navigation, the sign-out guard, getTokens, and useTokens', () => {
    expect(ui.BibleCard).toEqual(expect.any(Function))
    expect(ui.BibleCardAudioPlaybackScope).toEqual(expect.any(Function))
    expect(ui.BibleChapterPicker).toEqual(expect.any(Function))
    expect(ui.BibleChapterPickerSheet).toEqual(expect.any(Function))
    expect(ui.BibleReader).toEqual(expect.any(Function))
    expect(ui.BibleReaderSettingsSheet).toEqual(expect.any(Function))
    expect(ui.BibleTextView).toEqual(expect.any(Function))
    expect(ui.BibleVersionPickerSheet).toEqual(expect.any(Function))
    expect(ui.VerseOfTheDay).toEqual(expect.any(Function))
    expect(ui.YouVersionAuthButton).toEqual(expect.any(Function))
    expect(ui.YouVersionProvider).toEqual(expect.any(Function))
    expect(ui.BibleReaderNavigation).toEqual(expect.any(Function))
    expect(ui.createBibleReaderNavigation).toEqual(expect.any(Function))
    expect(ui.useChapterNotes).toEqual(expect.any(Function))
    expect(ui.useSignOutGuard).toEqual(expect.any(Function))
    expect(ui.getTokens).toEqual(expect.any(Function))
    expect(ui.useTokens).toEqual(expect.any(Function))
  })

  it('keeps the SDK-owned sheets internal', () => {
    const names = Object.keys(ui)
    expect(names).not.toContain('BibleVerseActionSheet')
    expect(names).not.toContain('HighlightConsentSheet')
    expect(names).not.toContain('SignInWithYouVersionSheet')
    expect(names).not.toContain('NativeSheet')
    expect(names).not.toContain('NativeSheetProvider')
    expect(names).not.toContain('PromptSheetButton')
    expect(names).not.toContain('PromptSheetParagraph')
    expect(names).not.toContain('useVerseOfTheDayPassageId')
    expect(names).not.toContain('getVerseOfTheDayPassageId')
    expect(names).not.toContain('getDayOfYear')
    expect(names).not.toContain('useConsumedNavigationRequest')
    expect(names).not.toContain('useVerseOfTheDayShareSource')
    expect(names).not.toContain('getVerseOfTheDayShareSource')
    expect(names).not.toContain('Tabs')
    expect(names).not.toContain('Accordion')
    expect(names).not.toContain('Popover')
    expect(names).not.toContain('Button')
    expect(names).not.toContain('Text')
    expect(names).not.toContain('Card')
    expect(names).not.toContain('PersonIcon')
    expect(names).not.toContain('BibleReaderToolbar')
    expect(names).not.toContain('BibleReaderNavButtons')
    expect(names).not.toContain('BibleReaderSearchSheet')
    expect(names).not.toContain('useBibleVersionAbbreviation')
    expect(names).not.toContain('useBibleBookTitle')
    expect(names).not.toContain('BibleTextViewNative')
    expect(names).not.toContain('Passage')
    expect(names).not.toContain('usePassage')
  })

  it('exports verse action and indicator types', () => {
    const builtIn = 'copy' satisfies BibleReaderBuiltInVerseAction
    const range = {
      versionId: 1,
      book: 'JHN',
      chapter: '3',
      verseStart: 16,
      verseEnd: 16,
      passageId: 'JHN.3.16',
    } satisfies BibleReaderVerseRange
    const custom = {
      id: 'save',
      label: 'Save',
      icon: () => null,
      onPress: () => undefined,
    } satisfies BibleReaderCustomVerseAction
    const fromBuiltIn = builtIn satisfies BibleReaderVerseAction
    const fromCustom = custom satisfies BibleReaderVerseAction
    const target = {
      versionId: 1,
      book: 'JHN',
      chapter: '3',
      verse: 16,
      passageId: 'JHN.3.16',
    } satisfies VerseIndicatorTarget
    const style = { backgroundColor: '#3366ff' } satisfies VerseIndicatorStyle
    const resolve = ((indicatorTarget: VerseIndicatorTarget) =>
      indicatorTarget.verse === target.verse ? style : null) satisfies VerseIndicatorStyleResolver

    expect(fromBuiltIn).toBe('copy')
    expect(fromCustom.id).toBe('save')
    expect(range.passageId).toBe('JHN.3.16')
    expect(resolve(target)?.backgroundColor).toBe('#3366ff')
  })

  it('exports BibleCard audio types', () => {
    const passage = {
      reference: 'JHN.1.1',
      versionId: 111,
      bookId: 'JHN',
      chapter: 1,
      verseStart: 1,
      verseEnd: 1,
    } satisfies AudioBiblePassage
    const options = {
      buttonBackgroundColor: '#008080',
      onPlaybackStart: () => undefined,
    } satisfies BibleCardAudioPlaybackOptions
    const selection = ((_, recordings) => recordings) satisfies AudioBibleSelection
    expect(passage.bookId).toBe('JHN')
    expect(options.buttonBackgroundColor).toBe('#008080')
    expect(selection(passage, [])).toEqual([])
  })

  it('accepts theme system on BibleCard and VerseOfTheDay', () => {
    const card = { reference: 'JHN.3.16', theme: 'system' } satisfies BibleCardProps
    const verse = { theme: 'system' } satisfies VerseOfTheDayProps
    expect(card.theme).toBe('system')
    expect(verse.theme).toBe('system')
  })

  it('exports nothing beyond the pinned list', () => {
    expect(Object.keys(ui).sort()).toEqual(
      [
        ...PUBLIC_COMPONENTS,
        'BibleReaderNavigation',
        'createBibleReaderNavigation',
        'getTokens',
        'useChapterNotes',
        'useSignOutGuard',
        'useTokens',
      ].sort(),
    )
  })
})
