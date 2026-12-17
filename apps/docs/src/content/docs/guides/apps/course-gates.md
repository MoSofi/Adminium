---
title: Courses held by enrolments, credits and classes
description: How an app opens lessons only to the people who hold their course — an enrolment, a membership's credit, a programme, a class — with lessons released, dripped and taken in order, progress kept on held lessons only, completion worked out on the server, and enrolment kept to the people allowed to enrol.
---

A school sells a course, gives one with a membership's credit, admits people to a programme and
teaches classes. Each lesson should open only to someone who holds its course, only once it has
opened, and only after the lesson before it is done. The app says how in the lesson entry's
[`holds`](/guides/memberships/#members-only-entries). Adminium answers each read and write from
the app's own rows and its membership records, in the venue's time zone.

Everything on this page needs Adminium 0.4.0-rc.16 (see [the table below](#which-adminium-each-word-needs)).

## A gate held by rows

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
| `match.through` | One to three link tables between them (see [below](#through-link-tables)). |
| `after` | Drip: `from` is a date or time column of the held row, `days` a whole-number column of the gated row. A gated row opens once that many whole days have passed since `from`; an empty `days` opens it at once. Needs `match`. |

### Conditions

| Condition | The held row meets it when |
|---|---|
| `{ "column", "in": [...] }` | the column holds one of up to eight values. |
| `{ "column", "empty": true \| false }` | the column is empty (`true`) or holds a value (`false`). |
| `{ "column", "notAfter": "now" \| "today", "orEmpty"? }` | the date or time has come: no later than now, or than today in the venue's zone. `orEmpty: true` also lets an empty column through. |
| `{ "column", "notBefore": "now" \| "today", "orEmpty"? }` | the date or time has not passed: an end still ahead. |
| `{ "column", "member": { "table", "plans"? } }` | the column names a membership row of a member table of the app's [`memberships`](/guides/memberships/) that is current now, and is the signed-in person's own. `plans` limits it to some plans. |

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
lesson early with a [state action](/reference/manifest/#states) that sets `opens_at` to now.

## Rows held through another: `via`

A learner's progress is theirs, and only on lessons they hold:

```json
{
  "table": "progress",
  "methods": ["GET", "POST", "PATCH"],
  "select": ["id", "lesson_id", "seconds", "completed_at"],
  "writable": ["lesson_id", "seconds"],
  "claimedBy": { "table": "customers", "column": "person_id" },
  "level": "verified",
  "holds": { "via": { "column": "lesson_id", "table": "lessons" }, "changes": true }
}
```

`via` holds a row through the row its `column` names: the key's one `GET` entry of `table` with
`holds` (not itself held through another) decides, with its own filters. A row held through another
is held by that row alone.

`changes: true` gates updates, replaces and deletes too: only a held row is changed, and a change
never moves it to another row (`400 PUBLIC_WRITE_REFUSED`). The entry then needs `PATCH`, `PUT` or
`DELETE`, and without `POST` lists none of its held columns as `writable`.

An entry with `holds` may serve its `files`: a lesson's video goes only to someone who holds the lesson.

## What a browser may never write

The install refuses a manifest in which any public entry, on any key:

- writes or sets by default a column a source reads (`by`, `where`, `match`, `after.from`, a hop's
  columns, a requirement's columns): the enrolment's state, dates, course or person;
- makes, changes or removes a row of a link table a gate reads (`through`, `requires`, a plan's
  `cover`);
- makes a held row, unless every source reading that table asks for a column such a create leaves
  empty — nullable, with no default, written by no entry — and is not satisfied by empty. The
  learner's own progress row qualifies: its `completed_at` is the server's.

## Enrolling: the source door

Outside the public door, making a row of a source's `table`, or moving a column a source reads, is
for a person with the app's enrol right. An app gives it in a role:

```json
"roles": [{ "key": "registrar", "name": "Registrar", "permissions": ["holds:@:enrol", "table:@enrolments:create", "table:@enrolments:update"] }]
```

The dashboard, a bulk edit, an undo and a person's own import are asked; a person without the right
gets `403 FORBIDDEN` with `reason: "NO_HOLDS_ENROL_ACCESS"`. The Super Admin passes. Not asked: the
payments engine, the memberships door, the app's own rules and actions, and its sample rows. A
removal opens nothing, so the table's delete grant is enough. Writing the same value again is no
move. Only an app's role may give `holds:@:enrol`, and only when one of its entries holds by `rows`.

## Completion, worked out on the server

A lesson is complete when enough of it was watched, and a course when every lesson is. The app keeps
both in formulas and stamps, so no browser can claim either:

```json
{ "ref": "progress", "columns": [
  { "ref": "enrolment_id", "type": "fk", "references": "enrolments" },
  { "ref": "lesson_id", "type": "fk", "references": "lessons" },
  { "ref": "seconds", "type": "int", "nullable": true },
  { "ref": "minutes", "type": "int", "nullable": true, "rules": { "copy": { "via": "lesson_id", "from": "minutes" } } },
  { "ref": "reached", "type": "int",
    "rules": { "formula": { "if": [{ "gte": [{ "coalesce": ["seconds", 0] }, { "mul": [{ "coalesce": ["minutes", 0] }, 54] }] }, 1, 0] } } },
  { "ref": "completed_at", "type": "timestamptz", "nullable": true,
    "rules": { "stamp": { "set": "now", "on": { "column": "reached", "values": [1] } } } }
] }
```

```json
{ "ref": "enrolments", "columns": [
  { "ref": "lessons_of", "type": "int", "nullable": true },
  { "ref": "lessons_done", "type": "int", "nullable": true,
    "rules": { "rollup": { "from": "progress", "via": "enrolment_id", "count": true, "where": { "column": "reached", "eq": 1 } } } },
  { "ref": "complete", "type": "int", "nullable": true,
    "rules": { "formula": { "if": [{ "gte": [{ "coalesce": ["lessons_done", 0] }, { "coalesce": ["lessons_of", 1] }] }, 1, 0] }, "announce": true } },
  { "ref": "completed_at", "type": "timestamptz", "nullable": true,
    "rules": { "stamp": { "set": "now", "on": { "column": "complete", "values": [1] } } } }
] }
```

A stamp that watches a formula fires once the formulas are worked out, and one that watches a
column a total moves fires when the total settles. `"announce": true` on `complete` tells the move
once the save has committed: to rules, to the app's [emails](/guides/apps/emails/) and to open
screens, as a change of the enrolment nobody made by hand. An outbox producer with
`"onChange": { "table": "enrolments", "column": "complete", "to": [1] }` sends the certificate mail.
A save that moves the total but not `complete` tells nothing.

## More public entries

An app may declare up to 128 `publicAccess` entries (64 before 0.4.0-rc.16): a school's site reads
courses, lessons, quizzes, classes and its people's own rows each through entries of their own.

## Which Adminium each word needs

| What the manifest uses | From |
|---|---|
| A `holds` condition other than `in`, more than four, `through` or `after` | 0.4.0-rc.16 |
| `holds.requires`, `holds.via`, `holds.changes` | 0.4.0-rc.16 |
| `files` on an entry with `holds` | 0.4.0-rc.16 |
| The filters `not-after-now` and `not-before-now` | 0.4.0-rc.16 |
| More than 64 `publicAccess` entries | 0.4.0-rc.16 |
| `holds:@:enrol` in a role | 0.4.0-rc.16 |

The first `holds` (a membership, `rows` with `in` conditions) needs 0.4.0-rc.13, as before.
