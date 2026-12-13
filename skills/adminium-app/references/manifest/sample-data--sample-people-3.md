<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Sample data — Sample people; do not edit -->

# Manifest spec: Sample data — Sample people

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
