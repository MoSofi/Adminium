<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Emails — outbox; do not edit -->

# Manifest spec: Emails — outbox

Two producers of one event, one `on` and one `off`, each with its own template, send one mail
whichever way the shop is set, each with its own subject and preheader:

```json
"producers": [
  { "kind": "order-unpaid",   "link": "order_id", "onCreate": { "table": "orders" }, "payments": "on", "holdSeconds": 3600,
    "dropWhen": [{ "column": "status", "eq": "paid", "reason": "paid" }] },
  { "kind": "order-received", "link": "order_id", "onCreate": { "table": "orders" }, "payments": "off" }
]
```

- A mail that only makes sense with payments on ("Your delivery quote is accepted — pay online")
  is `on` alone: with payments off nothing is sent.
- A preheader that follows payments ("You owe {balance}" with them on, "{balance} still to settle"
  with them off) is two kinds, each with its template.
- The row is one of the app's payable tables, or a child row whose `via` points at one. Never on an
  `onDelete` producer.
- A row someone who manages payments is [rehearsing](https://docs.adminium.dev/guides/take-payments/#try-an-app-as-a-customer)
  counts as on: its mail goes to them, marked TEST, with the row's own link and a test pay link
  (Adminium 0.3.63).

`due.days` is one of:

| `days` | Days after the date |
|---|---|
| a number, 0–3650 | That many. |
| `{ "byColumn", "values" }` | One number per value of a column of the row (`ladder`: gentle 7, firm 1). Every value of the column needs its days. |
| `{ "setting", "byColumn"?, "index"? }` | Read from a setting when the message is made, and again whenever its inputs move: a number, a list (`index`, 0–9, picks one), or, with `byColumn`, lists per value of that column (`{ "gentle": [7, 21, 45], … }`). |

A due that cannot be worked out (no date yet, a value with no days, a setting that is not there)
is left empty. A held message with no due waits for a person: it is never ready and overtakes
nothing. A queued message with no due goes at once, so give a producer that queues for later a
date it always has.

`where` is one condition on the source row: `{ "column", "eq" }`, `{ "column", "in": [values] }`
or `{ "column", "isNull": true|false }`, exactly one of the three. It may also be a list of 2–4
such conditions, all of which must hold (needs Adminium 0.4.0). `before.lead` is
`{ "via", "table", "column", "fallback"?, "max" }`: the number of hours before, read from `column`
(an `int`) of the row that `via` points at, else from the settings `fallback`, and never more
than `max` hours (1–336). `max` is also how far ahead Adminium looks. A reminder is queued with
its moment in `columns.due`.

A source row produces each kind once, unless its producer says `repeat` or `repeatBy`. A reminder
is produced again only when its moment moves; a batched message, once its window has closed. An
undo of a change is heard by the producers of `"changed": true` alone, so the dates it puts back are
mailed; a `{ "column", "to" }` producer never fires on an undo. Sample data and imports fire no
producer when they are written. A sample row never has a message at all. An imported row is a real one, so the
minute's look-over still makes its `before` reminder when the moment comes, and a held producer's
messages for it (an imported sent invoice gets its reminders).

A message row an import or an undo brings back never goes by itself: nothing here made it and
nobody approved it. One that arrives `queued` comes in `held` for a person to approve, or `failed`
with a sentence saying why where the outbox has no `held` (queue it again to send it); one that
says it went, with a sent time and no error, comes in `sent`.
