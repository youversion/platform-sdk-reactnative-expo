import { mixSrgb } from '@youversion/platform-react-native-expo-core'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

import { useSdkTranslation } from '../i18n/use-sdk-translation'
import {
  SHEET_FOREGROUND,
  SHEET_INVERSE_FOREGROUND,
  SHEET_MUTED_BACKGROUND,
  SHEET_STROKE,
  SHEET_SURFACE,
} from '../lib/native-sheet-theme'
import type { Theme } from '../lib/resolve-theme'
import { swatchTrayFadeGates, type SwatchTrayMetrics } from '../lib/verse-action-fade-gates'
import { highlightColorNameKey, type VerseActionSwatch } from '../lib/verse-action-swatches'
import type { ResolvedVerseAction } from '../lib/verse-actions'
import { getImpl, registerDefault } from './component-impls'
import { BookmarkIcon, CheckIcon, CopyIcon, ShareIcon } from './icons'
import { NativeSheet } from './native-sheet'

/**
 * Light identity. Dark `p = 0.20` against {@link SHEET_SURFACE}, same mix as
 * web YPE-5058. Not a second dark, and not the tray muted fill.
 */
const HIGHLIGHT_MIX_P = { light: 1, dark: 0.2 } satisfies Record<Theme, number>

/**
 * Row metrics. The swatch tray and the action tiles share one row height, and
 * the tiles set it. The row is `alignItems: 'stretch'`, so only the tile (icon
 * over label) is measured. `ROW_HEIGHT` records that height, so the sizes
 * derived from it stay in sync when the tile's contents change.
 */
const ACTION_ICON_SIZE = 20
const ACTION_LABEL_LINE_HEIGHT = 16
const ACTION_LABEL_GAP = 2
const ACTION_PADDING_VERTICAL = 9
const ROW_HEIGHT =
  ACTION_PADDING_VERTICAL * 2 + ACTION_ICON_SIZE + ACTION_LABEL_GAP + ACTION_LABEL_LINE_HEIGHT

/** A swatch is about half the tray's height, and the tray is a rounded rect (~14% radius), not a pill. */
const SWATCH_SIZE = Math.round(ROW_HEIGHT / 2)
const CORNER_RADIUS = Math.round(ROW_HEIGHT * 0.14)
const CHECK_ICON_SIZE = 18

/**
 * Width of the gradient mask at each end of the action row, so clipped items
 * fade instead of being hard-cut. One swatch wide.
 */
const FADE_WIDTH = SWATCH_SIZE

/** Minimum spacing between swatches once the row has no slack left for `space-evenly`. */
const SWATCH_GAP = 8

/**
 * Vertical travel, in points, before the sheet's pan gesture may take over.
 *
 * Without it the action row does not scroll on Android at all. Gorhom's pan has no
 * activation criteria by default, so RNGH falls back to a direction-agnostic
 * touch slop and the sheet claims a sideways drag — which cancels the touch
 * stream in the `ScrollView` underneath it. The trailing fade still rendered, so
 * the row knew items were hidden; they were simply unreachable. Overflow is
 * routine here (seven swatches the moment a selection spans two colors), which
 * made that a common case, not an edge one.
 *
 * A vertical-only threshold is the fix that keeps both halves. Turning the
 * content pan off also scrolls the row, but takes swipe-down with it — and this
 * is the one sheet with no backdrop, so swipe-down is its only exit that does
 * not require acting on the sheet. Verified on device: with content panning off,
 * neither a pan nor a fling on the grabber closed it.
 *
 * 10 sits just above Android's ~8dp touch slop, so a horizontal drag reliably
 * reaches the row first, while a swipe-down clears it in its opening points.
 */
const PAN_ACTIVE_OFFSET_Y: [number, number] = [-10, 10]

/** Save's note-count badge. A circle until the count needs two digits, then a pill. */
const BADGE_SIZE = 16
/** Highest count shown as a number; past it the badge reads `99+`. */
const BADGE_MAX = 99

// TODO: Replace with shared localization keys once platform-localization adds them.
function noteCountLabel(count: number): string {
  return count === 1 ? '1 note' : `${count} notes`
}

/** Stored hex mixed against {@link SHEET_SURFACE}. Input is 6-char hex, no `#`. */
function swatchFillHex(stored: string, theme: Theme): string {
  try {
    return `#${mixSrgb(stored, SHEET_SURFACE[theme], HIGHLIGHT_MIX_P[theme])}`
  } catch {
    // Same silent degrade as the old hexToRgba path: a bad hex must not crash
    // the sheet. The builder already drops invalid hex; this is the last gate.
    return SHEET_SURFACE[theme]
  }
}

