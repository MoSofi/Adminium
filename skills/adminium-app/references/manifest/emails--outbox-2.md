<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Emails — outbox; do not edit -->

# Manifest spec: Emails — outbox

**Producers.** Each has a `kind` (a key of `kinds`) and a `link`, the outbox's foreign-key column
that points at the row the message is about and must be one of `links`. Optionally `module`, the
[part](https://docs.adminium.dev/reference/manifest/#parts) of the app the email belongs to (nothing is queued while it is off), `gate` and
`optIn: true` (needs `recipient.optIn`: a person who opted out gets nothing). `gate: "enabled"`
pauses the producer while the settings row's `settings.enabled` bool is false;
`gate: { "setting": { "table", "column" } }` pauses it while that bool of the settings row is false,
so each notice can have its own switch; `gate: { "feature": "<id>" }` sends only while one of the
app's [`addOns.features`](https://docs.adminium.dev/reference/manifest/#add-ons) is on (a receipt, while Invoices & Receipts is attached);
`gate: { "feature": "<id>", "setting": { "table", "column" } }` queues only while both hold: the
feature is on AND that bool of the settings row is true (a receipt, while Invoices & Receipts is
attached and the manager's switch is on). Each half is checked as it is alone. Every gate is judged
when the message is queued: a message already waiting (held, or due later) still goes when the
gate closes after it was queued, unless its `dropWhen` drops it. A message of the kind sent from a
[new link](https://docs.adminium.dev/reference/manifest/#a-rows-own-link) or a "Send it again" is judged by the same gate, and a kind held for
approval (`hold: true`) cannot be sent from a link at all. Then exactly one of:

| Producer | Shape | Queues a row |
|---|---|---|
| `onCreate` | `{ "table", "via"?, "where"? }` | When a row of the table is created. |
| `onChange` | `{ "table", "via"?, "column", "to", "where"? }` | When the column changes to `to`, a value or a list of 1–16 values. A column a total moves after the save is heard only as a formula over it marked `"announce": true` (any other is refused, for both forms): a learner's progress moves the enrolment's count, and nobody saves the enrolment. |
| `onChange` | `{ "table", "via"?, "columns", "changed": true, "where"? }` | When any of 1–8 columns changes, compared with the row as it was stored (a stay's dates, whatever they became). Numbers compare as numbers and dates by day. |
| `onDelete` | `{ "table", "where"? }` | When a row of the table is removed, by anyone: one message for each removal, written once the row is gone. See [A row that is removed](https://docs.adminium.dev/reference/manifest/#a-row-that-is-removed). Needs Adminium 0.3.28. |
| `before` | `{ "table", "at", "lead", "where"? }` | A lead time before `at`, a `timestamptz` of the row: a reminder. `lead.at` (`"HH:MM"`) sends it at that wall time on the venue's day the lead reaches: 24 hours before a 20:00 show, at 09:00, is 09:00 the day before. |

With `via`, the source is a **child** row and the message is about the row its foreign key `via`
points at: a version posted to a deliverable makes a message linked to the deliverable, and
addressed through it. `link` then points at that parent's table.

#### By the clock

`every` queues a message on a schedule instead of on a write: every day at `at` (`"HH:MM"` on the
venue's clock), or once a week on `day` (`monday` … `sunday`), one message about each row of
`table` that meets `where` then; with `each` or `staff`, one to each of the people reached.

```json
{ "kind": "guardian-week", "link": "link_id",
  "every": { "table": "guardian_links", "day": "monday", "at": "08:00", "where": { "column": "state", "eq": "active" } },
  "each": { "from": "id", "through": [{ "table": "guardian_links", "from": "id", "to": "guardian_id" }] } },
{ "kind": "questions-waiting", "link": "course_id",
  "every": { "table": "courses", "at": "08:00", "where": { "column": "has_questions", "eq": 1 } },
  "staff": { "from": "id", "through": [{ "table": "course_staff", "from": "course_id", "to": "staff_id" }],
             "user": { "table": "staff", "column": "user_id" } } }
```

The moment is kept in the outbox's `due` column (the outbox names one), so each row, and each
person, gets one message each time however often the minute scan runs. A moment that passed while
the server was away is sent within the day after it, never later. A digest's figures are columns
of the row the message is about (a course's total of questions waiting, a rollup; `has_questions`,
a formula of it that is 1 or 0, for `where`), read by the template as any other. At most 5000 rows a time; past that the rest wait for the next. It takes
none of `due`, `batchMinutes`, `holdSeconds` and `repeatBy`. Needs Adminium 0.4.0-rc.19 (the word
`outbox.every`).

#### A row that is removed

`onDelete` writes a message when a row of `table` is removed: from the dashboard, by a bulk
removal (one message a row), from an app's own screen, or through a public entry that may delete.
`where` is judged on the row as it was. The row is gone when the message is written, so:

- the message's `link` (the outbox's link to that table) is **empty**, and nothing is read from the
  row again. What the template says of it comes from `was`: `{{was.starts_at.date}}`. The outbox's
  other links are filled from the removed row as on any message (the contact and the deal a visit
  named), so `{{contact.name}}` and `{{deal.name}}` read as usual;
- it goes to the outbox's recipient, found through those links, or to `recipient.column`, an
  address the removed row held. That address is read once, as the row goes, and kept in the
  message's own address column and nowhere else; the name beside it is not kept, so
  `{{recipient.first_name}}` is empty for such a message;
- it takes none of `hold`, `due`, `batchMinutes`, `holdSeconds`, `dropWhen`, `supersede`,
  `repeatBy`, `onSent` and `replyTo`: each reads the row again after the message is written. A
  reply goes to the outbox's own `settings.replyTo`, when it has one;
- each removal is its own message. A sample row, a row taken back by an undo of its creation, and
  a child row removed inside its parent's own save write none.

**A row is never held by its messages** (from Adminium 0.4.0-rc.19 for every table an outbox links;
before it only for a table an `onDelete` producer names, and others were refused with `409`). As a
row goes, every message that named it through any link of the app's outbox loses that link and stays in the log with what it kept, and one that had not
gone yet (queued, or held) is skipped with the reason `no-longer-needed`. A `skipReason` column
that is an enum therefore offers `no-longer-needed`. This holds for every removal made through
Adminium, also while the app is switched off; a row removed by SQL of your own is still refused by
the database while a message names it. Nothing is altered in the database for it, so an install
made before this word gets it with the update that adds the producer.

A table whose rows [expire](https://docs.adminium.dev/reference/manifest/#rows-that-expire) (an add-on's) is never held by its messages either,
with no producer to name it: every link of every outbox that points at it lets go the same way, on
its daily expiry and on every other removal made through Adminium (a staff delete, a shopper
deleting their own draft). A message already sent stays in the log as it was sent (its kind, its
address, when it went), naming no row; one not sent yet is skipped, never sent about a row that is
gone. Needs Adminium 0.3.43.

```json
{ "kind": "visit-cancelled", "link": "visit_id",
  "onDelete": { "table": "visits" },
  "was": ["starts_at", "place"] }
```

A producer may also say:
