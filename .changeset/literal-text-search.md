---
"@adminium/server": patch
"@adminium/meta": patch
---

A text with `_` or `%` in it is found as it is written on every database. On SQLite a rule on the clock that asked `is` or `contains` for such a text found no row, and so did an add-on's page that searched for one; the lists of people, e-mail templates and activity missed such a name where Adminium keeps its own data in SQLite, and a search in Files failed on MySQL.