export type BibleVerseActionSheetProps = {
  isOpen: boolean
  /** Localized display reference for the selection, e.g. `Hebrews 11:4`. */
  reference: string
  /** The row, in display order. `lib/verse-actions.ts` resolves it from the host's list. */
  items: readonly ResolvedVerseAction[]
  swatches: VerseActionSwatch[]
  onSwatchPress: (swatch: VerseActionSwatch) => void
  onActionPress: (item: VerseActionTile) => void
  /** Swipe-down, or displacement by another sheet. Both are a cancel. */
  onClose: () => void
  /** After the native sheet finishes dismissing. Custom actions wait here. */
  onClosed?: () => void
  /**
   * Saved notes on the selected verses. Above zero, Save carries a badge with
   * the count. The reader counts a note across several selected verses once.
   */
  saveNoteCount?: number
  theme: Theme
}

/** Every row item except the swatch tray. */
export type VerseActionTile = Exclude<ResolvedVerseAction, { kind: 'swatches' }>

/**
 * The verse action sheet raised over a verse selection: the reference label,
 * then one horizontally scrolling row of actions in the host's order.
 *
 * Presentational only. `lib/verse-action-swatches.ts` decides which swatches to
 * show and `lib/verse-actions.ts` the row. Acting on a press, which means
 * writing the highlight and clearing the selection, is the reader's job.
 */
