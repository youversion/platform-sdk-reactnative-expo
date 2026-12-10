import type { FootnoteData } from '../types/bible-ui-types'
import { useMemo, type ReactNode } from 'react'
import {
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
  type TextStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Text } from '../components/ui'
import { ThemeContext, useTokens } from '../hooks'
import { footnoteMarker } from '../lib/footnote-html'
import { READER_LINE_SPACING } from '../stores/types/reader-line-spacing'
import { sansFace, type FontFace } from '../theme/fonts'
import { useSerifFace, type SerifFaceFor } from '../theme/use-fonts'
import { directionMark } from './scripture/direction-mark'
import { isRtlRuns, parseNoteHtml, type NoteRun } from './scripture/parse-passage'
import type { TextDirection } from './scripture/use-version-directions'
import { smallCaps } from './scripture/passage'
import { LABEL_SCALE, lineMultiple, resolveChars } from './scripture/styles'

type FootnoteContentProps = {
  data: FootnoteData
  theme?: 'light' | 'dark'
  /** Appended to the heading, as Swift's `displayTitle(for:)` does. */
  versionAbbreviation?: string
  scriptureDirection?: TextDirection
  /** The reader's line spacing, so the sheet keeps its leading. */
  lineSpacing?: number
  /** Passage size from the host. Omitted hosts keep Swift's 16pt sheet. */
  fontSize?: number
}

const DEFAULT_FONT_SIZE = 16
// YouVersionFonts.labelSmall: system 11 medium.
const LABEL_FONT_SIZE = 11
const SUP_RAISE_EM = 0.5
// Gorhom's default handle. NativeSheet draws the bottom safe area under the
// content, so this height plus both insets is the space the sheet cannot use.
const SHEET_HANDLE_HEIGHT = 24

export default function FootnoteContent({
  data,
  theme = 'light',
  versionAbbreviation,
  scriptureDirection,
  lineSpacing = READER_LINE_SPACING.DEFAULT,
  fontSize = DEFAULT_FONT_SIZE,
}: FootnoteContentProps): ReactNode {
  return (
    <ThemeContext.Provider value={theme}>
      <FootnoteBody
        data={data}
        versionAbbreviation={versionAbbreviation}
        direction={scriptureDirection}
        fontSize={fontSize}
        lineHeight={fontSize * lineMultiple(lineSpacing)}
      />
    </ThemeContext.Provider>
  )
}

function FootnoteBody({
  data,
  versionAbbreviation,
  direction,
  fontSize,
  lineHeight,
}: {
  data: FootnoteData
  versionAbbreviation: string | undefined
  direction: TextDirection | undefined
  fontSize: number
  lineHeight: number
}): ReactNode {
  const tokens = useTokens()
  const serifFaceFor = useSerifFace()
  const { height: windowHeight } = useWindowDimensions()
  const { top, bottom } = useSafeAreaInsets()
  const topGap = Math.max(top, Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0)
  const maxHeight = Math.max(0, windowHeight - topGap - bottom - SHEET_HANDLE_HEIGHT)
  const showVerse = data.verseHtml.length > 0
  let heading = data.verseNum
  if (data.reference) {
    heading = `${data.reference}:${data.verseNum}`
  }
  if (versionAbbreviation) {
    heading = `${heading} ${versionAbbreviation}`
  }
  const verseParagraphs = useMemo(() => parseNoteHtml(data.verseHtml), [data.verseHtml])
  const noteParagraphs = useMemo(() => data.notes.map(parseNoteHtml), [data.notes])
  // The reader passes the version's direction. Without it, the text votes.
  const rtl = useMemo(() => {
    if (direction !== undefined) {
      return direction === 'rtl'
    }
    const paragraphs = verseParagraphs.length > 0 ? verseParagraphs : noteParagraphs.flat()
    return isRtlRuns(paragraphs.flat().map((run) => run.text))
  }, [direction, verseParagraphs, noteParagraphs])
  const foreground = tokens.foreground
  const muted = tokens.mutedForeground
  // textAlign is start-relative under RTL; see ADR 0023.
  const flow: TextStyle = { textAlign: 'left', writingDirection: rtl ? 'rtl' : 'ltr' }
  const mark = directionMark(rtl)

  return (
    <ScrollView
      testID="footnote-content"
      nestedScrollEnabled
      style={{ maxHeight, direction: rtl ? 'rtl' : 'ltr' }}
      contentContainerStyle={styles.body}
    >
      {showVerse ? (
        <View>
          <Text
            allowFontScaling={false}
            testID="footnote-reference"
            style={[
              sansFace(tokens.fontFamily.sans, 700),
              tokens.typography.base,
              { color: foreground },
              flow,
            ]}
          >
            {`${mark}${heading}`}
          </Text>
          <View testID="footnote-verse" style={styles.verse}>
            {verseParagraphs.map((runs, index) => (
              <ParagraphText
                key={index}
                runs={runs}
                faceFor={serifFaceFor}
                fontSize={fontSize}
                lineHeight={lineHeight}
                color={foreground}
                wordsOfJesus={tokens.wj}
                muted={muted}
                flow={flow}
                mark={mark}
              />
            ))}
          </View>
        </View>
      ) : null}
      <View
        testID="footnote-notes"
        style={showVerse ? [styles.notes, { borderTopColor: tokens.border }] : undefined}
      >
        {data.notes.map((note, index) => {
          const marker = footnoteMarker(index)
          const label = `${marker}.`
          return (
            <View
              key={marker}
              testID={`footnote-note-${marker}`}
              style={[styles.note, { borderBottomColor: tokens.border }]}
            >
              <Text
                allowFontScaling={false}
                style={[
                  sansFace(tokens.fontFamily.sans, 500),
                  { color: foreground, fontSize: LABEL_FONT_SIZE, lineHeight },
                ]}
              >
                {label}
              </Text>
              <View style={styles.noteCopy}>
                {(noteParagraphs[index] ?? []).map((runs, paragraphIndex) => (
                  <ParagraphText
                    key={paragraphIndex}
                    runs={runs}
                    faceFor={serifFaceFor}
                    fontSize={fontSize}
                    lineHeight={lineHeight}
                    color={foreground}
                    wordsOfJesus={foreground}
                    muted={muted}
                    flow={flow}
                    mark={mark}
                  />
                ))}
              </View>
            </View>
          )
        })}
      </View>
    </ScrollView>
  )
}

