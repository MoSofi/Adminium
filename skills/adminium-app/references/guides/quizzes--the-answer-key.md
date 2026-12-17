<!-- produced from apps/docs/src/content/docs/guides/apps/quizzes.md § The answer key; do not edit -->

# Quizzes, their goes and their grading: The answer key

```json
{
  "v": 1,
  "questions": {
    "capital": { "kind": "one", "right": "paris" },
    "past":    { "kind": "short", "accepted": ["went"], "points": 2 },
    "why":     { "kind": "long", "points": 4 }
  },
  "pass": 50,
  "pools": [{ "questions": ["q1", "q2", "q3"], "ask": 2 }]
}
```

Each question of the quiz has an entry: `one` (`right`), `several` (`right`, and `partial` for
points per right pick less wrong ones), `short` (`accepted` words, `caseSensitive`), `number`
(`value`, `tolerance`) or `long` (a person grades it). `points` is 1 unless given, up to 100.
`pass` is the share of the points that passes, in percent.

Staff read and write it with `GET` and `PUT /api/v1/quiz-keys/:connectionId/:addOn/:form`, the
form's row key. Only a signed-in person who may change that form row (the forms table's update
grant, inside their reach) or the Super Admin; never an API key, and anyone else is answered `404`.
A `PUT` is checked against the quiz's draft (`422` with the issues). The audit log keeps the key's
hash, never the key.

Once a go was drawn from a quiz, its key, its published copy, its kind and the form itself are held:
`409 QUIZ_HAS_ATTEMPTS`. Close the quiz, or make a copy.
