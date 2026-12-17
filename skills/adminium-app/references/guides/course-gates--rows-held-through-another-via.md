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
`holds` (not itself held through another) decides, with its own filters. A row held through another
is held by that row alone.

`changes: true` gates updates, replaces and deletes too: only a held row is changed, and a change
never moves it to another row (`400 PUBLIC_WRITE_REFUSED`). The entry then needs `PATCH`, `PUT` or
`DELETE`, and without `POST` lists none of its held columns as `writable`.

An entry with `holds` may serve its `files`: a lesson's video goes only to someone who holds the lesson.
