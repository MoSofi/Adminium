<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — Column rules; do not edit -->

# Manifest spec: requiredSchema — Column rules

The copy is written, then every formula over it, then the totals it moves are settled into the
row it follows (the stay's total, tax and balance), before the change commits; if any of that is
refused, nothing is kept. A paid stay whose balance would fall below zero is refused
`409` `BALANCE_EXCEEDED`.

A stamp says when something was done, so a follow fires none, with two exceptions. An `addDays`
stamp that says `"follows"` is worked out again from the followed date. And since Adminium 0.4.11 so
is a `moment` stamp counted from the row's own columns that fires when a followed one changes
(`"on": { "columns": ["doors_at"] }`): the evening before a show moves with the show.

The rules that keep a follow sound:

- it always wins (`mode: "always"`), and follows one level: the column it copies does not itself
  follow another row;
- it never follows a total, a balance or a stamp, nor a formula over one: those change without a
  change of the row, so the copy would keep an old value;
- the row it follows is not worked out from this table's own totals (a loop);
- a total another table keeps of these rows reads none of what the follow writes, including the
  link it groups by: a follow that moved rows between another table's totals would leave those
  totals behind.

Up to 50,000 rows follow one changed row, all in its own save: nobody reads some of them moved and
others not. When each of them works out a value of its own from what it takes (an amount from its own
quantity), the most is 10,000, since each is then written by itself. More refuse the whole write,
`409` `FOLLOW_TOO_MANY` (`details.table`, `details.count`), rather than leave some behind; somebody who may
not read the followers is told only that they are too many. Before Adminium 0.4.14 the most was 500.

While they are written, anyone who saves one of those rows waits; reading, and saving any other row,
does not. On a database next to the server, 50,000 rows that take the same value need one to two
seconds, and 10,000 with a value each about two. A slower or distant one needs more. On SQLite, which
runs inside the server, everybody waits while they are written: for so many rows, some seconds.

Since Adminium 0.4.14 the rows of a bulk edit or a public batch and what follows them are one save
too, so both numbers hold for all of its rows together. Past them it is refused, `409`
`FOLLOW_TOO_MANY`, with how many rows follow, and changes nothing: change fewer rows at once. Each
line of an import is a save of its own. An undo is one save too: where what follows cannot be brought
along, nothing is taken back, and it can be tried again.

A bulk edit, an import or a public batch that would move a paid balance below zero through its
followers, or could not write them under the caller's role, or would move more than 50,000 rows for
one row it changes, is refused before anything is written: `409` `BALANCE_ONE_AT_A_TIME`. Make such
changes one row at a time.

A row put back by an undo of its removal takes each copy that always wins (`"mode": "always"`)
again from the row it copies, as that row is now, with the formulas that read it: a deal's member
removed and brought back after the deal changed hands names the deal's owner now, not the one it
was removed under. A copy that only fills a blank comes back as it was. Needs Adminium 0.3.35.

#### Prices by the night

`perNight` works a price out night by night: for each night from `from` up to the day before `to`,
the base rate read from the row `rate.via` points at, plus every adjustment row that matches that
night (a weekend, a season). Each night is rounded to the column's [scale](https://docs.adminium.dev/reference/manifest/#decimal-places), and
the column holds their sum.

```json
{ "ref": "room_total", "type": "money", "scale": "currency", "nullable": true,
  "rules": { "perNight": {
    "from": "arrive", "to": "depart",
    "rate": { "via": "room_type_id", "column": "base_rate" },
    "adjust": { "table": "rate_rules",
                "match": { "via": "room_type_id", "weekdays": "weekdays", "from": "from_date", "to": "to_date" },
                "add": "amount", "name": "name", "where": { "column": "active", "eq": true } } } } }
```

| Field | Rule |
|---|---|
| `from`, `to` | Two different `date` columns of the row: the first night, and the day after the last. |
| `rate` | `{ "via", "column" }`: a foreign key of the row, and the number column of the row it points at that holds the base rate. Never a secret or personal column. |
| `adjust` | Optional. `table` holds the adjustments; `add` is the number added to a night (negative for a discount) and `name` the `text` a night's line is tagged with. |
| `of` | Optional. `{ "via", "column" }`: this row's nights are a part of another row's price by the night (a credit for the nights a stay did not use): `via` a foreign key of this row, `column` that row's priced column. While that row's rates are the ones it was priced at, the part is today's price exactly; after they changed, it is scaled to what the row was charged, and never more than it. That column may not itself be a part. |
| `adjust.match` | Which adjustments apply to a night. `via`: a foreign key to what `rate.via` points at (empty on a row: every type). `weekdays`: a `text` column of at least 27 characters listing nights like `fri,sat` (empty: every night). `from`, `to`: `date` columns, the first and last night it applies on, both included (empty: open). |
| `adjust.where` | `{ "column", "eq" }`: only adjustments whose column holds the value (`active` is `true`). The column may not be nullable. |

The column is a `decimal`, `money`, `int` or `bigint`, and a table has one such price. A create
always works it out. A change works it out again only when it writes the dates or the rate's link
to something new, so rates edited later never re-price a stay already booked, and a form that
sends the whole row back keeps the booked price. An import keeps a figure it brings and works out
one it leaves out. Formulas read the price (a subtotal, the tax, the total), so they run after it.

The nights themselves are worked out, never stored: a dry run answers them (`date`, `rate`,
`base`, `tags`), staff read them at `GET /api/v1/data/<connection>/<table>/<id>/nightly`, and a
[document](https://docs.adminium.dev/reference/manifest/#documents) can list them. When the rates changed after the stay was priced, the lines
come back as one line equal to the stored figure, so a folio never prints lines that disagree with
its total. A rate rule that cannot be read refuses the write `409` `NIGHTLY_RATE_UNREADABLE`.

#### Typed codes

A `lookup` fills a foreign key from a code a person types: a discount code on an order, a presale
code on a ticket. The browser never names the codes row itself; Adminium finds it.

```json
{ "ref": "promo_code", "type": "text", "maxLength": 32, "nullable": true },
{ "ref": "promo_id", "type": "fk", "references": "promo_codes", "nullable": true,
  "rules": { "lookup": { "from": "promo_code", "table": "promo_codes", "column": "code",
                         "where": [{ "column": "active", "eq": true },
                                   { "column": "valid_until", "notBefore": "today", "orEmpty": true }],
                         "scope": [{ "column": "event_id", "equals": "event_id", "orEmpty": true }] } } }
```
