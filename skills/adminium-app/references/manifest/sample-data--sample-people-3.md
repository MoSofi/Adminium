<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Sample data — Sample people; do not edit -->

# Manifest spec: Sample data — Sample people

A `@ref` may name a later row of the same file where the column is a link (a `fk`, or an
[`addOnLink`](https://docs.adminium.dev/reference/manifest/#column-rules)) that is `nullable`. The row is written with the link empty and
takes it as soon as the row it names is in, in the same transaction. It is then judged as a new row
is, with the link: a condition of the link that does not hold refuses the sample, and formulas and
copies are worked out again.

- The row must pass without the link too. A column another rule asks for (`requiredWhen`) cannot
  wait: list the row it names first.
- The link stays empty where the later row is left out (`@skip`), and on a settings row that was
  there already (`@onlyIfEmpty`).
- Not inside a json value, and not to the row itself.
- "Remove sample data" takes both rows.

Needs Adminium 0.4.17: `adminium app check` asks for that floor when a sample does this.

Every table that keeps totals is settled once all the sample rows are in, so a sample
visit's balance is right from the start. The totals so far are also settled before each table's
rows go in, so a row that copies a total from an earlier table (a stage invoice copying its quote's
subtotal) reads it worked out.

A row may also carry `"@onlyIfEmpty": true`, for a table that holds one row, such as the app's own
settings. The row is added only when the table is empty. When the operator already has a row there,
the sample leaves theirs alone, and a `@ref` to the sample row's label points at theirs.

Add `"@fillEmpty": true` beside it when the row that is already there should still take the
sample's values: a settings row the install wrote with its defaults ([`seeds`](https://docs.adminium.dev/reference/manifest/#seeds-and-widgets))
gets the sample's depot name and address in the columns it holds nothing in. A column that holds a
value is never written over. "Remove sample data" empties those columns again where nobody
changed them since, and leaves the row.

A table of many rows the operator sets up themselves (a kitchen's opening hours, one row a
weekday) takes `"onlyIfEmpty": true` on the table instead: its rows go in only when the table holds
none, and otherwise all of them stay out. No row may `@ref` a row of such a table, since it may not
be written.

Adminium keeps track of the rows it added in a ledger table named `<key>_sample_data` (with `-` in
the key written as `_`), so avoid a table of that name.
