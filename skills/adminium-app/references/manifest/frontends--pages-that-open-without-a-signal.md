<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Frontends — Pages that open without a signal; do not edit -->

# Manifest spec: Frontends — Pages that open without a signal

### Pages that open without a signal

A page may open again on a phone that has no signal. An app says so on its staff side, an add-on
on a page of its own ([`addOn.pages`](https://docs.adminium.dev/reference/manifest/#add-ons)):

```json
{ "side": "staff", "kind": "spa", "entry": "index.html",
  "offline": { "routes": ["/my-tours"], "reads": ["departures", "guests"], "hours": 36, "rows": 500 } }
```

| Field | Rule |
|---|---|
| `routes` | Staff side only, and required there: 1–8 paths under the side. A route covers what lies below it (`/my-tours/42`). An add-on's page has no `routes`. |
| `reads` | 1–12 of the package's own tables, by short name. Rows of any other table are never kept. |
| `hours` | 1–36: how long rows are shown after the server last answered. |
| `rows` | 1–500: the most rows kept, all of the page's reads together. |

`reads` may not name a table that is `special` or `private`, or one with a `readLog`: their rows are
never on a phone. The word needs `compatibility.minAdminiumVersion` `0.4.17` or later. What a phone
keeps, when it throws it away, and how a screen is built for it:
[Pages that open without a signal](https://docs.adminium.dev/guides/apps/without-a-signal/).
