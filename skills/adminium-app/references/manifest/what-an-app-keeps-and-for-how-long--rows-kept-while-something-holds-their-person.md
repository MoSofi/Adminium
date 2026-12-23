<!-- produced from apps/docs/src/content/docs/reference/manifest.md § What an app keeps, and for how long — Rows kept while something holds their person; do not edit -->

# Manifest spec: What an app keeps, and for how long — Rows kept while something holds their person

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
- **Said first, deleted a week later**, as in [What waits a week](https://docs.adminium.dev/reference/manifest/#what-waits-a-week). A row's day is the day the last of them ended, or its own
  if that is later. So a membership that ended thirty days ago lets the notes go that night, and one a script or an imported file ended on a day long
  past is said first, and can be put right. When more than a tenth of the class, and more than five rows, would go in one night, they are said first
  too: a script that ended everybody's membership by mistake looks like that thirty days later.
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