function ParagraphText({
  runs,
  faceFor,
  fontSize,
  lineHeight,
  color,
  wordsOfJesus,
  muted,
  flow,
  mark,
}: {
  runs: readonly NoteRun[]
  faceFor: SerifFaceFor
  fontSize: number
  lineHeight: number
  color: string
  wordsOfJesus: string
  muted: string
  flow: TextStyle
  mark: string
}): ReactNode {
  return (
    <Text
      allowFontScaling={false}
      style={[faceFor(400), { color, fontSize, lineHeight, overflow: 'visible' }, flow]}
    >
      {mark}
      {runs.map((run, index) => {
        const chars = resolveChars(run.classes)
        const face = faceFor(chars.weight ?? 400, slantOf(chars.italic ?? false))
        if (chars.raised) {
          return (
            <Superscript
              key={index}
              text={run.text}
              face={face}
              size={Math.round(fontSize * LABEL_SCALE)}
              color={muted}
            />
          )
        }
        const size = fontSize * (chars.scale ?? 1)
        return (
          <Text
            key={index}
            allowFontScaling={false}
            style={{
              ...face,
              color: chars.wordsOfJesus ? wordsOfJesus : color,
              fontSize: size,
              lineHeight,
            }}
          >
            {chars.smallCaps ? smallCaps(run.text, size) : run.text}
          </Text>
        )
      })}
    </Text>
  )
}

function Superscript({
  text,
  face,
  size,
  color,
}: {
  text: string
  face: ReturnType<SerifFaceFor>
  size: number
  color: string
}): ReactNode {
  // A nested Text shares the line, so a shift on it never leaves the baseline.
  // An inline view is positioned with its bottom on that baseline, and a shift on the view raises the letter.
  return (
    <View
      testID="footnote-superscript"
      style={{ transform: [{ translateY: -Math.round(size * SUP_RAISE_EM) }], overflow: 'visible' }}
    >
      <Text allowFontScaling={false} style={{ ...face, color, fontSize: size, lineHeight: size }}>
        {text}
      </Text>
    </View>
  )
}

function slantOf(italic: boolean): FontFace['style'] {
  return italic ? 'italic' : 'normal'
}

const styles = StyleSheet.create({
  // NativeSheet pads 8; Swift's sheet text sits 24 in.
  body: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 16,
  },
  verse: {
    marginTop: 16,
  },
  notes: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  noteCopy: {
    flex: 1,
  },
})
