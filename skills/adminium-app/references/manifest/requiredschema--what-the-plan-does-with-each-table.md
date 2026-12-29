<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — What the plan does with each table; do not edit -->

# Manifest spec: requiredSchema — What the plan does with each table

### What the plan does with each table

Every table in `requiredSchema` falls into one of four cases:

| Case | When | Default action |
|---|---|---|
| New | Nothing with that name exists. | Create it. |
| This app's own | An earlier install of the same app recorded it. | Reuse it. |
| Shared | Another installed app recorded it under the same [`shape`](https://docs.adminium.dev/reference/manifest/#tables). | Share it. |
| Taken | It exists and no install records it as this app's. | The operator chooses before installing. |

For a taken table the operator can **reuse** it (offered only when the table has no required
column that the app would never fill), **rename the existing table** out of the way (to
`<name>_old` unless they choose a name), or give the whole app **a different prefix**, which
applies to every table at once and is meaningful for a prefixed app.

A reused or shared table may need changes first. The plan offers only changes that cannot lose
data: adding a missing column (created nullable), widening a type (a longer `varchar`, `varchar` to
`text`, `int` to `bigint`), making an integer key number itself, adding enum values, and giving a
column declared `fk` the foreign key it lacks (a column first made a plain `int`: the check names
rows that point at nothing, `LINK_ORPHANS`, and nothing changes until they are put right). A missing
`id`, `fk` or `blob` column cannot be added to an existing table, and a column whose type cannot
hold the app's values is refused by name.

A column an update adds starts empty on the rows already there, or holds the manifest's fixed
`default`, except a column Adminium works out: a [`copy`](https://docs.adminium.dev/reference/manifest/#copies-that-follow) of the linked row, a
[`formula`](https://docs.adminium.dev/reference/manifest/#formulas), a [`rollup`](https://docs.adminium.dev/reference/manifest/#totals-and-balances) and its `balance`. The update works
each of those out for every row already there, as the next save of the row would: a quote's copy
of its deal's state, a line's amount, a deal's total. So does a column the new version derives
another way than the one before (a changed formula), and every derived column that reads one of
them, each after what it reads (the total after the line amounts it adds up). It reads the rule as
it stands on the connection (the operator's own, where they keep one); a copy that only fills a
blank (`mode` `default`) fills only the rows still blank. It runs in one transaction of the
database, before the new version is recorded: a failure stops the update (`APP_UPDATE_INCOMPLETE`,
stage `derived-columns`), the running version stays, and updating again finishes it. Applying an
app from its project folder fills them the same way. Needs Adminium 0.3.35.

A total may go by a column the same update adds (`where`, `capUnless`) if that column has a fixed
`default` or is one Adminium works out: then every row already there has a value in it. Needs
Adminium 0.4.25. Where rows there would have none, they could drop out of the total unseen, so the
check refuses the update with `TOTAL_ON_EMPTY`, before anything is changed.

Such a column is never empty from then on, as on a table made with it: a save that would leave it
empty is refused `422` with `required`, on the column itself or, where Adminium works it out, on the
empty columns it is worked out from (for a `copy`, the link it is read through). If a row already there leaves Adminium nothing to work out, the
update stops at `derived-columns` and says which column. A copy that follows (`follow`) a column that
may be empty, and a formula over a total, do not count as worked out here.

A foreign key's target must be one of the package's own tables or a table that already exists in
the database.
