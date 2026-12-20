<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — Column rules; do not edit -->

# Manifest spec: requiredSchema — Column rules

- **The time that passed.** Hours are real elapsed time. A column that keeps a zone (Postgres
  `timestamptz`, MySQL `TIMESTAMP`) holds the moment itself. One that keeps none (MySQL `DATETIME`,
  which is what an app's `timestamptz` column becomes on MySQL, Postgres `timestamp`, and SQLite
  text) is read on the Adminium server's clock, the clock Adminium writes such times on. So on a
  server in Europe/London, 00:30 → 03:30 on the night the clocks go forward is `2.00`, and
  00:30 → 02:30 on the night they go back is `3.00`, on every engine. Run the server in the zone the
  times are kept in.
- **A time written without a zone.** Sent for a column that keeps a zone, `2026-09-25 11:45` is
  11:45 on the Adminium server's clock — the moment the hours are counted to and the moment that is
  stored, whatever zone the database's session is in. A stop stamped `now` is that moment too.
- **What SQLite keeps.** A start SQLite fills with `unixepoch()` (seconds since 1970) is read as
  that moment, and so is a text with its zone after a space (`2026-09-25 09:15:00 +02:00`).
- **Empty for a missing, impossible or backwards span.** An empty start or stop leaves the hours
  empty, and so does a day or an hour the calendar does not have (30 February stays no time, not 2
  March). So does a stop before its start: a negative number of hours would quietly take pay off a
  total, so the entry shows no hours until it is corrected. A stop equal to the start is `0.00`.
- **Too many to keep.** Hours the column cannot hold (centuries in a `numeric(6, 2)`) are refused,
  `422` `VALIDATION_FAILED` with the code `out-of-range` on the moments they are counted from, on
  every engine — never left for the database to refuse or, on SQLite, to keep. Any formula whose
  result its column cannot hold is refused the same way.

`daysBetween` counts calendar days the same way: two `date` columns of the row, the nights of a
stay from its arrival to its departure. A night the clocks change is still one night. An empty
date, or a `to` before its `from`, leaves the result empty.

#### Joined text

A `join` makes a `text` column from other columns and pieces of text: a guest's full name, a
line's description.

```json
{ "ref": "full_name", "type": "text", "maxLength": 160, "nullable": true,
  "rules": { "formula": { "join": ["first_name", " ", "last_name"] } } }
```

A part that reads as a snake_case name is a column of the row; any other part (a space, `" · "`)
is text written as it is. A join reads `text`, `int` and `bigint` columns only: a decimal, a yes or
no, or a time would be spelled differently by each database. An empty column is left out, and so
is the text between it and its neighbour, so a guest with no last name is "Mia", not "Mia ". The
result is trimmed, and empty when every column is. A join is the whole formula of its column,
never a part of a sum.

A join with a `normalize` rule is kept as the rule says, the way a typed value is. A sample
request's `address_key`, a join over the postcode and the first line kept as a code, is
`SL71BT12QUAYSTREET` however the address is typed, so a `unique` key on it refuses the same
address in another case:

```json
{ "ref": "address_key", "type": "text", "maxLength": 160, "nullable": true, "unique": true,
  "rules": { "formula": { "join": ["postcode", "address_line1"] }, "normalize": "code" } }
```

It is kept so wherever the join is worked out: a create, an edit of a column it reads, a total
that moves under it, and an update that fills it for the rows already there. A row written
before keeps its key until one of those works it out again. Needs Adminium 0.3.45; before it,
only a join over a running number was kept so, and any other kept as it was worked out.

An app that works its formulas out itself, in a demo with no server, keeps the same value by
passing the column's rules to the evaluator: `evaluateFormula(expr, row, scale, formulaKeepOf(column))`
from `@adminium/manifest` applies the `normalize` rule, then cuts a join to the column's length,
as the server does. Needs `@adminium/manifest` 0.3.45.

A join that reads personal data lands it only in a personal column. A guest's first and last
names beside their email read as personal by their names, so the joined name needs
`"personal": true` too; without it the check refuses the manifest. The same holds for a `copy`
and a stamp's copy.

A join may read a running number or the text written from one (`format`): an order's number as a
person types it, kept as a code so a lookup finds "br-2291".

```json
{ "ref": "number_code", "type": "text", "maxLength": 16, "nullable": true, "unique": true,
  "rules": { "formula": { "join": ["number", " "] }, "normalize": "code" } }
```

The number is taken after the row's other formulas are worked out (a gapless one at the row's
INSERT, a counted one when it is claimed), so the formulas that read it are worked out again on
the number taken, in the same statement, and kept as their column's `normalize` says
(`BR-2291` → `BR2291`). Needs Adminium 0.3.44; before it, such a column stays empty.

#### Shortened names

`shortName` and `initials` make a `text` column from a person's name, worked out as any formula is:
a learner shown to an open-teaching instructor or to classmates as "Ana S.", a certificate's check
showing "A. S.".

```json
{ "ref": "short_name", "type": "text", "maxLength": 80, "nullable": true,
  "rules": { "formula": { "shortName": "name" } } }
```

`shortName` keeps the first word and the first letter of the last ("Ana Maria Sousa" is "Ana S.";
one word stays as it is); `initials` keeps each word's first letter ("A. M. S."). A letter is the
first character as a person reads it, an accent kept with it, in upper case. Spaces count once;
an empty name makes an empty column. Each reads one `text` column of the row and is the whole
formula of its column, never a part of one. The shortened name is not personal data by itself: a
role that may not read the name may read it, and a `copy` with `follow` puts it on the rows such a
role reaches (a post's author), kept in step with the name and emptied when the name is erased.
Needs Adminium 0.4.0-rc.19 (the word `formula.shortName`).

An `if` between two texts chooses one, from Adminium 0.4.0-rc.20 (the word `formula.textIf`): each
branch is a `text` column of the row, a `join`, a `shortName`, an `initials`, or another such `if`,
and at least one is not a bare column (`{ "if": [c, "a", "b"] }` stays the number formula it is).
A certificate's check shows a learner's initials, or their full name where they chose so:

```json
{ "ref": "shown_name", "type": "text", "maxLength": 120, "nullable": true,
  "rules": { "formula": { "if": [{ "eq": ["full_name_shown", true] }, "name", { "initials": "name" }] } } }
```

The condition is any formula condition of the row; it counts with nothing the branches make. A
branch that is a bare column gives it back as it is held, and an empty one makes an empty column.
A `copy` of `shown_name` onto the certificate follows the person's choice and their name.

#### Numbers without gaps

A tax office expects an unbroken series of invoice numbers: none twice, none skipped. A
`sequence` with `"gapless": true` numbers rows that way.
