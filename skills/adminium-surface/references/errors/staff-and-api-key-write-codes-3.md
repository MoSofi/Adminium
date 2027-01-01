<!-- produced from apps/docs/src/content/docs/reference/errors.md § Staff and API-key write codes; do not edit -->

# Error codes: Staff and API-key write codes

| Code | Status | When | details |
|---|---|---|---|
| `QUIZ_DOOR_ONLY` | 403 | A write of a go at a quiz that only the quiz door makes: a create or a delete of one, or a change of a column the app's `quiz` word names (the score, the moments, the copy's hash, a state of the door's own). Staff move the state only into the word's `staffMoves` (void a go). | `table`, and `columns` for a change or `action` for a create or a delete |
| `QUIZ_HAS_ATTEMPTS` | 409 | A change of a quiz students have taken: its key, "Publish changes", a change of its kind, or a delete of the form. Close it, or make a copy. | `forms`, and `table` for a write of the form |
| `QUIZ_NOT_GRADABLE` | 409 | Points for a go that is not handed in (open, or void), or that was drawn no copy. | `state` |

A bulk edit or delete adds the row's `id` to a state refusal's details. The rest of this section
takes the codes with the most to say.
