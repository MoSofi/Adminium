<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Points to check; do not edit -->

# Manifest spec: Points to check

`points` lists what an app or an add-on decided for everybody and a business should have checked in its own country: a
wording, a period, a tax left out. The owner reads them in **Admin → Points to check** and marks each one as checked.
Nothing waits for a mark. In an app folder it is its own part, `points.json`. Needs Adminium 0.4.14 (the word
`points`). See [Points to check](https://docs.adminium.dev/guides/points-to-check/) for what the owner sees and how to write one.

```json
"points": {
  "repository": "https://github.com/your-name/studio",
  "country": { "table": "settings", "column": "country" },
  "list": [
    { "key": "early-start", "rev": 1, "ask": "lawyer", "countries": ["DE"],
      "where": ["words:customer:early.ask", "email:studio-welcome", "legal:terms", "setting:settings.fee_on"],
      "title":  { "en-US": "Starting before the 14 days are over" },
      "does":   { "en-US": "…" },
      "why":    { "en-US": "…" },
      "choice": { "en-US": "…" } }
  ]
}
```

| Field | Rule |
|---|---|
| `repository` | Optional. `https://github.com/<owner>/<repository>` and nothing after it: where a better wording is suggested, as a public issue the person opens in their own browser. Without it that button is not shown. |
| `country` | Optional. The app's own setting that says where the business is: a `text` or `enum` column holding a two-letter country. While it is empty, the first install of the app takes the country in **Studio → Payments**. |
| `list` | One to 100 points, each `key` once. |

A point:

| Field | Rule |
|---|---|
| `key` | Its own name, kebab-case, up to 64 characters. A mark is kept under it, so it is never given to another matter. |
| `rev` | A whole number from 1. Raise it when the text or the choice changes: a mark counts for the `rev` it was made on, so another one opens the point again. |
| `ask` | `lawyer` or `tax`. |
| `countries` | Optional. Two-letter codes, or `EU` for its 27 member states. Left out, the point is for every country. |
| `where` | Optional, up to six places: `legal:<kind>` (one of the kinds of [`legal`](https://docs.adminium.dev/reference/manifest/#legal-texts)), `words:<part>:<key>` (`staff`, `customer`, `shared` or `manifest`, and a key of that part's English file in [`translations/`](https://docs.adminium.dev/guides/package-words/)), `email:<template key>` (one of `emailTemplates`), `setting:<table>.<column>`. A place that is not there is refused; a word's key is looked up at install and by `adminium app check`, build and pack. |
| `title`, `does`, `why`, `choice` | Maps by language, `en-US` always among them, all four in the same languages: the point's name (up to 120 characters), what the app does or says, why it may be different for a business, and what was chosen and why (up to 1,000 each). |

An add-on may have points too, for whoever holds the privacy permission. It has no legal texts, so no `legal:` place.