function BibleVerseActionSheetImpl({
  isOpen,
  reference,
  items,
  swatches,
  onSwatchPress,
  onActionPress,
  onClose,
  onClosed,
  saveNoteCount = 0,
  theme,
}: BibleVerseActionSheetProps) {
  const { t } = useSdkTranslation()
  const hasSwatches = items.some((item) => item.kind === 'swatches') && swatches.length > 0

  // Palette swatches name their color. A non-palette hex has no localized
  // name, so it keeps the generic label.
  const swatchLabel = (swatch: VerseActionSwatch): string => {
    const nameKey = highlightColorNameKey(swatch.color)
    if (nameKey === undefined) {
      return swatch.state === 'remove' ? t('clearHighlightAriaLabel') : t('applyHighlightAriaLabel')
    }
    const color = t(nameKey)
    return swatch.state === 'remove'
      ? t('removeHighlightAriaLabel', { color })
      : t('addHighlightAriaLabel', { color })
  }

  // Each edge shows its fade only while items are hidden under it. The gates
  // (`lib/verse-action-fade-gates.ts`) use remaining distance on the trailing
  // edge and distance already scrolled on the leading, not raw overflow, so a
  // fade retires at the end it guards.
  //
  // Layout and offset stay in a ref. React state holds only the two booleans
  // the fades mount on, so a drag does not re-render the sheet every frame.
  const metricsRef = useRef<SwatchTrayMetrics>({
    trayWidth: 0,
    contentWidth: 0,
    scrollX: 0,
  })
  const [hasScrolledPast, setHasScrolledPast] = useState(false)
  const [hasMoreToScroll, setHasMoreToScroll] = useState(false)
  const rowScrollRef = useRef<ScrollView>(null)

  const syncFadeGates = () => {
    const next = swatchTrayFadeGates(metricsRef.current)
    setHasScrolledPast(next.hasScrolledPast)
    setHasMoreToScroll(next.hasMoreToScroll)
  }

  useEffect(() => {
    if (!isOpen) return
    rowScrollRef.current?.scrollTo({ x: 0, animated: false })
    // `scrollTo` with `animated: false` does not emit `onScroll`; resync fades.
    metricsRef.current.scrollX = 0
    syncFadeGates()
  }, [isOpen])

  const tileStyle = [
    styles.action,
    { backgroundColor: SHEET_MUTED_BACKGROUND[theme] },
    // With no tray to take the slack, the tiles share it.
    !hasSwatches && styles.actionFill,
  ]

  const renderTile = (item: VerseActionTile) => {
    const foreground = SHEET_FOREGROUND[theme]
    let key: string
    let testID: string
    let label: string
    let accessibilityLabel: string | undefined
    let icon: ReactNode
    if (item.kind === 'custom') {
      const Icon = item.action.icon
      key = `custom-${item.action.id}`
      testID = `bible-verse-action-custom-${item.action.id}`
      label = item.action.label
      icon = <Icon color={foreground} size={ACTION_ICON_SIZE} />
    } else if (item.kind === 'save') {
      key = 'save'
      testID = 'bible-verse-action-save'
      label = t('notesSave')
      icon = <BookmarkIcon color={foreground} size={ACTION_ICON_SIZE} />
      if (saveNoteCount > 0) {
        accessibilityLabel = `${label}, ${noteCountLabel(saveNoteCount)}`
        icon = (
          <View style={styles.actionIconWrap}>
            {icon}
            <NoteCountBadge count={saveNoteCount} theme={theme} />
          </View>
        )
      }
    } else if (item.kind === 'copy') {
      key = 'copy'
      testID = 'bible-verse-action-copy'
      label = t('copy')
      icon = <CopyIcon color={foreground} size={ACTION_ICON_SIZE} />
    } else {
      key = 'share'
      testID = 'bible-verse-action-share'
      label = t('share')
      icon = <ShareIcon color={foreground} size={ACTION_ICON_SIZE} />
    }
    return (
      <Pressable
        key={key}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        onPress={() => onActionPress(item)}
        style={tileStyle}
      >
        {icon}
        <Text style={[styles.actionLabel, { color: foreground }]}>{label}</Text>
      </Pressable>
    )
  }

  const renderTray = () => (
    <View
      key="swatches"
      testID="bible-verse-action-swatches"
      style={[styles.swatchTray, { backgroundColor: SHEET_MUTED_BACKGROUND[theme] }]}
    >
      {swatches.map((swatch) => (
        <Pressable
          key={`${swatch.color}-${swatch.state}`}
          testID={`bible-verse-action-swatch-${swatch.state}-${swatch.color}`}
          accessibilityRole="button"
          accessibilityLabel={swatchLabel(swatch)}
          onPress={() => onSwatchPress(swatch)}
          style={[
            styles.swatch,
            {
              backgroundColor: swatchFillHex(swatch.color, theme),
              borderColor: SHEET_STROKE[theme],
            },
          ]}
        >
          {/*
           * The check takes the on-surface foreground, not a contrast pick
           * against the fill. Light paints the stored hex; dark mixes it at
           * 20% over the sheet surface. White reads on both.
           */}
          {swatch.state === 'remove' && (
            <CheckIcon color={SHEET_FOREGROUND[theme]} size={CHECK_ICON_SIZE} />
          )}
        </Pressable>
      ))}
    </View>
  )

  return (
    // Non-modal: the user is still building the selection, so the passage behind
    // stays bright and tappable. A backdrop would take the tap that extends the
    // selection. The exits are swipe-down, deselection, and the sheet's own
    // buttons.
    //
    // `panActiveOffsetY` keeps the action row scrollable without giving any of
    // that up: the sheet's pan needs vertical intent, so a sideways drag belongs
    // to the row. See PAN_ACTIVE_OFFSET_Y.
    <NativeSheet
      isOpen={isOpen}
      onClose={onClose}
      onClosed={onClosed}
      theme={theme}
      modal={false}
      panActiveOffsetY={PAN_ACTIVE_OFFSET_Y}
    >
      <View testID="bible-verse-action-sheet" style={styles.container}>
        <Text
          testID="bible-verse-action-reference"
          style={[styles.reference, { color: SHEET_FOREGROUND[theme] }]}
        >
          {reference}
        </Text>

        {/*
         * One scrolling row, like Swift's drawer. The tray is a plain row inside
         * it, not a second horizontal scroll, so nothing nests.
         */}
        <View style={styles.rowWindow}>
          <ScrollView
            ref={rowScrollRef}
            testID="bible-verse-action-row-scroll"
            horizontal
            showsHorizontalScrollIndicator={false}
            onLayout={(event) => {
              metricsRef.current.trayWidth = event.nativeEvent.layout.width
              syncFadeGates()
            }}
            onContentSizeChange={(width) => {
              metricsRef.current.contentWidth = width
              syncFadeGates()
            }}
            onScroll={(event) => {
              metricsRef.current.scrollX = event.nativeEvent.contentOffset.x
              syncFadeGates()
            }}
            scrollEventThrottle={16}
            contentContainerStyle={styles.row}
          >
            {items.map((item) =>
              item.kind === 'swatches' ? (hasSwatches ? renderTray() : null) : renderTile(item),
            )}
          </ScrollView>

          {hasScrolledPast && <RowFade edge="leading" theme={theme} />}
          {hasMoreToScroll && <RowFade edge="trailing" theme={theme} />}
        </View>
      </View>
    </NativeSheet>
  )
}

registerDefault('BibleVerseActionSheet', BibleVerseActionSheetImpl)

export function BibleVerseActionSheet(props: BibleVerseActionSheetProps): ReactNode {
  const Impl = getImpl('BibleVerseActionSheet')
  return <Impl {...props} />
}

/**
 * The count on Save's bookmark, pinned to the icon's top-trailing corner. It
 * takes the solid-button pair (foreground fill, surface label) and a ring in the
 * tile's own fill, so it reads apart from the icon it overlaps.
 */
