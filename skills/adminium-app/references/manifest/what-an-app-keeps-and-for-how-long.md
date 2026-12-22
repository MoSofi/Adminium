<!-- produced from apps/docs/src/content/docs/reference/manifest.md § What an app keeps, and for how long; do not edit -->

# Manifest spec: What an app keeps, and for how long

`recordClasses` groups the app's tables into classes, each kept for one period and then dealt
with one way: a person's documents kept two years from the day they left, then deleted. The owner
may change a class's period on the install; how it ends stays the app's.

```json
"recordClasses": [
  { "key": "personnel-file",
    "label": { "en-US": "Personnel file" },
    "tables": ["employee_documents", "employee_notes"],
    "person": { "employee_documents": "employee_id", "employee_notes": "employee_id" },
    "keep": { "n": 2, "unit": "years", "from": ["employee_id", "left_on"] },
    "then": "delete" },
  { "key": "payroll",
    "label": { "en-US": "Payroll" },
    "tables": ["pay_lines"],
    "person": { "pay_lines": "employee_id" },
    "keep": { "n": 10, "unit": "years", "from": ["paid_on"] },
    "then": "empty", "empties": ["note"], "law": "tax" }
]
```

| Field | Required | Rule |
|---|---|---|
| `key` | yes | kebab-case, at most 60 characters, once per app. |
| `label` | yes | A keyed label: the class's name on the owner's screens. |
| `what` | no | A keyed label: what the class holds, in a sentence. |
| `tables` | yes | 1–24 of the app's tables. A table is in one class at most. |
| `person` | no | For each of `tables`, the column linking a row to its person, so a hold on somebody keeps their rows. Left out: the class's rows belong to no person (below). |
| `keep` | yes | `{ "n", "unit", "from", "while"? }`: `n` (1–1200) `days`, `months` or `years` from `from`, a path of 1–4 steps read from a row: links (`fk`), and last a `date` or `timestamptz` column. A row whose date is empty is never due. |
| `then` | yes | `delete` (the row goes), `empty` (the `empties` columns are blanked and the row stays) or `bundle` (the class is one unit, judged from its first table, such as a leave year and what was counted in it, and removed whole). |
| `empties` | for `empty` | 1–64 columns to blank, each allowing no value on every table of the class. Only with `"then": "empty"`. |
| `law` | no | `tax`, `health`, `contract` or `safety`: the law keeps these rows, so an erasure leaves them until the period ends. See [Kept by law](https://docs.adminium.dev/reference/manifest/#kept-by-law). |

A `delete` or `empty` class is swept table by table, so `from` must lead to a date from each of its
tables. Needs Adminium 0.3.80.

### Rows kept while something holds their person

Staff's notes about a member may hold what nobody should keep once the member has left, and no column says when that was:
a membership ended, a pack ran out, a last class was attended. `while` lists what holds a person. Their rows stay as long as one of
them does, and go `n` after the last of it ended.

```json
{ "key": "notes",
  "label": { "en-US": "Notes about members" },
  "tables": ["notes"],
  "person": { "notes": "person_id" },
  "keep": { "n": 30, "unit": "days", "from": ["created_at"],
    "while": [
      { "table": "memberships", "person": "person_id",
        "open": { "column": "status", "in": ["pending", "active", "past_due", "paused", "ending"] }, "ended": "ended_at" },
      { "table": "order_lines", "person": "for_person_id",
        "until": { "via": "order_id", "from": "paid_at", "days": "valid_days" } },
      { "table": "bookings", "person": "person_id", "until": "starts_at",
        "open": { "column": "state", "in": ["booked", "attended"] } } ] },
  "then": "delete" }
```

Each entry reads as one of [`health.kept.by`](https://docs.adminium.dev/reference/manifest/#health-questions). The period runs from the end of the last of them, or from `from` if
that is later: a row is never younger than the period when it goes. Somebody who comes back holds their rows again. It is asked every night, on the business's calendar. A row that names nobody
stays, and so does a row of somebody on hold (**Privacy → Records**).

- **Nothing goes on a guess.** Rows about somebody none of these ever held stay: their membership may only not be brought in yet. So do rows about
  somebody one of these stopped holding on no day it says. An app that adds its `ended` column in an update fills it for the rows that ended before, or their
  people's rows are never deleted. Rows about people who never had anything are for somebody to delete by hand.
- **Counted first, deleted a week later.** The first night after the app is installed, or after the class or its period is changed, only counts. So does a
  night that finds more to delete than was said, after a file was imported into one of these tables, or by more than a tenth of the class's rows (and
  more than five) within seven days. **Record keeping** then shows how many rows would go and from which day, the audit log has a line
  (`privacy.records.counted`), and everybody who may change the period gets a notice. A week on they go, unless the data was put right or the
  period made longer.
- **No copy is left.** There is no undo and no removed row's history, and the row's values are taken out of the audit log. The log still
  says who changed which row and when, and one line says how many rows went, never whose. A row somebody deletes by hand before then
  leaves its values in the log for the log's own time, so mark such a column [`personal`](https://docs.adminium.dev/reference/manifest/#column-rules): the log never holds it.
- **What cannot be read deletes nothing.** A source that is not there any more fails the class for that night, and **Privacy → Records**
  says so.
- **The owner may change the period**, to a week at least.

A list that leaves something out deletes too soon, so the check refuses what it can know:

| Refused | Why |
|---|---|
| Less than 7 days | A membership that lapses over a weekend is paid on Monday. |
| The app's [memberships](https://docs.adminium.dev/guides/memberships/) left out of `while`, or one of their running states left out of `in` | Somebody who is still a member would count as gone. |
| A value the column does not have, a table of other people, or the class's own table in `while` | A slip in a word would leave nobody held. |
| `law`, or a table with `keep` | What the law keeps is kept for the law's time. |
| A `money` column, a number without gaps, legal texts, a file | The books, or bytes that would outlive the row. |
| A table that payments, memberships, documents, a posting or any other rule names, that another table links to, or that a total is worked out from | Its rows count for something else. |

Needs Adminium 0.4.9 (the word `recordClasses.while`).

### Rows that belong to no person

A class without `person` keeps rows that are nobody's: a class's recordings, removed on their day.
They are swept as any class's, and no hold keeps them, since a hold is placed on a person. Such a
class neither bundles (`then: "bundle"` is a person's year) nor names a `law`.

```json
{ "key": "recordings",
  "label": { "en-US": "Recorded live classes" },
  "tables": ["recordings"],
  "keep": { "n": 1, "unit": "days", "from": ["remove_on"] },
  "then": "delete" }
```

Needs Adminium 0.4.0-rc.17 (the word `recordClasses.noPerson`); an earlier Adminium refuses a class
with no `person`.
