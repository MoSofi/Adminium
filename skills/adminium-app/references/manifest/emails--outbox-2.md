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
| `before` | `{ "table", "at", "lead", "where"?, "madeAt"? }` | A lead time before `at`, a `timestamptz` of the row: a reminder. `lead.at` (`"HH:MM"`) sends it at that wall time on the venue's day the lead reaches: 24 hours before a 20:00 show, at 09:00, is 09:00 the day before. |

With `via`, the source is a **child** row and the message is about the row its foreign key `via`
points at: a version posted to a deliverable makes a message linked to the deliverable, and
addressed through it. `link` then points at that parent's table.

#### A reminder, and a row made late

Whoever books this evening for tomorrow morning gets "Booked" at once, and the reminder of a day
ahead is due already: "See you tomorrow" would follow in the next minute. `madeAt` names the
columns that say when the row was made, or when its time was last set: 1 to 4 `timestamptz`
columns of the table. Where the newest of them is after the reminder's own moment, or within the
hour before it, no reminder is sent for that row at that time. Moved to a later time, it is
reminded of the new one.

```json
{ "kind": "day-before", "link": "booking_id",
  "before": { "table": "bookings", "at": "starts_at",
    "lead": { "via": "program_id", "table": "programs", "column": "remind_hours", "max": 168, "at": "17:00" },
    "where": { "column": "state", "eq": "booked" },
    "madeAt": ["booked_at", "time_set_at"] } }
```

An empty column says nothing, so a row that names no time at all is reminded as without the word.
Needs Adminium 0.4.17 (the word `outbox.beforeMadeAt`). An app that must run on an older one says
nearly the same with a formula column, and asks it in `where` (`{ "column": "reminds", "eq": 1 }`):

```json
{ "ref": "reminds", "type": "int", "nullable": true,
  "rules": { "formula": { "if": [{ "gt": [{ "hoursBetween": ["booked_at", "starts_at"] }, 24] }, 1, 0] } } }
```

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
a formula of it that is 1 or 0, for `where`), read by the template as any other. Every row that meets `where` gets its
message, however large the table: 5000 are written in one look, and the next minute goes on with the rest. It takes
none of `due`, `batchMinutes`, `holdSeconds` and `repeatBy`. Needs Adminium 0.4.0-rc.19 (the word
`outbox.every`).

From Adminium 0.4.14 (the word `outbox.everySetting`) `day` and `at` may each be read from the app's settings row, so the
business picks them: `"day": { "setting": { "table": "settings", "column": "weekly_day" } }`, an enum column of the seven
days, and `"at": { "setting": { … } }`, a text column holding `08:00`. A setting that is empty or cannot be read sends
none. A day or a time changed after this week's message went does not send that week's again.

#### Mail that holds only what its reader may read

A mail reads the database itself, so it can print what a page would refuse: a post of a group the reader has left, a
draft hidden a minute ago. From Adminium 0.4.14 a producer and a list are judged by a public entry, as the page is.

```json
"publicAccess": [{ "table": "comments", "name": "answers", "methods": ["GET"], "level": "verified",
                   "select": ["id", "body", "author_id", "post_id", "written_at"], "holds": { "…": "…" } }],
"outbox": { "producers": [
  { "kind": "answered", "link": "comment_id", "onCreate": { "table": "comments" },
    "each": { "from": "post_id", "through": [{ "table": "follows", "from": "post_id", "to": "person_id" }] },
    "readsAs": "answers",
    "except": [{ "is": "author_id" },
               { "table": "hidden_people", "person": "person_id", "other": "hidden_id", "is": "author_id" }] },
  { "kind": "weekly", "link": "person_id",
    "every": { "table": "people", "day": "monday", "at": "08:00", "where": { "column": "weekly_mail", "eq": 1 } },
    "onlyWithRows": true }
] }
```
