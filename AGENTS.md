# YouVersion Platform React Native Expo SDK

Native chrome, `BibleReader`, `BibleTextView`, `BibleCard`, and `VerseOfTheDay` for React Native. The reader, its footnote sheets, `BibleTextView`, and the cards draw native text. `BibleTextView` grows with its content. `packages/ui/src/dom/bible-text-view.tsx` remains for a follow-up cleanup; nothing mounts it at this stack tip. Two packages: `@youversion/platform-react-native-expo-ui` and `@youversion/platform-react-native-expo-core`. `@expo/dom-webview` and the Web SDK stay peer dependencies for any remaining DOM utilities. Native code under `packages/ui/src/native/` does not import `@youversion/platform-react-ui`. Reader font limits and settings handlers live in `lib/bible-reader-settings.ts`. DOM utilities may still import the Web SDK until YPE-6583.

Keep this file brief. Put task-specific guidance behind a pointer.

Setup, iOS simulator launch or recovery, Metro, native rebuild: `CONTRIBUTING.md`.
Consumer API: `README.md`.

## Gotchas

- **Worktree.** `pnpm install` at the worktree root first — iOS pods resolve via `:path:` into that worktree's `node_modules`. Copy `apps/example/.env`.
- **iOS development.** Run `pnpm dev:ios`; it isolates Metro by worktree and targets an available simulator. Diagnose with `pnpm doctor:ios`; recover with `pnpm dev:ios:clean`.
- **Android `localStorage`.** Keep `ensureDomLocalStorage()`. `@expo/dom-webview` leaves `localStorage` null; the Web SDK throws and the component paints blank.
- **Fonts.** Brand fonts are SDK-owned via the Fonts API inside `YouVersionProvider`. Children wait for bundled Inter; serif still loads in the background. There is no public ready API. Allow `api.youversion.com` and `cdn.youversion.com`. If those hosts are blocked, serif falls back to Source Serif 4. Same path as web [ADR 0004](https://github.com/youversion/platform-sdk-react/blob/main/docs/adr/0004-adopt-untitled-serif-via-fonts-api.md). After adding the `expo-font` peer, rebuild the dev client.
- **Tests.** Layers 1 (pure) and 3 (native). Do not mount `'use dom'` in RNTL — swap DOM / NativeSheet / sibling sheets through `component-impls` and assert the bridge with `latestDomProps`. Steer hooks through `hookOverrides`. Do not `jest.mock` app modules. `jest.setup.js` may shim native runtimes that cannot load in Jest.
- **Lint.** `pnpm lint` is type-aware oxlint (Expo DOM, native i18n, anti-slop). Do not suppress anti-slop rules. Rule regression fixtures live under `scripts/lint-fixtures/`. How to run: `CONTRIBUTING.md`.

## Guardrails

- Mount Web SDK components only inside an Expo DOM wrapper, never in React Native.

## Supply-Chain Protection

- Lift the cooldown with `pnpm install --config.minimumReleaseAge=0`. `--force` does not. A lockfile that resolved a too-new version reds CI until that version ages — lockfile verification runs on `--frozen-lockfile` too.
- pnpm 11 blocks postinstall unless listed in `allowBuilds`. Prefer `false` for packages that ship prebuilt binaries (`unrs-resolver`).
- After `expo install --fix`, re-pin the `~` ranges it wrote. Published `dependencies` / `devDependencies` stay exact; `peerDependencies` stay ranges.
- Third-party version bumps: pick a release ≥3 days old. `@youversion/*` is exempt.

## Domain

Planning or domain language: `CONTEXT.md` and `docs/adr/`. Grill the plan with [grill-with-docs](https://www.skills.sh/mattpocock/skills/grill-with-docs).

## Auth

Auth, grants, or data exchange: `CONTEXT.md` and ADRs [0014](docs/adr/0014-cached-grant-is-a-hint.md), [0015](docs/adr/0015-data-exchange-return-scheme.md).

## Highlights

Highlights, queue, drain, or permission flow: `CONTEXT.md` and ADRs [0013](docs/adr/0013-native-highlights-optimistic-layer.md), [0016](docs/adr/0016-highlight-permission-flow.md), [0017](docs/adr/0017-native-verse-action-sheet.md), [0018](docs/adr/0018-highlight-write-queue.md).

## Bible Content Cache

Content cache, `Cache-Control`, lifetime, or sweep: `CONTEXT.md` and [ADR 0020](docs/adr/0020-bible-content-cache-below-fetch.md).

## Sheets

NativeSheet, pickers, or verse actions: `CONTEXT.md` and ADRs [0006](docs/adr/0006-inactive-sheet-inertness.md), [0017](docs/adr/0017-native-verse-action-sheet.md). ADRs [0005](docs/adr/0005-dom-owned-language-panel-in-version-picker.md) and [0010](docs/adr/0010-dom-keyboard-dismissal-on-sheet-close.md) record the retired DOM pickers.

## Design Tokens

Tokens, color scheme, or palette: [ADR 0021](docs/adr/0021-native-design-tokens.md). Values live in `packages/ui/src/theme/` — `palette.ts` (named hex) feeds `semantic.ts` (a role per scheme), and `getTokens(scheme)` returns one frozen object per scheme, by identity. The hook is `packages/ui/src/hooks/use-tokens.ts`; scheme comes from `YouVersionProvider`. A nested `ThemeContext.Provider` is allowed for a component-level `theme` override (the Reader toolbar); do not add a second scheme owner.

- **Hex only.** `theme/__tests__/tokens.test.ts` scans the directory and fails on `oklch(`, `rgb(`, or `rem`. Alpha fills go through `withAlpha` at the call site.
- **Public, unlike the primitives.** `getTokens` and `useTokens` are on the package namespace (pinned by `exports.test.ts`); the components that consume them are not.
- **No spacing scale.** Radius, type, and font family only. Add a step with the component that needs it.

## UI Primitives

Internal design-system primitives (`Text`, `Button`, …) live in `packages/ui/src/components/ui/`, exported from that barrel only — never `src/index.ts` (pinned by `exports.test.ts`).

- **Compound pattern.** `Object.assign(Root, { Slot, … })`; a `useXContext()` that throws outside its root. RN inherits no text styles from parent views, so roots resolve foreground/size once and publish via context; slots consume it. `Button` is the reference: root publishes `{ foreground, iconSize }`.
- **Styling.** Tokens via `useTokens()`, variants via `createVariants` — import `lib/variants` directly, not the `lib` barrel (it drags the Web SDK into the native bundle). Caller `style` merges after the variant styles, but state styles (pressed, disabled) merge last so a caller cannot leave a dead control looking live.
- **Gotchas.** Bare strings must sit inside `<Text>`. Faces go through `sansFace(family, weight)` — never a hand-written `fontFamily` or `fontWeight`. Host-supplied families go through `hostFace`. The provider holds children until Inter registers, so primitives always name the mapped face. Alias RN's `Text` where both are imported.

## Localization

Native copy or locale keys: `docs/contributing/native-i18n.md`. Shared strings are the default. Use a `reactnative.*` key only when the copy belongs to this SDK alone. Do not edit `packages/ui/src/i18n/locales`. Open a pull request on [platform-localization](https://github.com/youversion/platform-localization) that edits `sources/common/en.json`.

## Distribution

Package entry, `publishConfig`, or tsconfig split: [ADR 0011](docs/adr/0011-compiled-distribution.md). `react-dom` stays a peer — **Dependency Boundary** in `CONTEXT.md`.

## Release

Changeset or publish: `PUBLISHING.md`. RN publish failure: `RELEASE-RUNBOOK.md`.

## CI

Workflows live in `.github/workflows/`. A change lands when CI passes. Do not list job names in this file.
