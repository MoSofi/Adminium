---
"@adminium/server": patch
"@adminium/manifest": patch
---

A message by the clock (`every`: a weekly mail, a morning summary) reaches every row that meets its `where`. It used to look at the first 5,000 rows of the table, in no order, and to judge `where` only among those: in a larger table the same people were told and the others never. It now goes through the whole table in the order of its key and writes 5,000 messages a minute until all are written.