function NoteCountBadge({ count, theme }: { count: number; theme: Theme }) {
  return (
    <View
      testID="bible-verse-action-save-badge"
      // Save's label already speaks the count.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[
        styles.badge,
        {
          backgroundColor: SHEET_FOREGROUND[theme],
          borderColor: SHEET_MUTED_BACKGROUND[theme],
        },
      ]}
    >
      <Text
        allowFontScaling={false}
        style={[styles.badgeLabel, { color: SHEET_INVERSE_FOREGROUND[theme] }]}
      >
        {count > BADGE_MAX ? `${BADGE_MAX}+` : count}
      </Text>
    </View>
  )
}

/**
 * One end of the action row, fading the scrolling strip into the sheet surface.
 * It is opaque at the sheet's outer edge and transparent where the items are
 * legible.
 *
 * Both edges share one `x1 → x2` direction and swap only the stop opacities, so
 * they cannot drift apart. `theme` is in the gradient id because both fades can
 * be on screen at once, and SVG defs share one id namespace.
 */
function RowFade({ edge, theme }: { edge: 'leading' | 'trailing'; theme: Theme }) {
  const isLeading = edge === 'leading'
  const gradientId = `yv-verse-action-fade-${edge}-${theme}`

  return (
    <View
      testID={`bible-verse-action-row-fade-${edge}`}
      // Sits over the scrolling row but must never take its taps. The item
      // under the fade is still a live target.
      pointerEvents="none"
      style={[styles.rowFade, isLeading ? styles.rowFadeLeading : styles.rowFadeTrailing]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={SHEET_SURFACE[theme]} stopOpacity={isLeading ? 1 : 0} />
            <Stop offset="1" stopColor={SHEET_SURFACE[theme]} stopOpacity={isLeading ? 0 : 1} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradientId})`} />
      </Svg>
    </View>
  )
}

/** The sheet's side padding. The row bleeds through it so scrolled items reach the edge. */
const SHEET_PADDING_HORIZONTAL = 20

const styles = StyleSheet.create({
  container: {
    gap: 12,
    paddingHorizontal: SHEET_PADDING_HORIZONTAL,
    paddingTop: 8,
    paddingBottom: 16,
  },
  reference: {
    fontSize: 16,
    fontWeight: '600',
  },
  /** Full sheet width, so the fades sit on the sheet's own edges. */
  rowWindow: {
    marginHorizontal: -SHEET_PADDING_HORIZONTAL,
  },
  /**
   * `flexGrow: 1` stretches the row to the window, so the tray (or, without
   * one, the tiles) takes the slack when everything fits. Past that the row
   * scrolls. `stretch` gives every item the tile's height.
   */
  row: {
    alignItems: 'stretch',
    flexDirection: 'row',
    flexGrow: 1,
    gap: 8,
    paddingHorizontal: SHEET_PADDING_HORIZONTAL,
  },
  /** A plain row of swatches. `flexGrow: 1` takes the row's slack; `space-evenly` spreads them. */
  swatchTray: {
    alignItems: 'center',
    borderRadius: CORNER_RADIUS,
    flexDirection: 'row',
    flexGrow: 1,
    gap: SWATCH_GAP,
    justifyContent: 'space-evenly',
    paddingHorizontal: 6,
  },
  rowFade: {
    bottom: 0,
    position: 'absolute',
    top: 0,
    width: FADE_WIDTH,
  },
  rowFadeLeading: {
    left: 0,
  },
  rowFadeTrailing: {
    right: 0,
  },
  swatch: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    height: SWATCH_SIZE,
    justifyContent: 'center',
    width: SWATCH_SIZE,
  },
  /** Compact, roughly square. The tray takes the slack. */
  action: {
    alignItems: 'center',
    borderRadius: CORNER_RADIUS,
    gap: ACTION_LABEL_GAP,
    justifyContent: 'center',
    overflow: 'visible',
    paddingHorizontal: 14,
    paddingVertical: ACTION_PADDING_VERTICAL,
  },
  /** Badge hangs past the bookmark bounds; Android clips unless overflow is visible. */
  actionIconWrap: {
    overflow: 'visible',
  },
  /** Tiles share the slack when the tray is omitted. */
  actionFill: {
    flexGrow: 1,
  },
  /** Hangs off the icon's top-trailing corner, so the tile keeps its size. */
  badge: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 2,
    end: -BADGE_SIZE / 2 - 2,
    height: BADGE_SIZE + 4,
    justifyContent: 'center',
    minWidth: BADGE_SIZE + 4,
    paddingHorizontal: 3,
    position: 'absolute',
    top: -BADGE_SIZE / 2,
  },
  badgeLabel: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
    lineHeight: 13,
  },
  actionLabel: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: ACTION_LABEL_LINE_HEIGHT,
  },
})
