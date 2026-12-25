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
| `unavailable` | `{ "allow": { "read", "column" } }`: while the code cannot be asked, or was asked and failed, a save may still go through when every row of that read has the yes/no column on. It leaves a receipt that Adminium works out later, by itself and in order. A save by a guest, a customer or a public key stands only while the code cannot be asked; one the code was asked about and failed is refused if it takes something, unless `"public": true` is said beside `allow` (Adminium 0.4.17). `allow` may name a setting under which the column is not enough: `"unless": { "setting", "is", "rows": { "column", "is" } }`. While that column of the settings table holds `is`, a save that takes something new is refused, whoever makes it, when the code was asked and failed. `rows` limits this to saves with a row of the read whose own column holds that value, such as an item that follows the settings (Adminium 0.4.17). |
| `settledFirst` | `true`: a save into this action needs every row before it worked out (a stock count, laid beside what the books say). What waits for the add-on's answer is worked out at once; while some of it is left the save is refused with `rows-waiting`. Not together with `unavailable`, and not on an action that only gives back (Adminium 0.4.17). |
| `sample` | `true`: an app's [sample rows](https://docs.adminium.dev/reference/manifest/#sample-data) post into this action as real rows would. A sample row is written as history and hands nothing to a ledger, so without it a sample sale has none of the rows a real one makes (a payee's share) and a check that compares the two finds a difference that is not there. Once the app's rows for the add-on (`sampleData.addOns`) are in, each of the app's own sample rows that a rule of its table posts into this action on the row's create (`"post": { "on": { "create": true } }`, no `via`) has that rule's `post` phase run, by the write service: the add-on's own code works out what it writes, and every lock, cap and check of a real save holds. What the ledger wrote is listed as the app's sample and leaves with it; adding again posts nothing twice. A posting the add-on refuses takes out what was posted and the app's rows for the add-on, and says so (`SAMPLE_POST_REFUSED`). An app's rows for the add-on still bring none of the ledger's own tables or receipts. Never on an action that `holds` or `decides`, and only on one with a `post` phase. Needs Adminium 0.4.2. |
| `holdsPeople` | `{ "<table>": ["<column>", …] \| "delete" }`, 1–8 tables of the add-on: what the rows this action leads to hold of the person an app hands over. The columns are emptied when that person is erased; a table that says `"delete"` has its rows deleted, their files with them (a photo at the door). See [People handed to an add-on](https://docs.adminium.dev/reference/manifest/#people-handed-to-an-add-on). Needs Adminium 0.4.17. |
| `again` | `{ "table", "may": "create" \| "update" }`: who may ask for a row that produced nothing to be [worked out again](https://docs.adminium.dev/guides/apps/postings/#worked-out-again): whoever holds that right on that table of the add-on, the one its rows are put right in by hand. Left out, nobody may ask. Only on an action with a `post` phase, and never on one that `holds` or `decides`. Needs Adminium 0.4.17. |

Three rules of the add-on's own tables are for ledgers:
