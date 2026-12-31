---
'@adminium/adapter-mysql': patch
'@adminium/server': patch
---

MySQL: a choice with a letter beyond English ("A café", "Größe") can be saved. MySQL names such a choice differently in its list of checks, so Adminium took a garbled word for the allowed one and refused the right one, in the dashboard, in forms and with an app's sample data.
