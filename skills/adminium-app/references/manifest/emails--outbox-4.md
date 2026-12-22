<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Emails — outbox; do not edit -->

# Manifest spec: Emails — outbox

| Field | Rule |
|---|---|
| `hold` | `true`: its rows are written `held` and sent only once a person approves one. See [Held messages](https://docs.adminium.dev/reference/manifest/#held-messages). |
| `dailyCap` | 1–10,000: the most messages of this kind one install lets go in a day, on the venue's clock, from Adminium 0.3.86 (a receipt anyone may ask for by typing an address). Past it the message is still written, `held`, its `error` saying "Not sent: the daily limit for this message is reached", and goes once a person releases it (held → queued). What the visitor is answered does not change. The outbox's status column offers `held`. |
| `due` | `{ "date", "days", "at"? }`: when the message comes due, `days` after `date` (a `date` or `timestamptz` of the row it is about), at `at` (`"HH:MM"`, 09:00 by default) on the venue's clock. Not on a `before` producer, which is due by its lead. |
| `supersede` | A group name (kebab-case, up to 40 characters). When a message of the group comes due for a row, the earlier ones not yet sent are skipped as overtaken, so an invoice never has two reminders ready at once. Needs `due`. |
| `dropWhen` | 1–4 conditions on the row the message is about: `{ "column", <one test>, "reason" }`, the test being `eq`, `in`, `isNull`, `lte` or `gte`. While one holds, its waiting messages are skipped with the `reason`: `paid`, `void` or `no-longer-needed`. Only a message that waits (`hold`, or `due`) can be dropped. |
| `recipient` | `{ "setting" }`: send to the address a setting holds (a studio's own `reply_to`), never to the person the row links. The setting is `{ "table", "column" }` of the settings row, or `{ "addOn", "setting" }` of a required add-on, or of one the producer's part needs (see [An add-on a part needs](https://docs.adminium.dev/reference/manifest/#an-add-on-a-part-needs-in-the-outbox)). Or `{ "column", "name"?, "language"? }`: send to the address a `text` column of the producing row holds (the friend a ticket is offered to), with that row's `name` column as the name and its `language` column as the message's language. |
| `replyTo` | `{ "staff": column }`: a reply to the message goes to the person a [staff column](https://docs.adminium.dev/reference/manifest/#whose-a-row-is) names, at the address they sign in with. The column is one of the row the message is about (`owner_id`), or of the row one of its links names (`deal_id.owner_id`: the owner of a quote's deal). See [A reply to the rep](https://docs.adminium.dev/reference/manifest/#a-reply-to-the-rep). Needs Adminium 0.3.28. |
| `each` | `{ "from", "through" }`: one message to each person the links reach from the row's `from` column, through 1–3 link tables (`{ "table", "from", "to", "where"? }`), the last giving keys of the recipient's table: a class's members, and their active guardians. Each person their own message, once; past 2000 people nobody is told. On a producer of a create, a change, a reminder (`before`) or by the clock (`every`), never a removal and never with `recipient`. On a reminder or by the clock it needs Adminium 0.4.0-rc.19 (`outbox.eachByClock`). See [People of a school](https://docs.adminium.dev/guides/apps/school-people/#one-message-to-each-member). Needs Adminium 0.4.0-rc.17. |
| `staff` | `{ "from"?, "through"?, "user": { "table", "column", "where"? } }`: to staff instead of the outbox's recipient. Each person who signs in here that the app's staff rows name (`user.column`, a [staff column](https://docs.adminium.dev/reference/manifest/#whose-a-row-is) of `user.table`) gets their own message at their own sign-in address, read when it is written; a person removed, suspended or only invited gets none. Reached from the row the message is about: its `from` column links a staff row, or, with `through` (1–3 link tables as in `each`), leads there (a course's teachers through `course_staff`). With no `from`: every staff row meeting `user.where` (`[{ "column": "kind", "in": ["office"] }]`). Past 200 people nobody is told. Not with `each`, `recipient`, `hold`, `due` or `optIn`, nor on a removal. Needs Adminium 0.4.0-rc.19 (`outbox.staff`). |
| `holdSeconds` | 1–3600: the message waits this many seconds before it may go, so a move taken back at once (an order marked ready by mistake) drops it by `dropWhen` before anyone is told. A message dropped so does not stop the next one of its kind. Needs the outbox's `due` column; not on a `before` producer, nor with `hold`, `due` or `batchMinutes`. |
| `repeatBy` | A column of the row the message is about: one message for each value it holds, not one for the row for ever (a ticket offered again, its link made afresh, is emailed again). A message for an earlier value not yet sent is skipped as overtaken. Needs the outbox's `repeatKey` column; not on a `before` producer, nor with `batchMinutes`. |
| `repeat` | `true`: one message for each change it hears of, not one for the row for ever ("Resend tickets" twice is two messages). Only on an `onChange` producer, and not with `repeatBy` or `batchMinutes`. |
| `was` | 1–8 columns of the changed row kept as they were before the change (a stay's old dates, its old total), read by the template as `{{was.<column>}}` in every form the column has. On an `onChange` producer, and on an `onDelete` producer, where they are the removed row's own values; needs the outbox's `was` column. Never a secret, personal, code, share-code, withheld or typed-code column. |
| `batchMinutes` | 1–240: one message per linked row in each window of this many minutes. The first event opens a message due at the window's end; every event while it still waits is taken in by it (five versions posted in ten minutes make one email). The window's end is its due, so it takes no `due`; it may still be dropped (`dropWhen`) or overtaken (`supersede`) while it waits. Not on a `before` producer. |
| `onSent` | `{ "table", "via"?, "set" }`: a change made once the message has gone. Without `via`, `table` is the row the message is about; with it, `via` is that row's foreign key to `table`. `set` maps columns to values (`null` empties a nullable column). |
| `payments` | `on` or `off`: queued only while the app takes payments online for the row the message is about, or only while it does not. See [Mail that follows payments](https://docs.adminium.dev/reference/manifest/#mail-that-follows-payments). Needs Adminium 0.3.62. |

#### Mail that follows payments

A producer with `payments: "on"` is queued only while the app takes payments online for the row the
message is about — what [`GET /public/payments/available`](https://docs.adminium.dev/reference/manifest/#paying-from-the-apps-own-customer-screens)
answers its customer, for that row's table: the app's payable switched on, a payment service live,
the pay address reachable, payments not paused or switched off by the operator. `payments: "off"`
is queued only while it does not. It is judged when the message is queued, beside `gate`, `module`
and `optIn`; a message already waiting (`holdSeconds`, `due`) is not judged again, and its pay
blocks follow `{{pay_url}}` when it goes.

Two producers of one event, one `on` and one `off`, each with its own template, send one mail
whichever way the shop is set, each with its own subject and preheader:

```json
"producers": [
  { "kind": "order-unpaid",   "link": "order_id", "onCreate": { "table": "orders" }, "payments": "on", "holdSeconds": 3600,
    "dropWhen": [{ "column": "status", "eq": "paid", "reason": "paid" }] },
  { "kind": "order-received", "link": "order_id", "onCreate": { "table": "orders" }, "payments": "off" }
]
```
