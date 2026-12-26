<!-- produced from apps/docs/src/content/docs/reference/errors.md § Staff and API-key write codes; do not edit -->

# Error codes: Staff and API-key write codes

| Code | Status | When | details |
|---|---|---|---|
| `VALIDATION_FAILED` | 422 | A value refused, or a request the route does not take. | See [below](https://docs.adminium.dev/reference/errors/#validation_failed) |
| `UNIQUE_VIOLATION` | 409 | A unique rule already holds that value. | `constraint`, `detail`, `columns` |
| `FK_VIOLATION` | 409 | A link to a row that is not there, or a delete of a row others still link to. | `constraint`, `detail` |
| `CAPACITY_FULL` | 409 | A limit has no room for the row. | See [below](https://docs.adminium.dev/reference/errors/#capacity_full) |
| `CAPACITY_BUSY` | 409 | Another write held the limit's lock longer than a write waits (10 seconds). Try again. | none |
| `CAPACITY_TOO_LATE` | 409 | A guest's cancellation inside a slot limit's `cancelHours`. | `column` |
| `NUMBER_BUSY` | 409 | Another write is taking the next number of the same series. Try again. | none |
| `BOOKING_TAKEN` | 409 | Another counted visit of that person overlaps it. | `column` |
| `BOOKING_CLOSED` | 409 | A closure covers the day. | `column` |
| `BOOKING_BUSY` | 409 | Another booking of that day is being written. Try again. | none |
| `BOOKING_TOO_LATE` | 409 | A guest's move or cancellation inside a booking rule's window. | `column` |
| `BALANCE_EXCEEDED` | 409 | A payment or a change that takes a balance kept at zero or above below zero. | `column`, `balance` (what it was) |
| `CONFLICT` | 409 | A write of many rows that must be made one at a time: `details.reason` is `CAPACITY_ONE_AT_A_TIME` (rows that take from a limit) or `BALANCE_ONE_AT_A_TIME` (rows that move a balance). | `reason` |
| `WRITE_CONFLICT` | 409 | Two writers at once, a row that moved between being found and being held, or the database giving this write up (a deadlock, a serialization failure, a lock another writer held longer than a writer waits, a busy SQLite file). Nothing was saved, and the same write a moment later goes through: `retry: true`. With `reason: "OUT_OF_TIME"` and no `retry`, the database cut the write off for running too long. Nothing was saved either, but do not send it again by itself: change fewer rows at once, or try later. An undo answered with this code can be sent again with the same token, while its minute lasts. | `retry: true` or `reason`, and `column` or `table` when known |
| `READ_BUSY` | 503 | A read met a table that is being changed at that moment, and waited as long as a read waits. Read again shortly. | `retry: true` |
| `STATE_MOVE_REFUSED` | 409 | A move the table's [states](https://docs.adminium.dev/reference/manifest/#states) do not allow now. | See [below](https://docs.adminium.dev/reference/errors/#states) |
| `STATE_UNCHANGED` | 409 | The write names the state a strict row already holds. | `column`, `state`, `at`, `by`, the `show` columns |
| `STATE_TOO_LATE` | 409 | A [late move](https://docs.adminium.dev/reference/manifest/#late-moves) in mode `refuse`, inside its window. | `column`, `at` |
| `STATE_DATE_PASSED` | 409 | A move made after [its last day](https://docs.adminium.dev/reference/manifest/#a-moves-last-day): the date its row holds has passed, where the business is. | `column`, `from`, `to`, `date` (the date column), `until` (the day it held) |
| `PAYMENT_IN_FLIGHT` | 409 | A move refused while a payment for the row is [on its way](https://docs.adminium.dev/reference/manifest/#no-payment-on-its-way): the service is processing it, or Adminium is writing it down. Wait for it to settle. | `column`, `from`, `to` |
| `WRITE_WINDOW_CLOSED` | 409 | A change outside the [window](https://docs.adminium.dev/reference/manifest/#windows-on-a-moment) its entry opens. | `column`, `bound`, `at`, `rowAt`, `reason` |
| `EXCHANGE_STALE` | 409 | A move that [hands a value over](https://docs.adminium.dev/reference/manifest/#a-move-that-hands-a-value-over): one of its rows no longer holds what this row says, is in another state or gone, or this row does not say between whom. Nothing was changed. Read the rows again. | `column`, `reason`: `holds`, `state`, `no-row`, `nobody-named`, `same-row`, `same-value` |
| `EXCHANGE_FORBIDDEN` | 403 | The same move, by somebody who may not change one of its rows. | `column`, `reason`: `no-update`, `not-reached` |
| `RECORD_LOCKED` | 409 | A column that can no longer change, or a child row whose parent is not in a state that lets it change. | See [below](https://docs.adminium.dev/reference/errors/#states) |
| `DELETE_REFUSED` | 409 | A row that is numbered, in a state that is never deleted, or locked. Void it instead. | `state`, `numbered` |
| `FOLLOW_TOO_MANY` | 409 | More than 50,000 rows [follow](https://docs.adminium.dev/reference/manifest/#copies-that-follow) the changed row, or all rows of a bulk edit together, or more than 10,000 that each take a value of their own. Nothing was changed. Change fewer rows at once. | `table`, `count` or `max` |
| `PRICE_CHANGED` | 409 | The save came to another figure than the price the desk showed (`expect`). Nothing was kept. | `column`, `total` |
| `ROW_CHANGED` | 409 | A column the form loaded (`seen`) holds another value now. Nothing was kept; read the row again. | `column`, `expected`, `retry` |
| `DOCUMENT_NOT_FOR_ROW` | 409 | The app's document kind is only for some rows (its `where`), and this row is not one of them: money given back has no receipt. Nothing was drawn. | `kind` |
| `NIGHTLY_RATE_UNREADABLE` | 409 | A [price by the night](https://docs.adminium.dev/reference/manifest/#prices-by-the-night) reads a rate rule that cannot be read. Correct the rule. | `table`, `key`, `column` |
| `ONE_ROW_TABLE` | 409 | A create in a table an app keeps to one row (its settings table, or a table its settings are read from) that already holds its row, or a batch of more than one row there. Nothing was kept: change the row that is there. | `table` |
| `COLUMN_FORBIDDEN` | 403 | A column the caller's role does not read, reads masked, or may not change. | `table`, `column`, `reason` |
| `TABLE_FORBIDDEN` | 403 | The caller's role lacks the table permission the write needs, on the table or a child table. Also a write no role may make: rows only Adminium writes (`reason: adminium-writes`), a payment taken online, which only a refund changes (`online-payment`), and a column only a payment fills (`payment-column`, with `column`). | `permission`, `reason`, `column` |
| `PAYMENT_REFUND_NOT_ALLOWED` | 403 | A write that makes, or turns into, a row of an app's refund table that sends money back (its `refunds.when`), by someone who may not refund payments (the install's refund right, or the app's own). | `table` |
| `MEMBERSHIP_DOOR_ONLY` | 403 | A write of a member row or a period of an app's memberships that only memberships make: a create or a delete of either, or a change of a column the app's `memberships` word maps (the status, the plan, the days paid through, a period's amount or state). The app's other columns change as usual. | `table`, and `columns` for a change or `action` for a create or a delete |
| `QUIZ_DOOR_ONLY` | 403 | A write of a go at a quiz that only the quiz door makes: a create or a delete of one, or a change of a column the app's `quiz` word names (the score, the moments, the copy's hash, a state of the door's own). Staff move the state only into the word's `staffMoves` (void a go). | `table`, and `columns` for a change or `action` for a create or a delete |
| `QUIZ_HAS_ATTEMPTS` | 409 | A change of a quiz students have taken: its key, "Publish changes", a change of its kind, or a delete of the form. Close it, or make a copy. | `forms`, and `table` for a write of the form |
