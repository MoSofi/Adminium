---
"@adminium/server": patch
---

A staff row's second-factor column (`rules.secondFactor`) now changes when its person sets a second factor up or takes it off after the row was made. Before, the step stopped at the first table of the connection a request cannot name (the sample data ledger, or a table hidden in Studio), so on a real install no row moved until it was saved again. Each table and each connection is now read on its own, and one that cannot be read is logged and passed over.
