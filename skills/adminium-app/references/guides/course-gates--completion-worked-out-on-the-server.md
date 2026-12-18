<!-- produced from apps/docs/src/content/docs/guides/apps/course-gates.md § Completion, worked out on the server; do not edit -->

# Courses held by enrolments, credits and classes: Completion, worked out on the server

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
once the save has committed: to rules, to the app's [emails](https://docs.adminium.dev/guides/apps/emails/) and to open
screens, as a change of the enrolment nobody made by hand. An outbox producer with
`"onChange": { "table": "enrolments", "column": "complete", "to": [1] }` sends the certificate mail.
A save that moves the total but not `complete` tells nothing.
