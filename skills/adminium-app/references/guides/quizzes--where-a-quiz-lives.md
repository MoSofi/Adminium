<!-- produced from apps/docs/src/content/docs/guides/apps/quizzes.md § Where a quiz lives; do not edit -->

# Quizzes, their goes and their grading: Where a quiz lives

A quiz is four things, each in one place:

| Part | Where | Written by |
|---|---|---|
| The questions | A form of kind `quiz` in a forms add-on (Forms & surveys): its draft and its published copy. A pool may hold more questions than a go asks. | Staff, in the add-on's builder |
| The answer key | Adminium's own store, never in the form, a table, a door, an export or a sample row | Staff who may change the form, through [the key route](https://docs.adminium.dev/guides/apps/quizzes/#the-answer-key) |
| The rules | The app's row that links the form (the *host*: an assignment, a lesson's quiz) | Staff |
| Each go | A row of the app's attempts table | The quiz door alone |

The forms add-on's own doors never serve a quiz: its public form page, its answer route, a landing
page's form block, its preview and its pickers answer a quiz as not there. Its answers table keeps
one row per go handed in, and says how it went where the table has the columns: `score` and
`score_of`, `attempt` (the go's number), `passed` (empty while a question waits, or with no pass
mark) and `essay_waiting`. Each is filled again when a person grades the go.
