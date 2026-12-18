<!-- produced from apps/docs/src/content/docs/guides/apps/course-gates.md § Rows held through another: `via`; do not edit -->

# Courses held by enrolments, credits and classes: Rows held through another: `via`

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
