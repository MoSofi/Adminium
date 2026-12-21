---
"@adminium/server": patch
---

Adding an app's sample data is many times faster for an app with memberships or many totals: each period row is read once instead of once for every member, and a table's totals are added up again only when something they count was written. On SQLite the server goes on answering meanwhile.

A new row's formulas read the database's defaults: a booking saved without its state is worked out in the state it is kept in, and an unticked box is a no, not an empty value. This holds for a save, a dry run and an app's sample rows.

An enum value called `children` or `table` keeps its label when an app is installed.
