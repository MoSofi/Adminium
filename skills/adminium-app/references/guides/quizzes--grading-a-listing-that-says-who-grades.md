<!-- produced from apps/docs/src/content/docs/guides/apps/quizzes.md § Grading: a listing that says who grades; do not edit -->

# Quizzes, their goes and their grading: Grading: a listing that says who grades

A course lists its teachers, each with whether they grade. The teacher role reads every go and mark
of its courses, and changes them only where the listing grades, with `listedWhile`:

```json
"limits": {
  "attempts": { "writable": ["state"], "writableValues": { "state": ["void"] },
                "rows": { "read": { "reach": "own" },
                          "update": { "reach": "own", "listedWhile": { "table": "course_staff", "column": "grades", "in": [true] } } } },
  "grades":   { "rows": { "read": { "reach": "own" },
                          "update": { "reach": "own", "listedWhile": { "table": "course_staff", "column": "grades", "in": [true] } } } }
}
```

`listedWhile` names a listing the table is read through (a `through` way of the table, or of a row
it hangs off) and what its row must hold to count: `in` some values, or `isNull`. It may name up to
four listings. A row the reach leaves out is not there to the person for that action (`404`); a new
mark under a course they do not grade is refused (`403`, reason `parent-not-theirs`). The listing's
own `while` holds as well, and the role editor says it in words.

The install refuses a role that may write the column its own `listedWhile` reads, on the listing
table, by a change or a new row: a teacher who keeps their own listing would tick its `grades` and
grade the course. Leave the column out of the role's `writable` and `creatable` there, or keep its
`writableValues` and `creatableValues` off the counted values.

A person who may change a go grades the questions the key leaves to a person:

| Route | Does |
|---|---|
| `GET /api/v1/quiz-attempts/:connectionId/:table/:id` | The go as drawn: each question, the answer, its worth and points, the right answer the scorer marks by, and which questions wait. |
| `PUT /api/v1/quiz-attempts/:connectionId/:table/:id/grades` | `{ "points": { "<question>": n } }`: points for questions a person grades, from 0 to their worth. |

`:table` is the attempts table's id and `:id` the go's key; both need the table's update grant and
the row inside the person's update reach, and never an API key. The go is scored again on its own
copy by the quiz door: it moves to `graded` once no question waits, its pass is set, and the forms
add-on's answers row takes the score. Points again move the score; the go stays graded. A go not
handed in (open or void) answers `409 QUIZ_NOT_GRADABLE`; points for a question the scorer marks,
or past its worth, `422`. The audit log keeps who gave which points.
