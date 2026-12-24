<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Add-on manifests — Ledgers; do not edit -->

# Manifest spec: Add-on manifests — Ledgers

### Ledgers

An add-on with tables of its own may keep up to four **ledgers** under `addOn.ledgers`: tables
whose rows it alone plans, written by Adminium inside the save of the row that
[posts](https://docs.adminium.dev/reference/manifest/#postings) into them.

```json
"ledgers": [
  {
    "id": "stock",
    "refusal": "stock",
    "receipts": "postings",
    "writes": {
      "movements": { "insert": ["level_id", "quantity", "kind"] },
      "reservations": { "insert": ["level_id", "quantity", "state"], "update": { "by": ["id"], "set": ["state"] } }
    },
    "actions": {
      "use": {
        "inputs": { "item": "link", "quantity": "decimal", "note": "text?" },
        "phases": ["reserve", "post", "reverse"],
        "reads": [
          { "as": "levels", "table": "levels", "by": [{ "column": "item_id", "from": "input.item" }] },
          { "as": "mine", "table": "reservations", "by": [{ "column": "receipt_id", "from": "receipt.id" }] }
        ],
        "locks": [{ "read": "levels", "column": "id", "table": "levels" }],
        "holds": true
      }
    }
  }
]
```

| Field | Rule |
|---|---|
| `id` | A lowercase name. |
| `refusal` | `stock` or `value`: which of the two public refusals a guest hears (`PUBLIC_OUT_OF_STOCK`, `PUBLIC_CARD_REFUSED`). |
| `receipts` | One of the add-on's tables, with exactly the [receipt columns](https://docs.adminium.dev/reference/manifest/#the-receipt-table). Adminium alone writes it. |
| `writes` | Up to twelve of the add-on's own tables, each with the columns an answer may `insert` and, by a key, `update`. Never a delete. Never a total, a balance, a formula, a stamp, a number, a code, a copy or the key. A table an answer inserts into carries `receipt_id`, a link to the receipt table that may be empty; Adminium fills it. Such a table carries no booking rule, no slot or night limit and no number without gaps. |
| `actions` | 1–24, by name (16 before Adminium 0.4.0). |

An **action**:

| Field | Rule |
|---|---|
| `inputs` | What a posting maps: each `link`, `number`, `decimal`, `text`, `date?`, `timestamp?`, `bool?` (the first four also with `?` when they may be empty), `tableRef` or `rowRef` (a row of any table: `{ "row": true }` in a posting for the row itself, or a link column for the row it points at). A `date?` is handed the day at the venue, `2026-05-01`. A `timestamp?` (from 0.4.17 on: a delivery window, a tap) is handed the moment as text in UTC, `2026-05-01T06:00:00.000Z`; it is mapped from a column that keeps a date and a time, or spelled with its zone. |
| `phases` | Which of `reserve`, `post`, `reverse` it has. |
| `reads` | Up to six `{ "as", "table", "by", "where"?, "limit"? }`: the rows Adminium reads for the code, from the add-on's own tables only. `by` is 1–3 `{ "column", "from" }`; `from` is `input.<name>`, `<an earlier read>.<column>`, `receipt.id`, `setting.<column>`, or a list of up to three of them. Up to 1,000 rows a read, 3,000 a call. |
| `locks` | 1–4 `{ "read", "column", "table" }`: the rows a save stands on. Two saves that would take from the same row wait for one another. Every table in `writes` that feeds a capped balance has that balance's table (or the table it stands for) here. |
| `writes` | Optional: the tables of the ledger this action writes, when not all of them. |
| `holds` | `true`: `reserve` writes something that ends. A posting into it says until when. |
| `decides` | `{ "input", "min": "0", "max": { "input" } \| { "read", "column" } }` entries: an amount Adminium writes to the posting row itself, between the bounds it reads. Two entries for one input are two ceilings. |
| `tells` | `{ "table", "columns", "only"? }`: what a posting may [hear](https://docs.adminium.dev/guides/apps/postings/#hearing-back) of the row this action made for it. `table` is one the action inserts into; `columns` are 1–12 of it, each a text, a number, a yes or no, a date or a time (never the key, a link, a file, a secret, personal data, the code a shared link opens with, or a total no change of which is announced). `only` picks out which of several rows counts: `{ "column", "set": true \| false }`, by a column that may be empty. Needs Adminium 0.4.15. |
| `unavailable` | `{ "allow": { "read", "column" } }`: while the code cannot be asked, a save may still go through when every row of that read has the yes/no column on. It leaves a receipt to be worked out later. |
| `sample` | `true`: an app's [sample rows](https://docs.adminium.dev/reference/manifest/#sample-data) post into this action as real rows would. A sample row is written as history and hands nothing to a ledger, so without it a sample sale has none of the rows a real one makes (a payee's share) and a check that compares the two finds a difference that is not there. Once the app's rows for the add-on (`sampleData.addOns`) are in, each of the app's own sample rows that a rule of its table posts into this action on the row's create (`"post": { "on": { "create": true } }`, no `via`) has that rule's `post` phase run, by the write service: the add-on's own code works out what it writes, and every lock, cap and check of a real save holds. What the ledger wrote is listed as the app's sample and leaves with it; adding again posts nothing twice. A posting the add-on refuses takes out what was posted and the app's rows for the add-on, and says so (`SAMPLE_POST_REFUSED`). An app's rows for the add-on still bring none of the ledger's own tables or receipts. Never on an action that `holds` or `decides`, and only on one with a `post` phase. Needs Adminium 0.4.2. |
| `holdsPeople` | `{ "<table>": ["<column>", …] \| "delete" }`, 1–8 tables of the add-on: what the rows this action leads to hold of the person an app hands over. The columns are emptied when that person is erased; a table that says `"delete"` has its rows deleted, their files with them (a photo at the door). See [People handed to an add-on](https://docs.adminium.dev/reference/manifest/#people-handed-to-an-add-on). Needs Adminium 0.4.17. |

Three rules of the add-on's own tables are for ledgers:

- [`capUnless`](https://docs.adminium.dev/reference/manifest/#column-rules) on a capped total.
- `"announce": true` on a formula column (up to four a table): when a posting's settle changes it
  (an item that turns low), the change is told to automations, emails and open screens as a
  change of that row — though no one saved the row. From Adminium 0.4.0-rc.16 an app's own totals
  are told the same way when a save of rows under it moves the figure (a course turning complete,
  see [Courses held by enrolments](https://docs.adminium.dev/guides/apps/course-gates/#completion-worked-out-on-the-server)).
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
