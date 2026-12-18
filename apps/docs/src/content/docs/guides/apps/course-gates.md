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
`holds` decides, with its own filters. A row held through another is held by that row alone.

That entry may itself be held through one more (0.4.0-rc.19): a report is held through its post,
and the post through its course. Two steps at most; a third is refused at install. Each step reads
the keys the step above holds (up to 5000, as every list the gate builds): a learner whose courses
hold more posts than that cannot report the oldest ones.

### A course's own rows, through the course

One gated read of the courses a person holds writes the gate once, and the course's posts, rooms
and work are held through it. Beside the catalogue anyone reads, that is a second entry of the same
table, so each is named (`name`, unique on its key), and an entry naming its parent says which
(0.4.0-rc.19):

```json
{ "table": "courses", "name": "catalogue", "methods": ["GET"], "select": ["id", "title"],
  "filters": [{ "column": "state", "op": "eq", "value": "published" }] },
{ "table": "courses", "name": "held", "methods": ["GET"], "select": ["id", "title"], "level": "verified",
  "holds": { "rows": [{ "table": "enrolments", "by": "person_id", "where": [{ "column": "state", "in": ["active"] }],
                        "match": { "column": "course_id", "row": "id" } }] } },
{ "table": "modules", "methods": ["GET"], "select": ["id", "course_id", "title"],
  "visibleWith": { "table": "courses", "via": "course_id", "entry": "catalogue" } },
{ "table": "posts", "methods": ["GET"], "select": ["id", "course_id", "body", "author_name"], "level": "verified",
  "holds": { "via": { "column": "course_id", "table": "courses", "entry": "held" } } },
{ "table": "reports", "methods": ["POST"], "select": ["id"], "writable": ["post_id", "reason"],
  "claimedBy": { "table": "customers", "column": "person_id" }, "level": "verified",
  "holds": { "via": { "column": "post_id", "table": "posts" } } }
```

A name is a handle only: the endpoints keep the addresses Adminium gives them (`courses`,
`courses_verified`). Unnamed, a child of a table two entries read is refused ("the parent is not
clear"), as before. The same gate written on each table instead (`holds.rows` on posts, rooms and
work, each matching the table's own `course_id`) works too, and is the way for a table whose rows
are a class's rather than a course's.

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

## Enrolling from the page: the enrol door

A learner enrols themself on a free course, or spends a credit of their membership, through
Adminium's door, never by writing the enrolment (0.4.0-rc.19). The door sits on the person's own
read of their enrolments:

```json
{ "table": "enrolments", "methods": ["GET"], "select": ["id", "course_id", "state", "way"],
  "claimedBy": { "table": "customers", "column": "person_id" }, "level": "verified",
  "enrol": {
    "target": { "column": "course_id", "where": [{ "column": "state", "in": ["published"] }] },
    "values": { "state": "active" },
    "at": "starts_at",
    "free": { "where": [{ "column": "free_signup", "in": [true] }], "values": { "way": "free" } },
    "credit": {
      "where": [{ "column": "credit_able", "in": [true] }],
      "membership": { "table": "memberships" },
      "plan": { "table": "membership_plans", "credits": "credits", "where": [{ "column": "covers", "in": ["credits"] }] },
      "unlocks": { "table": "course_unlocks", "by": "person_id", "target": "course_id", "membership": "membership_id",
                   "period": "period", "where": [{ "column": "recalled_at", "empty": true }] },
      "values": { "way": "credit" }
    }
  } }
```

`POST /api/v1/public/enrol/<ref>/<course>` with `{ "way": "free" }` or `{ "way": "credit",
"membership"?: "<member row key>" }` (`enrol(ref, id, input)` in the public client):

- **free**: the course holds `target.where` and `free.where`; the enrolment is written with
  `values`, the way's `values`, the person, the course and `at` stamped now.
- **credit**: the course holds `credit.where`; a membership of the person's own (Adminium's record,
  live, or test while they rehearse) is current, its plan holds `plan.where` (and, with `cover`, its
  link table names the course), and it has spent fewer of this month's credits (`unlocks` of it
  with this `period`, `YYYY-MM` on the venue's clock, holding `unlocks.where`) than the plan's
  `credits`. A credit row is written, then the enrolment if there is none. A credit of a current
  membership already opening the course spends nothing. Two asks racing for the last credit keep
  one: the later row is taken back and refused.
- `person`: conditions on the person's own row (`[{ "column": "minor", "in": [false] }]`): unmet,
  nothing is written.
- An enrolment already there is answered (`200`, `created: false`); one whose `values` no longer
  hold (an enrolment the school ended) is refused (`exists`).

Refusals are `409 PUBLIC_ENROL_REFUSED` with `params.reason` `way`, `person`, `membership`, `plan`,
`credits` or `exists`; a course the door's `target.where` leaves out answers `404`. The person and
the course must be `unique` together on the enrolments table. The rows go through the write
service: formulas, totals, stamps, rules and emails run as for any row.

A credit enrolment opens the course through its credit row, which stops counting when the
membership lapses. An enrolments source in the gate that opens on the credit's enrolment by
itself would keep the course open for good, so the install refuses it: leave the credit's
enrolments out of that source (`{ "column": "way", "in": ["paid", "free", "office"] }`). A credit
asked for a course the learner holds another way spends nothing (`200`, `created: false`); one
asked for a course whose enrolment the school ended is refused (`exists`); one whose earlier credit
lapsed is spent again, and the enrolment kept. The entry's `requireSetting` and `requirePayments`
hold for the door as for a create (`403 PUBLIC_SWITCHED_OFF`).

## Completion, worked out on the server

A lesson is complete when enough of it was watched, and a course when every lesson is. The app keeps
both in formulas and stamps, so no browser can claim either:

```json
{ "ref": "progress", "columns": [
  { "ref": "course_id", "type": "fk", "references": "courses",
    "rules": { "copy": { "via": "lesson_id", "from": "course_id", "mode": "always" } } },
  { "ref": "enrolment_id", "type": "fk", "references": "enrolments", "nullable": true,
    "rules": { "linkBy": { "table": "enrolments", "on": [{ "column": "person_id", "equals": "person_id" },
                                                          { "column": "course_id", "equals": "course_id" }] } } },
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

A learner's own save never names the enrolment: `linkBy` (0.4.0-rc.19) fills the link with the one
enrolment whose `person_id` and `course_id` are the row's, on a create and whenever one of them
moves. The `on` columns are a unique key of the matched table, so it is one row or none. Progress
saved before its enrolment was written is linked by a job once the enrolment is made, and a moved
enrolment lets go of the progress that no longer matches; each through the write service, so the
total settles. A writer's own value for the link is dropped (an import and an undo keep theirs), no
public entry may list it, and no `copy` may read through it.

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
| An entry's `name`, `visibleWith.entry`, `holds.via.entry` | 0.4.0-rc.19 |
| A row held through two others (`via` through a `via`) | 0.4.0-rc.19 |
| `enrol` on an entry | 0.4.0-rc.19 |
| `rules.linkBy` | 0.4.0-rc.19 |
| The formulas `shortName` and `initials` | 0.4.0-rc.19 |

The first `holds` (a membership, `rows` with `in` conditions) needs 0.4.0-rc.13, as before.
