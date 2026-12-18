<!-- produced from apps/docs/src/content/docs/guides/apps/quizzes.md § The quiz door; do not edit -->

# Quizzes, their goes and their grading: The quiz door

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
