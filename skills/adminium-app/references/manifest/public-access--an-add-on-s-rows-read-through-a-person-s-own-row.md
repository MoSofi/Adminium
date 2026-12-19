<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Public access — An add-on's rows, read through a person's own row; do not edit -->

# Manifest spec: Public access — An add-on's rows, read through a person's own row

### An add-on's rows, read through a person's own row

An app's people may read rows of an add-on's table that their own row of the app links: an affiliate
signed in to the app reads their own Earnings lines. The add-on lets the table be read (its
`publicRead`), and the app says through which of its rows (`publicReads`, beside `publicAccess`).
Needs Adminium 0.4.1 on both sides (the words `table.publicRead` and `publicReads`).

```json
"publicReads": [
  { "addOn": "earnings", "table": "lines", "select": ["on", "label", "amount", "currency"],
    "through": { "table": "affiliates", "link": "payee_id", "via": "payee_id" } }
]
```

| Key | Rule |
|---|---|
| `addOn` | An add-on the app names (`addOns.requires` or `suggests`). |
| `table` | Its table, by its own short name. The add-on's `publicRead` must let it be read. |
| `select` | 1–32 columns shown, each among the add-on's `publicRead.columns`. |
| `through.table` | The app's table whose row the session reads: one entry on the app's key reads it, and it is a signed-in person's own (`claim`, `claimedBy` or `visibleWith`), never a list anyone reads. |
| `through.link` | That table's link into the add-on (`rules.addOnLink`): the add-on's row it names. No public entry may write it. |
| `through.via` | The add-on table's link that names the same row: the add-on's `publicRead.via`. |
| `through.entry` | The entry's `name`, when more than one reads `through.table` on the key. |

A row is read only where the session reads the app's row (its claim and every condition of that
entry, read again at each request) and that row's `link` names the row the add-on's `via` names. It
only reads: a write is refused. A payee id typed into a filter narrows within what is reached, never
past it; a link the business moves moves what is read with it. The read rides the app's key while
the add-on is attached to the app, switched on and installed here, and lets the table be read: it
leaves the key when the add-on is switched off or removed, or an update stops letting it be read,
and is made again when the add-on comes back (with public access allowed). One that cannot be made
(a column the add-on does not let be read, links that name rows of different tables) is left out
and said, never stopping the app or the add-on.
