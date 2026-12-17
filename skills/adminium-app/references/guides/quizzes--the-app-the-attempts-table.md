<!-- produced from apps/docs/src/content/docs/guides/apps/quizzes.md § The app: the attempts table; do not edit -->

# Quizzes, their goes and their grading: The app: the attempts table

The app puts a `quiz` word on its attempts table:

```json
"attempts": {
  "quiz": {
    "by": { "addOn": "forms" },
    "needs": "quizzes",
    "host": "assignment_id",
    "form": "form_id",
    "person": "person_id",
    "number": "n",
    "state": "state",
    "started": "started_at",
    "ends": "ends_at",
    "handedIn": "handed_in_at",
    "score": "score",
    "scoreOf": "score_of",
    "copyHash": "copy_hash",
    "answers": "response_id",
    "essayWaiting": "essay_waiting",
    "kept": "answers",
    "passed": "passed",
    "fill": { "course_id": "course_id" },
    "rules": {
      "attempts": "attempts", "minutes": "minutes", "opens": "opens_at", "closes": "due_at",
      "openedLive": "opened_live_at", "draw": "pool_draw", "reveal": "reveal", "locked": "locked"
    },
    "extraTimeFrom": { "table": "class_members", "person": "person_id", "column": "extra_time", "via": ["class_id", "course_id"], "equals": "course_id" },
    "extension": { "table": "extensions", "person": "person_id", "host": "assignment_id", "until": "until", "while": { "column": "state", "in": ["granted"] } },
    "staffMoves": ["graded", "void"]
  }
}
```

| Key | Means |
|---|---|
| `by.addOn` | The forms add-on that holds the questions. |
| `needs` | The app's feature that turns quizzes on; while it is off, or the add-on is not attached, every quiz reads "unavailable". |
| `host` | The attempts table's link to the row the rules are on. |
| `form` | That host row's link into the add-on's forms (a text column with `rules.addOnLink`). |
| `person` | The link to the student, through which the app's own entries claim a go. |
| `number`, `state`, `started`, `ends`, `handedIn` | The go's number (1, 2, …), its state and its three moments. |
| `score`, `scoreOf`, `passed` | The points, what they were out of, and the pass by the key's pass mark. |
| `copyHash` | The hash of the copy the go was drawn: the questions and the key as they were. |
| `answers` | A link to the forms add-on's answers row for the go (text). |
| `essayWaiting` | Yes while a question waits for a person's points. |
| `extraTime` | The student's extra time, copied at start. |
| `kept` | The answers handed in, kept on the app's row too (a `json` column). |
| `fill` | Columns of the go copied from the host at start: the go's column to the host's. |
| `rules` | Columns of the host: `attempts` (required), `minutes` (the time limit), `opens` and `closes` (the window; empty is no bound), `openedLive` (a teacher's "open now", before `opens`), `draw` (how many questions a go draws; empty asks every one), `reveal` (`after_close`, `after_hand_in` or `never`), `locked` (stamped yes at the first go). |
| `extraTimeFrom` | A percentage of extra time per student, on a row whose `person` is the student and whose value along `via` equals the host's `equals`; the largest found counts. |
| `extension` | A row naming the student and the host whose `until` moves the close for that student, while `while` holds. |
| `staffMoves` | The states staff may move a go to (`graded`, `void`); never `open`, `handed_in` or `scored`. |

The state column holds at least `open`, `handed_in`, `scored` and `void`; the app's own state
moves say the rest. Every column the word names but the host's rules is the quiz door's: no
other writer (a person on a page, a bulk edit, an import, an undo, a rule, an API key, the
assistant, a public entry) makes, deletes or changes one, `403 QUIZ_DOOR_ONLY`, except a staff move
of the state into `staffMoves`. The app's own entries on the attempts table should leave out the
score, the copy's hash and the kept answers: the quiz door shows them by the reveal rule.
