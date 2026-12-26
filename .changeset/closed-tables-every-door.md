---
"@adminium/server": patch
---

A table that only named roles read is now kept from everybody else in a few more places. The log of an automation's runs shows the row only to somebody who reads the table; until now anybody who may manage automations saw it whole. The list of what hangs off a record no longer names or counts rows of a table you may not read. And an endpoint, a scope or an API key over such a table is made, shown again or turned over only by somebody who reads it.
