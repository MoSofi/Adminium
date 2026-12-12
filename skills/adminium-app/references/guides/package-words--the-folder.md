<!-- produced from apps/docs/src/content/docs/guides/package-words.md § The folder; do not edit -->

# A package's words: The folder

```
translations/
  index.json
  staff/en-US.json
  staff/de-DE.json
  customer/en-US.json
  customer/de-DE.json
  manifest/en-US.json
  manifest/de-DE.json
```

`index.json` says what the folder holds:

```json
{
  "format": "adminium-translations/1",
  "english": "en-US",
  "languages": ["en-US", "de-DE", "fr-FR"],
  "partial": ["fr-FR"],
  "parts": ["staff", "customer", "manifest"],
  "plural": "pipe",
  "locked": [],
  "sensitive": ["signIn."],
  "accessibleNames": ["nav.open"]
}
```

| Field | What it says |
|---|---|
| `format` | Always `adminium-translations/1` |
| `english` | The language the words are written in |
| `languages` | Every language with files, the English first, written as `de-DE` |
| `partial` | Languages still being translated: they may lack words |
| `parts` | Which of `staff`, `customer`, `shared` and `manifest` the package has |
| `plural` | `pipe` or `icu` (below) |
| `locked` | Keys nobody may change, such as legal words |
| `sensitive` | Key prefixes read on signed-out screens: an import must be told it may change them |
| `accessibleNames` | Keys a screen reader announces: a translation of one is never empty |
