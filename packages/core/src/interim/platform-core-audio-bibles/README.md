# Interim Platform Core — Audio Bibles

Temporary copy of [platform-sdk-react PR #529](https://github.com/youversion/platform-sdk-react/pull/529) (`feat/audio-bible`, merge commit `00ab369e`) until `@youversion/platform-core` publishes `AudioBiblesClient`.

**Remove when:** a published `@youversion/platform-core` version exports `AudioBiblesClient` and the Expo package bumps to it. Then delete this directory and switch `packages/core/src/audio-bibles/api.ts` to import the client from `@youversion/platform-core`.

**Only consumer:** `packages/core/src/audio-bibles/api.ts`

**Expo divergence:** `telemetryHeaders` does not read `YouVersionPlatformConfiguration`. Callers pass an optional access token into the Expo API layer (same as highlights).