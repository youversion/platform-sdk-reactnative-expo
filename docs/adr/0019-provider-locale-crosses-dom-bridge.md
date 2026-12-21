---
Status: retired (YPE-7105)
---

# Resolved provider locale crosses the DOM bridge

Hosts set `locale` only on Expo `YouVersionProvider`. `useLocale().lng` is the resolved SDK language (`es-MX` → `es`). Native chrome and scripture errors use native strings from platform-localization. Nothing forwards `locale` into a WebView.

`locale` is app UI language. It is not Bible `languageId` / `versionId`. See [ADR 0007](0007-app-locale-vs-bible-language-id.md).

**Retired decision.** This record once said to forward `lng` across the DOM bridge into each web `YouVersionProvider`. That path is gone. It had superseded [ADR 0009](0009-deferred-dom-localization.md), which deferred bridging because the published web SDK did not consume a language prop.

Native keys stay in platform-localization. See [native-i18n](../contributing/native-i18n.md).
