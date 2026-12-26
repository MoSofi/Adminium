---
"adminium": patch
"@adminium/server": patch
"@adminium/engine": patch
---

On MySQL 8, an app or an add-on that had gained many columns since the installed version could not be updated: MySQL adds only 64 columns to a table in its quick way, and the update stopped at the next one. Adminium now lets MySQL rebuild the table at that point, while people go on working, and the update goes on. An update that stopped there finishes when you start it again. On a big table this takes a while and needs about as much free disk space as the table.
