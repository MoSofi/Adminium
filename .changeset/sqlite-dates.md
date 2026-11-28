---
'@adminium/server': patch
---

**On SQLite, date, time and timestamp columns now refuse blank text and text that is no date or time** (a 30 February, 25:00), as Postgres and MySQL always did. On Postgres the refusal now names the column.
