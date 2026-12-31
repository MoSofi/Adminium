---
'@adminium/adapter-mysql': patch
'@adminium/adapter-postgres': patch
'@adminium/adapter-sqlite': patch
'@adminium/server': patch
---

MySQL: a choice with a letter beyond English ("A café", "Größe") can be saved. MySQL spells such a letter wrongly in its list of checks, so Adminium took a garbled word for the allowed one and refused the right one, in the dashboard, in forms and with an app's sample data. A choice with a bracket ("Small (30 cm)"), and each one after it in the list, can be saved too, as can one with an apostrophe on MySQL. A server that is updated reads its tables once more at its first start, so nothing has to be done; no table is changed.
