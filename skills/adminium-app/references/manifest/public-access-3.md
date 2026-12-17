<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Public access; do not edit -->

# Manifest spec: Public access

| Field | Required | Rule |
|---|---|---|
| `humanCheck` | no | `true`: the browser solves a small proof of work before a create or a claim is taken. Only on an entry that creates or claims. |
| `anonymous` | no | Limits on a create nobody signed in for. See [Limits on a stranger's create](https://docs.adminium.dev/reference/manifest/#limits-on-a-strangers-create). |
| `requireSetting` | no | Up to 4 `{ "table", "column", "when"?, "in"? }`, each a bool of the settings table, or with `in` (1–8 values) an `enum` of it. While a bool is false, or the choice holds none of `in`, every write through the entry is refused. |
| `requirePayments` | no | `on` or `off`: open only while the app takes payments online for the entry's table, or only while it does not; refused `PUBLIC_SWITCHED_OFF` otherwise. Only on a create of one of the app's payable tables. See below. Needs Adminium 0.3.62. |
| `confirm` | no | An email Adminium sends when a guest creates a row; needs `POST`. See below. |
| `children` | no | The rows a create carries with it, by child table, two levels at most. See [A create with its child rows](https://docs.adminium.dev/reference/manifest/#a-create-with-its-child-rows). |
| `agrees` | no | 1–8 checks the created row's own values must pass (guests no more than a room sleeps). See [A create with its child rows](https://docs.adminium.dev/reference/manifest/#a-create-with-its-child-rows). |
| `dryRun` | no | `true`: the create or change may be tried without writing, to see every figure Adminium would work out. See [Dry runs, price checks and retries](https://docs.adminium.dev/reference/manifest/#dry-runs-price-checks-and-retries). |
| `expect` | no | A money column Adminium works out, which the write may send its expected value for; a different figure writes nothing. |
| `clientKey` | no | A column holding a key the browser mints, so a retried create lands on the same row. |
| `identity` | no | On a create, the person it is made for, found or made by the address typed. See [A person found by address](https://docs.adminium.dev/reference/manifest/#a-person-found-by-address). |
| `shareLink` | no | A share-code column: a create answers, once, the new row's own link. See [A row's own link](https://docs.adminium.dev/reference/manifest/#a-rows-own-link). |
| `newLink` | no | `{ "column", "kind", "when"? }`: "Make a new link" for a signed-in person's row, or "Send it again" through a row's own link. See [A row's own link](https://docs.adminium.dev/reference/manifest/#a-rows-own-link). |
| `forget` | no | On an identity entry: what "delete my details" empties. See [Delete my details](https://docs.adminium.dev/reference/manifest/#delete-my-details). |
| `withhold` | no | Columns left out of a row for some readers. See [Withheld columns](https://docs.adminium.dev/reference/manifest/#withheld-columns). |
| `limits` | no | Limits on a change a guest makes. See [Limits on a guest's change](https://docs.adminium.dev/reference/manifest/#limits-on-a-guests-change). |
| `unlockBy` | no | Rows readable only with a code that unlocks them. See [Codes that unlock rows](https://docs.adminium.dev/reference/manifest/#codes-that-unlock-rows). |
| `pictures` | no | 1–6 image columns any visitor may see (1–4 before Adminium 0.3.91). See [Pictures](https://docs.adminium.dev/reference/manifest/#pictures). |
| `assets` | no | 1–8 file columns of product assets (models, fonts, SVG pieces) any visitor's browser may load. See [Assets](https://docs.adminium.dev/reference/manifest/#assets). Needs Adminium 0.3.43. |
| `everySurface` | no | `true`: the entry answers on every [customer surface](https://docs.adminium.dev/guides/apps/building-a-side/#which-customer-surface-it-is) of the install, whatever its audience and on one switched off. For what a shop must keep reachable for everyone: its legal pages and the form to cancel a contract. |
| `rule`, `showLeft`, `under` | no | On an `availability` entry: which limit it answers, whether it says what is left, and the column a page asks by. See [Availability](https://docs.adminium.dev/reference/manifest/#availability). |
| `path` | no | A self-made app's only: the endpoint's own address (`/open_orders`) in place of the one Adminium names: `/`, a lower-case letter, then letters, digits and `_`. Needs Adminium 0.3.49. |
| `pagination` | no | A self-made app's only: `{ "defaultLimit", "maxLimit", "order"? }`, 1–200 rows a page, the default no longer than the longest, and `order` as `column.asc` or `column.desc`. Needs Adminium 0.3.49. |
| `rateLimit` | no | A self-made app's only: `{ "requests", "window" }`, 1–10,000 requests a guest may make per `1s`, `1m` or `1h`. Needs Adminium 0.3.49. |
| `response` | no | A self-made app's only: `wrapped` (rows in `data`). An app's own key reads rows wrapped, so `array` and `single` are refused for an app's entries. Needs Adminium 0.3.49. |

`writableValues` and `writableWhen` pin both ends of a change: `status` may become `cancelled`,
and only while it is `booked`. `writableWhen` is part of the change itself, never of a read, so a
finished visit still lists but cannot be moved; a change to a row in any other state answers as if
the row were not there. An entry with `claimedBy` that changes an enum column must list its
`writableValues`: permission to cancel is not permission to mark a visit seen.

#### A value asked for with a choice

One entry often carries two answers: a customer accepts a quote, typing a name, or declines it,
typing none. `requires` would ask for the name on both. `requiresWhen` asks for it only with the
choice it belongs to:

```json
{ "table": "quotes", "key": "quote", "methods": ["GET", "PATCH"],
  "claim": { "by": "token", "column": "share_code", "own": true, "address": "sent_to_email" },
  "select": ["number", "status", "valid_until", "total"],
  "writable": ["status", "accepted_name"],
  "writableValues": { "status": ["accepted", "declined"] },
  "writableWhen": { "status": ["sent"] },
  "requiresWhen": { "accepted_name": { "status": ["accepted"] } } }
```

- A write that sets `status` to `accepted` must fill `accepted_name`; without it the write is
  refused `400` `PUBLIC_WRITE_REFUSED` with `{ column }`, as for `requires`.
- A write that does not set `status` to `accepted` may not write `accepted_name` at all: a name
  sent with a decline, or on its own, refuses the whole write. A declined quote never holds a name
  a stranger typed. An empty value sent along is left out, and empties nothing.
- Both columns are `writable`, the other column lists its values in `writableValues`, and each
  value named is one of them. A column is in `requires` or in `requiresWhen`, not both.

Hold the typed column to plain text as well: a column's own
[`plainText`](https://docs.adminium.dev/reference/manifest/#column-rules) rule, or the entry's `limits.plainText`, keeps a name to a name (no
link, no markup, no digits) and to its length. Needs Adminium 0.3.28.

A `null` in `writableWhen` pins a value that may be written once: `"signed_name": [null]` takes a
signature while the column is still empty, and never changes it after. The calendar words pin a
date: a proposal still in date may be accepted (`"valid_until": "from-today"`), and one past it may
ask for a new price (`"before-today"`). `"before-today"` takes a `date` column only, never a time,
and the same entry may not write that date: a caller who could move it forward would put the row
back in date on its old terms.
