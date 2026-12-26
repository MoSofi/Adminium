---
"@adminium/server": patch
"@adminium/meta": patch
---

A text with `_` or `%` in it is found as it is written on every database. On SQLite a rule on the clock that asked `is` or `contains` for such a text found no row, and so did an add-on's page that searched for one; the lists of people, e-mail templates and activity missed such a name where Adminium keeps its own data in SQLite, and a search in Files failed on MySQL.

If you use SQLite and have a rule on the clock ("each day, for each bill that is `past_due`") that never did anything because of this: it works from now on. The rows that match on the day of the update are taken as seen, so it does not write to everybody about old ones at once. It begins with what matches from then on. A rule that counts such rows ("each day, for each customer with a bill that is `past_due`") goes on for each customer as it did until the bills it counts have changed. Narrowing such a rule later does not bring the old rows back. To work through them as well, make the rule again.
