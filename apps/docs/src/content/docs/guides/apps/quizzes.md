---
title: Quizzes, their goes and their grading
description: How an app sets quizzes on its own rows, how a student takes one through its signed-in session, how Adminium draws, times, scores and reveals each go, who reads and writes the answer key, and who grades what a person marks.
---

A school sets a quiz on a lesson: three goes, twenty minutes, open for a week, answers shown once
the week is over. A student starts a go, answers, hands in and sees a score. A teacher of the course
reads every go, and grades the essays where their listing on the course says they grade. Adminium
keeps the key, draws each go's questions, keeps the time, scores the hand-in and refuses everything
that would let a student keep the better of two goes.

Everything on this page needs Adminium 0.4.0-rc.16.

## Where a quiz lives

A quiz is four things, each in one place:

| Part | Where | Written by |
|---|---|---|
| The questions | A form of kind `quiz` in a forms add-on (Forms & surveys): its draft and its published copy. A pool may hold more questions than a go asks. | Staff, in the add-on's builder |
| The answer key | Adminium's own store, never in the form, a table, a door, an export or a sample row | Staff who may change the form, through [the key route](#the-answer-key) |
| The rules | The app's row that links the form (the *host*: an assignment, a lesson's quiz) | Staff |
| Each go | A row of the app's attempts table | The quiz door alone |

The forms add-on's own doors never serve a quiz: its public form page, its answer route, a landing
page's form block, its preview and its pickers answer a quiz as not there. Its answers table keeps
one row per go handed in, and says how it went where the table has the columns: `score` and
`score_of`, `attempt` (the go's number), `passed` (empty while a question waits, or with no pass
mark) and `essay_waiting`. Each is filled again when a person grades the go.

## The app: the attempts table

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

## The quiz door

A student reaches a quiz through the host row's public entry, signed in on the app's people table
with a verified session (a code typed, a sign-in link or an account). The host's entry decides who
may read the row at all; the go is the student's own. When the host table is read through a gated
entry (`holds`, a claim, `visibleWith`) and also through an open one (a catalogue), the quiz opens
through the gated entry alone: through the open one it is `404`.

| Route | Does |
|---|---|
| `GET /public/records/:ref/:id/quiz` | The rules (`attempts`, `used`, `minutes`, `opensAt`, `closesAt`, `reveal`), the student's goes, the open one, and whether a go may start now (`start`, and `why` not). |
| `POST /public/records/:ref/:id/quiz/attempts` | Starts a go: `201` with it, or `200` with the one already open. |
| `GET /public/records/:ref/:id/quiz/attempts/:n` | The go, its questions as drawn (never the key) and the answers saved. |
| `PUT /public/records/:ref/:id/quiz/attempts/:n/answers` | Saves answers (their shape only) until the go's end. |
| `POST /public/records/:ref/:id/quiz/attempts/:n/hand-in` | Hands in, up to 30 seconds past the end, with the answers sent or saved; scores it. Twice is once. |
| `GET /public/records/:ref/:id/quiz/attempts/:n/result` | The score once scored or graded; which answers were right, and the right ones, by the reveal rule. |

What the door holds to, on every engine:

- **One open go.** A start while a go is open answers that go; two starts at once make one row.
  The goes are counted at start: an abandoned go counts, and a void one does not.
- **The copy is fixed at start.** The questions drawn (from the pool, at random) and the key are
  kept with the go and hashed; a later "Publish changes" scores the go on its own copy.
- **The clock is the server's.** A go ends at its start plus the time limit and the student's extra
  time, never past the close (or the student's extension). Saves stop at the end; a hand-in is taken
  for 30 seconds more, and refused after. A go left open past that is handed in with what was saved,
  at the next read. A timed go is not started for a session that would end before the go does.
- **The answers go out by the rule.** `after_hand_in` shows them with the result, `after_close` once
  the window has closed for everyone, `never` never. A question a person grades shows no right
  answer.

A start refused answers `409 PUBLIC_QUIZ_REFUSED` with `params.reason`: `not-open`, `closed`,
`no-tries`, `unavailable` (no key, the form is no quiz, quizzes are off), `sign-in-again` (the
session ends first), `time-up` (a hand-in past the grace) or `not-open-attempt` (a save to a go
handed in). A session that only found the person, with no code confirmed, answers
`403 PUBLIC_CLAIM_LEVEL`. A stranger, a go of someone else's by its number and a host row the
student cannot read all answer `404`.

## The answer key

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

## Who reaches a quiz: through the app's own rows

A forms add-on's rows are the whole install's. A quiz among them, and every answer to one, is reached
only through an app's rows that link to it, or by the Super Admin: the add-on's own reader and
manager roles, a plain grant on every table and an API key reach no quiz and no answer to one.

An app's role reaches them with a `host` reach on its grant of the add-on's tables
([`roles[].tables`](/reference/manifest/#a-role-on-an-add-ons-tables)):

```json
"tables": [
  { "addOn": "forms", "table": "forms", "actions": ["read", "update"],
    "limit": { "rows": {
      "read":   { "reach": "own", "host": { "table": "assignments", "column": "form_id" } },
      "update": { "reach": "own", "host": { "table": "assignments", "column": "form_id" } } } } },
  { "addOn": "forms", "table": "answers", "actions": ["read"],
    "limit": { "rows": { "read": { "reach": "own", "host": { "table": "assignments", "column": "form_id", "via": "form_id" } } } } }
]
```

`host.table` is one of the app's tables, and `host.column` its link to the add-on's table, or (with
`via`) to the add-on table this one's `via` column links to. The reach is judged on the app's rows:
a teacher reaches the quizzes of the assignments of their own courses, and the answers to them.
Nothing else goes beside `host` in that reach.

A quiz just made is linked by no app row yet. Through the same `host` reach, a form that no row
of `host.table` links is reached by the person who made it (the column Forms stamps with its maker
on create): the teacher opens the quiz they made, writes its key and links it to their lesson. Give
the role `create` on the forms table for that. Nobody else reaches it that way, and the maker column
is the server's alone (a write's value is dropped, a file's line refused). Once a row links the
quiz, that row alone decides: linked to another teacher's course, it is that course's. Needs
Adminium 0.4.0-rc.18.

## Grading: a listing that says who grades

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

## Sample quizzes

An app's rows for the forms add-on ([`sampleData.addOns`](/guides/apps/sample-data/)) may hold
quizzes. Their keys come in a file of their own, named beside the rows:

```json
"sampleData": {
  "file": "seeds/school.sample.json",
  "addOns": { "forms": { "file": "seeds/school.forms.sample.json", "quizKeys": "seeds/school.quiz-keys.json" } }
}
```

```json
{ "format": "adminium.quiz-keys/1", "keys": { "unit-1-quiz": { "v": 1, "questions": { "past": { "kind": "short", "accepted": ["went"] } } } } }
```

Each key is by the `@label` of its form's row. Once the rows are in, Adminium keeps each key that
fits its quiz's published copy, marked sample; one that does not is left out (the log says so) and
that quiz reads "unavailable". A sample key serves only while both the form and the host row are
still sample rows: a teacher who sets a real exam on a sample quiz finds it "unavailable" until the
key is written again through the key route, which makes it theirs. "Remove sample data" takes the
sample keys with their forms; a key staff wrote stays.

## Which Adminium each word needs

| Word | Needs |
|---|---|
| `table.quiz` | 0.4.0-rc.16 |
| `rows.host` | 0.4.0-rc.16 |
| `rows.listedWhile` | 0.4.0-rc.16 |
| `sampleData.addOns.quizKeys` | 0.4.0-rc.16 |
