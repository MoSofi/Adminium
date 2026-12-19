<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — Column rules; do not edit -->

# Manifest spec: requiredSchema — Column rules

```json
{ "ref": "weight", "type": "decimal", "scale": 3, "nullable": true,
  "rules": { "rollup": { "from": "order_lines", "via": "order_id", "sum": "weight" } } },
{ "ref": "delivery_band_id", "type": "fk", "references": "delivery_bands", "nullable": true,
  "rules": { "band": { "table": "delivery_bands", "min": "min_kg", "max": "max_kg",
                       "value": "weight", "over": "empty" } } },
{ "ref": "delivery_price", "type": "decimal", "scale": 2, "nullable": true,
  "rules": { "copy": { "via": "delivery_band_id", "from": "price", "mode": "always" } } }
```

**When it is picked.** A band whose number the write sets is picked with the copies, before every
copy that reads through it, so the copied price and the formulas after it see the band in the same
write. One over a formula of the row is picked once the row's formulas are worked out, and the
formulas over what it copies are worked out again. One over a total of child rows (or a formula
over one) is picked whenever the total settles: a guest's order created with its lines, a line
added, changed or removed by staff, an import. A quote (`dryRun`) picks it the same way, so it
gives the figures the save stores.

**Nobody else writes the link.** A value any writer sends for it, staff included, is dropped and the
band picks it; an import and an undo keep the link they bring, as history. A public entry may not
list it as writable. A band is the column's one filler (no `copy`, `default`, `lookup` or other rule
beside it), and its number may not read, through formulas, totals or copies, what is copied through
its own link: the band would decide itself.

#### Links matched by columns

`linkBy` fills a foreign key with the one row of another table whose columns hold what this row's
hold: a lesson's progress names the learner's enrolment on its course, by the person and the
course, so the enrolment's total of lessons done counts only what was done on it. Nobody names the
row; Adminium matches it.

```json
{ "ref": "enrolment_id", "type": "fk", "references": "enrolments", "nullable": true,
  "rules": { "linkBy": { "table": "enrolments",
                         "on": [{ "column": "person_id", "equals": "person_id" },
                                { "column": "course_id", "equals": "course_id" }] } } }
```

| Field | Rule |
|---|---|
| `table` | The table the link points at. The column is a nullable foreign key to it. |
| `on` | One to three pairs: `column` of `table`, `equals` a column of this row holding the same kind of value. The `column`s are exactly a unique key of `table` (its `unique` set, or one column marked `unique`), so one row matches or none. |

The link is picked on a create and on an update that sends an `equals` column, after the copies (a
course copied in from the lesson is read the same write). A row with an empty `equals` column
matches none. When a row of `table` is made later, or its `on` columns move, Adminium picks again,
by a job, for the rows that name none and match it and for the rows that named it: at most 500 a
run, each written through the write service, so totals over the link settle and rules hear it. A
writer's own value for the link is dropped (an import and an undo keep theirs), no public entry may
list it, and no `copy` reads through it. Needs Adminium 0.4.0-rc.19 (the word `rules.linkBy`).

#### Codes that renew

A ticket's code is the door's proof. When the ticket goes to somebody else, the old code must
stop working at once, and the new holder gets one the old holder never saw. `code.renew` says
what makes a new code:

```json
{ "ref": "code", "type": "text", "nullable": true,
  "rules": { "code": { "length": 8, "renew": { "on": { "column": "holder_customer_id", "changed": true } } } } }
```

`on` is one trigger or a list of 2–3: `{ "column", "changed": true }`, any change of another
column of the row, or `{ "column", "values" }`, that column moving to one of 1–16 values (a
transfer accepted). The watched column is not a code itself, not `json` or `blob`, and a `changed`
trigger watches a column a person changes or a stamp writes (a holder stamped in as an offer is
taken renews too).

The new code is written in the same statement as the change: the old one stops as the write
commits, and every session a [token link](https://docs.adminium.dev/reference/manifest/#a-persons-own-rows) on that column opened stops with
it. What never renews: a create (it makes a code anyway), an import or other history, a change that
sends back the value the row already holds, and a server action that writes the code itself (a
[new link](https://docs.adminium.dev/reference/manifest/#a-rows-own-link)). A [timed move's](https://docs.adminium.dev/reference/manifest/#timed-moves) `set` renews like any other change.
Undoing a change of hands renews once more, so neither the old code nor the one handed on works
after it; see [Undo of a move](https://docs.adminium.dev/reference/manifest/#undo-of-a-move). A renewed code is never shown to a public caller
in the change's reply, and only to staff who may read the table.

#### Stamps

A stamp writes a value when a row is created, or when another column changes to one of a list of
values: the time a patient checked in, who took a payment.

```json
{ "ref": "checked_in_at", "type": "timestamptz", "nullable": true,
  "rules": { "stamp": { "set": "now", "on": { "column": "status", "values": ["checked_in"] } } } }
```

| Field | Rule |
|---|---|
| `set` | What is written; see the table below. |
| `on` | When: `"create"`; `{ "column", "values" }`, another column of the table and 1–16 values it must change to; `{ "column", "filled": true }`, the moment another column, a nullable one, is first filled; `{ "columns": [...] }`, whenever one of 1–8 other columns changes (a create sets them all); or a list of 2–3 of these, any of which writes the stamp. |
| `clearOnBack` | `true`: emptied again when a move marked [`undo`](https://docs.adminium.dev/reference/manifest/#undo-of-a-move) takes the row back out of a state the stamp watches (the time an order was marked ready, when the kitchen undoes the Ready). The column is nullable, the stamp watches the table's state column, and some `undo` move leaves one of the states it watches. |
| `strict` | `true`: the value is always Adminium's, on every door and for every writer, Super Admin included: a value a create, a change, a bulk edit, a rule, the public API or an add-on sends for the column is dropped (the stamp writes it, or the row keeps what it holds), and a line of a brought file that carries one is refused, the column named, in the preview and in the run (a line that leaves it empty is stamped as its bringer). Who ticked "may be e-mailed" and when is never typed. Only history keeps its own: an app's sample data and an undo. Not with a `byOrigin` that leaves staff their own word. Needs Adminium 0.3.35. |
| `notEarlier` | `true`: never earlier than the date the column holds. When the stamp fires, the column takes the later of the two: a job's ready-by told to the customer, stamped again on approval as so many working days from now, never comes forward. An empty column takes what the stamp gives. Each stamp of the column says it for itself. A `date` or `timestamptz` column only. Needs Adminium 0.3.53. |

What a stamp writes:
