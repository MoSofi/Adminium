<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — Column rules; do not edit -->

# Manifest spec: requiredSchema — Column rules

A `{ "table", "column" }` setting, wherever a rule reads one (a default, a limit's size, a move's
condition, a moment's time), names a table that holds **one row**: the outbox's
[`settings.table`](https://docs.adminium.dev/reference/manifest/#outbox), or a table that stands alone, with no foreign key of its own, none
pointing at it, and no states, limits or booking. Adminium reads that row when the rule runs.
Adminium keeps such a table to its one row: a create there is refused while it holds a row
(`409 ONE_ROW_TABLE`), whether it comes from a records page, a file brought in, a rule, the
Designer or an API key, and a second shop is a second install on another database. A table
that holds more rows anyway (rows made before Adminium 0.3.80, or written straight in the
database) is read by its row with the lowest primary key, by every rule, email, text and switch,
and that is the row a Settings page edits.

#### Copies that follow

A plain `copy` is taken when the row is written. With `"follow": true` it keeps in step: when the
row it copies from changes, every row that copies it takes the new value in the same write. A
hotel stay's extras copy the stay's nights and guests, so breakfast for two over three nights
becomes breakfast for three over four the moment the stay changes.

```json
{ "ref": "nights", "type": "int", "nullable": true,
  "rules": { "copy": { "via": "stay_id", "from": "nights", "mode": "always", "follow": true } } }
```

The copy is written, then every formula over it, then the totals it moves are settled into the
row it follows (the stay's total, tax and balance), before the change commits; if any of that is
refused, nothing is kept. A paid stay whose balance would fall below zero is refused
`409` `BALANCE_EXCEEDED`.

A stamp says when something was done, so a follow fires none, with two exceptions. An `addDays`
stamp that says `"follows"` is worked out again from the followed date. And since Adminium 0.4.11 so
is a `moment` stamp counted from the row's own columns that fires when a followed one changes
(`"on": { "columns": ["doors_at"] }`): the evening before a show moves with the show. A copy that
follows a total is different: see [below](https://docs.adminium.dev/reference/manifest/#copies-that-follow-a-total).

The rules that keep a follow sound:

- it always wins (`mode: "always"`), and follows one level: the column it copies does not itself
  follow another row;
- it never follows a balance or a stamp, nor a formula over one: those change without a change of
  the row, so the copy would keep an old value. A total, and a formula over one, may be followed from
  Adminium 0.4.34, as [below](https://docs.adminium.dev/reference/manifest/#copies-that-follow-a-total);
- the row it follows is not worked out from this table's own totals (a loop);
- a total another table keeps of these rows reads none of what the follow writes, including the
  link it groups by: a follow that moved rows between another table's totals would leave those
  totals behind.

Up to 50,000 rows follow one changed row, all in its own save: nobody reads some of them moved and
others not. When each of them works out a value of its own from what it takes (an amount from its own
quantity), the most is 10,000, since each is then written by itself. More refuse the whole write,
`409` `FOLLOW_TOO_MANY` (`details.table`, `details.count`), rather than leave some behind; somebody who may
not read the followers is told only that they are too many. Before Adminium 0.4.14 the most was 500.

While they are written, anyone who saves one of those rows waits; reading, and saving any other row,
does not. On a database next to the server, 50,000 rows that take the same value need one to two
seconds, and 10,000 with a value each about two. A slower or distant one needs more. On SQLite, which
runs inside the server, everybody waits while they are written: for so many rows, some seconds.

Since Adminium 0.4.14 the rows of a bulk edit or a public batch and what follows them are one save
too, so both numbers hold for all of its rows together. Past them it is refused, `409`
`FOLLOW_TOO_MANY`, with how many rows follow, and changes nothing: change fewer rows at once. Each
line of an import is a save of its own. An undo is one save too: where what follows cannot be brought
along, nothing is taken back, and it can be tried again.

A bulk edit, an import or a public batch that would move a paid balance below zero through its
followers, or could not write them under the caller's role, or would move more than 50,000 rows for
one row it changes, is refused before anything is written: `409` `BALANCE_ONE_AT_A_TIME`. Make such
changes one row at a time.

A row put back by an undo of its removal takes each copy that always wins (`"mode": "always"`)
again from the row it copies, as that row is now, with the formulas that read it: a deal's member
removed and brought back after the deal changed hands names the deal's owner now, not the one it
was removed under. A copy that only fills a blank comes back as it was. Needs Adminium 0.3.35.

##### Copies that follow a total

From Adminium 0.4.34 a copy may follow a [total](https://docs.adminium.dev/reference/manifest/#totals-and-balances) of the row it points at, or a
formula over one. A course counts its lessons, and every enrolment in it holds that number:

```json
{ "ref": "lessons", "type": "int", "default": 0,
  "rules": { "rollup": { "from": "lessons", "via": "course_id", "count": true } } }
```

```json
{ "ref": "lessons_of", "type": "int", "nullable": true,
  "rules": { "copy": { "via": "course_id", "from": "lessons", "mode": "always", "follow": true } } },
{ "ref": "complete", "type": "int", "nullable": true,
  "rules": { "formula": { "if": [{ "gte": ["lessons_done", "lessons_of"] }, 1, 0] }, "announce": true } }
```

A lesson added, moved to another course or deleted moves the total, and in the same save the copy on
every enrolment and the formulas over it, through every door: a form, a bulk edit, the public API,
an import, an undo.

- **What it writes is added up nowhere.** No total may read the copy or a formula over it, and no
  other copy may follow either one. A file that says so is refused.
- **The same limits.** Up to 50,000 rows follow one save, or 10,000 when each works out a value of
  its own from what it takes, all rows of a bulk edit together. More refuse the save that moved the
  total, `409` `FOLLOW_TOO_MANY`. A total that stays as it was brings nothing along.
- **A rule hears a formula marked `"announce": true`** over the copy, as it hears one over a total of
  the row itself: `complete` turning 1 makes the certificate, whether the learner finished a lesson or
  the school took one out. A copy without such a formula moves unheard.
- **Stamps fire**, as they do when a total of the row itself moves: a moment stamped when `complete`
  turns 1 is filled.
- **No rule is told** of an import, of an undo, or of the rows filled when an app's update brings the
  copy: somebody who had finished before the update gets the right number and no e-mail.

#### Prices by the night

`perNight` works a price out night by night: for each night from `from` up to the day before `to`,
the base rate read from the row `rate.via` points at, plus every adjustment row that matches that
night (a weekend, a season). Each night is rounded to the column's [scale](https://docs.adminium.dev/reference/manifest/#decimal-places), and
the column holds their sum.
