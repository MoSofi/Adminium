<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Add-on manifests — Ledgers; do not edit -->

# Manifest spec: Add-on manifests — Ledgers

- [`capUnless`](https://docs.adminium.dev/reference/manifest/#column-rules) on a capped total.
- `"announce": true` on a formula column (up to four a table): when a posting's settle changes it
  (an item that turns low), the change is told to automations, emails and open screens as a
  change of that row — though no one saved the row. From Adminium 0.4.0-rc.16 an app's own totals
  are told the same way when a save of rows under it moves the figure (a course turning complete,
  see [Courses held by enrolments](https://docs.adminium.dev/guides/apps/course-gates/#completion-worked-out-on-the-server)).
  A save tells each row once, with the figure as the save left it, however many rows moved it; a
  figure that ends where it began is told to nobody. From 0.4.17 this holds for a record created
  together with its rows (an order with its lines) and for many rows saved at once too: before, those
  told nobody. A file brought in is history: open screens read the tables again, but no rule runs and no
  email goes. An undo is shown on open screens and heard only by an outbox `onChange` with `columns`.
- `"ledgerOnly": true` on a column the ledger lists in `writes`: only the ledger's own code writes it
  (Adminium 0.4.33). What anybody else sends for it (a person, the owner included, a role of an app, an
  automation, project code, an imported file) is left out of the save, as a total is: the rest is saved
  and the column stays as it was. Forms show it and do not ask for it. An undo and the add-on's sample
  rows keep what they bring. Not beside a rule that fills the column or asks for it, and only on a column
  that may be empty or has a default, so a row can still be added by hand.
- `"planned": true` on a [state move](https://docs.adminium.dev/reference/manifest/#states): only a row the add-on's own code writes makes it.
  It is not offered to any person, effect or timed move. A row that code **adds** may start in the
  state such a move reaches from the first state, where that move asks nothing (`requires`): adding
  it there is the add and the move in one.

#### The receipt table

One row a phase, written by Adminium: `id`, `source_table` and `line_table` (text, with
`"rules": { "tableRef": true }`), `source_row`, `source_line`, `ledger`, `action`, `posting` (text),
`phase` (`reserve`, `post`, `reverse`), `round` (a whole number), `state` (`planned`, `unplanned`),
`rows` (a whole number), `add_on_version`, `origin` (`staff`, `public`, `system`), `by` (text), `at`
(a date and time) and `held_until` (a date and time that may be empty). Adminium makes its unique
key and its indexes itself.


#### An add-on's own page in a sandbox (`addOn.framedPage`)

Some services can only be used by loading their script in the visitor's browser. Such a script must
never run in an app's page, which holds a guest's session and whose policy allows its own host alone.
The add-on names one script of its package, and the outside hosts that page may reach:

```json
"framedPage": {
  "script": "dist/frame.js",
  "title": "Google reviews",
  "evalScripts": true,
  "hosts": { "script": ["https://maps.googleapis.com"], "connect": ["https://*.googleapis.com"] }
}
```

Adminium serves it at `/x/add-on-frame/<key>`, and its script at `…/frame.js`, while the add-on is
attached to an installed app and switched on there; otherwise both are a 404. The page's own policy:

- **sandboxes it however it is opened** (`allow-scripts allow-popups allow-popups-to-escape-sandbox`),
  so it has no origin, none of the app's storage and no reach into the page around it;
- allows its one script and the listed `https` hosts, by directive (`script`, `style`, `img`, `font`,
  `connect`, `frame`). A host is a name with at most one leading `*.`, and `evalScripts` adds
  `'unsafe-eval'` and `blob:` workers inside the sandbox only;
- lets only this host and the listed websites frame it;
- has no origin of its own, so **a browser sends no `Referer` from it**. A service that checks a key
  against the page's address may refuse it.

The app's own pages keep their policy. The app makes the frame with the same `sandbox` attribute, and
speaks to it by `postMessage`, checking `event.source`.

#### Code that decides

The add-on's package provides the contract `posting-rows`, version 1, as one self-contained
script. Adminium calls its `rows(input)` with the lines, the rows it read and the add-on's
settings, and writes what it answers. See
[A ledger, and code that decides](https://docs.adminium.dev/guides/add-ons-with-tables/#a-ledger-and-code-that-decides).
