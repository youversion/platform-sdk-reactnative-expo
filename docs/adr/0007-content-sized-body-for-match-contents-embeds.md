# Content-sized body for matchContents embeds

> **Status.** Retired for scripture (YPE-7105). `dom/bible-text-view.tsx` and `ContentSizedBody` (`content-sized-body.tsx`) are deleted. `BibleReader`, `BibleTextView`, `BibleCard`, and `VerseOfTheDay` draw native text and do not render that style tag. `withEmbedDomDefaults` in `packages/ui/src/lib/embed-dom-props.ts` remains for YPE-6583. The decision below records the DOM sizing approach.

Expo DOM Components' `dom={{ matchContents: true }}` injects a `ResizeObserver` on `document.body` and applies the reported `{width, height}` to the WebView container. Expo's DOM HTML template, however, pins `html, body { height: 100% }` and `#root { height: 100% }`, so the body always measures the WebView's own frame — never the content. That makes `matchContents` circular: the frame height is reported back as the frame height.

This stayed invisible while embeds sat in `flex: 1` screen containers — the WebView stretched to the full screen, the body reported the full screen, and the card simply painted top-aligned inside a viewport-sized box. Any layout that stops stretching the WebView (a content-sized wrapper, `alignItems: 'center'` on the parent) collapses the frame toward zero, the body reports the collapsed size, and the embed disappears.

## Decision

Embed components that sized to their content — `BibleCard`, `VerseOfTheDay`, and standalone `BibleTextView` — rendered a `ContentSizedBody` style override (`packages/ui/src/lib/content-sized-body.tsx`) inside their DOM wrappers: `html, body, #root { height: auto }`. That module is deleted. Rendered inside `#root`, it followed the template's `#expo-reset` stylesheet in document order and won the cascade at equal specificity. The body then grew with content and `matchContents` measured real content height, including async re-measures as data loads.

Sheet-hosted DOM footnotes used to keep the template's full-height body. Footnote sheets are native text now. Their sizing contract is owned by the **Native Sheet** host and `@gorhom/bottom-sheet` dynamic sizing, and is covered by ADR 0006.

## Embed containerStyle defaults

A second trap lives on the native side: `react-native-webview` hardcodes `flex: 1` on its container `View`, and Expo appends the matched `{width, height}` plus `dom.containerStyle` after it. In Yoga, a set `flex: 1` resolves an `auto` flex-basis to `0`, and a resolved flex-basis makes Yoga ignore the explicit `height` — so the measured height is silently discarded whenever the parent does not hand the WebView flex space. `flexBasis: 'auto'` does **not** neutralize this; only overriding the `flex` key itself does.

The native embed wrappers own this contract so consumers can drop the components into any layout without `dom` boilerplate. `withEmbedDomDefaults` (`packages/ui/src/lib/embed-dom-props.ts`) defaults the `dom` prop to:

```tsx
{
  matchContents: true,
  containerStyle: { flex: 0, width: '100%' },
  scrollEnabled: false,
  bounces: false,
  overScrollMode: 'never',
  showsVerticalScrollIndicator: false,
  showsHorizontalScrollIndicator: false,
}
```

Footnote sheets are native text and do not take a `dom` prop.

`flex: 0` lets the matched height win; `width: '100%'` keeps the DOM viewport width determinate (and overrides the matched width, which is what an embed filling its wrapper wants). A zero-height WKWebView still loads and reports its first measurement on iOS, so no placeholder `minHeight` is required. A content-sized embed has nothing to scroll, so scrolling, the iOS rubber-band bounce, and the Android overscroll glow are disabled by default alongside `matchContents`. Native scroll indicators are hidden via `showsVerticalScrollIndicator` / `showsHorizontalScrollIndicator` because `@expo/dom-webview` on Android does not honor `scrollEnabled` and defaults scrollbars to visible.

Consumer values still win: `matchContents: false` restores plain flex sizing with no container defaults, and a consumer `containerStyle` is merged after the defaults so it overrides per-key. See `apps/example/app/(tabs)/examples/verse-of-the-day.tsx` and `apps/example/app/(tabs)/examples/bible-card.tsx` for the reference layout (centered, `maxWidth`-capped wrapper around a bare component). `BibleTextView` is native text and does not take `dom`.
