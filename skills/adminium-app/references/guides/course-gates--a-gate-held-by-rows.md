<!-- produced from apps/docs/src/content/docs/guides/apps/course-gates.md § A gate held by rows; do not edit -->

# Courses held by enrolments, credits and classes: A gate held by rows

```json
{
  "table": "lessons",
  "methods": ["GET"],
  "select": ["id", "course_id", "title", "opens_at", "drip_days", "video"],
  "level": "verified",
  "filters": [{ "column": "opens_at", "op": "not-after-now", "orEmpty": true }],
  "files": ["video"],
  "holds": {
    "rows": [
      {
        "table": "enrolments",
        "by": "person_id",
        "where": [
          { "column": "state", "in": ["active"] },
          { "column": "class_id", "empty": true },
          { "column": "ends_at", "notBefore": "now", "orEmpty": true }
        ],
        "match": { "column": "course_id", "row": "course_id" },
        "after": { "from": "starts_at", "days": "drip_days" }
      },
      {
        "table": "course_unlocks",
        "by": "person_id",
        "where": [
          { "column": "recalled_at", "empty": true },
          { "column": "membership_id", "member": { "table": "memberships" } }
        ],
        "match": { "column": "course_id", "row": "course_id" }
      }
    ]
  }
}
```

Each source in `rows` (up to eight) is a table of the app's own whose rows hold the gate for a
person. Any one source is enough, and so is the `membership` source beside them.

| Key | Meaning |
|---|---|
| `table` | The table of held rows: enrolments, credits spent, applications, class places. |
| `by` | Its column naming the person: a link to the identity table of the key's sign-in entry. |
| `where` | One to six conditions the held row must meet (all of them). |
| `match` | `column` of the held row, `row` of the gated row: only gated rows whose `row` is a value the person's held rows carry in `column`. Without `match`, any held row opens every row of the entry. |
| `match.through` | One to three link tables between them (see [below](https://docs.adminium.dev/guides/apps/course-gates/#through-link-tables)). |
| `after` | Drip: `from` is a date or time column of the held row, `days` a whole-number column of the gated row. A gated row opens once that many whole days have passed since `from`; an empty `days` opens it at once. Needs `match`. |

### Conditions

| Condition | The held row meets it when |
|---|---|
| `{ "column", "in": [...] }` | the column holds one of up to eight values. |
| `{ "column", "empty": true \| false }` | the column is empty (`true`) or holds a value (`false`). |
| `{ "column", "notAfter": "now" \| "today", "orEmpty"? }` | the date or time has come: no later than now, or than today in the venue's zone. `orEmpty: true` also lets an empty column through. |
| `{ "column", "notBefore": "now" \| "today", "orEmpty"? }` | the date or time has not passed: an end still ahead. |
| `{ "column", "member": { "table", "plans"? } }` | the column names a membership row of a member table of the app's [`memberships`](https://docs.adminium.dev/guides/memberships/) that is current now, and is the signed-in person's own. `plans` limits it to some plans. |

A credit that came from a membership counts only while that membership is current, and only if it
is the person's own: a credit pointing at somebody else's membership opens nothing.

### Through link tables

```json
"match": {
  "column": "programme_id",
  "row": "course_id",
  "through": [
    { "table": "programmes", "from": "id", "to": "id",
      "where": [{ "column": "starts_on", "notAfter": "today" }, { "column": "ends_on", "notBefore": "today", "orEmpty": true }] },
    { "table": "programme_courses", "from": "programme_id", "to": "course_id" }
  ]
}
```

Each hop takes the values carried so far, finds that table's rows whose `from` holds one (and that
meet its own `where`), and carries on with their `to`. The last values are matched with the gated
row's `row`. Above, an accepted application opens the programme's courses between the programme's
dates. A class's releases work the same way:

```json
{ "table": "class_members", "by": "person_id", "where": [{ "column": "left_on", "empty": true }],
  "match": { "column": "class_id", "row": "id",
             "through": [{ "table": "class_releases", "from": "class_id", "to": "lesson_id",
                           "where": [{ "column": "opens_at", "notAfter": "now" }] }] } }
```

### In order: `requires`

```json
"requires": [{
  "table": "lesson_prerequisites", "column": "lesson_id", "row": "id", "needs": "needs_lesson_id",
  "done": { "table": "progress", "by": "person_id", "column": "lesson_id",
            "where": [{ "column": "completed_at", "empty": false }] }
}]
```

Every requirement (up to four) holds beside the sources. A gated row stays shut while a row of
`table` names it (`column` = its `row`) and `needs` a row the person has not done: no row of
`done.table` of theirs (`by`) names it in `done.column` and meets `done.where`.

### Released for everyone: filters

An entry's filter can keep rows whose moment has come, in the venue's zone:

| Filter | Rows it keeps |
|---|---|
| `{ "column", "op": "not-after-now", "orEmpty"? }` | The date or time is no later than now; with `orEmpty: true`, an empty one too. |
| `{ "column", "op": "not-before-now", "orEmpty"? }` | The date or time is now or later. |

A lesson with an empty `opens_at` is open with its course; one with a time opens then. Staff open a
lesson early with a [state action](https://docs.adminium.dev/reference/manifest/#states) that sets `opens_at` to now.
