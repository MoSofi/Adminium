---
'@adminium/server': patch
'@adminium/manifest': patch
'@adminium/engine': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
---

**An app's update takes off a unique set its new version no longer declares.** When the installed version kept a set of columns unique together (`unique: [["order_id", "variant_id"]]`) and the new version leaves it out, the update now drops that rule from the app's own table, so the table accepts what the new version writes, as a fresh install would. The check step says so before anything runs. Only a set the installed version declared and the table still keeps comes off: never a rule the operator made, a column's own `unique`, a code's, a numbering's or the key, and never on a table the app took over or shares under a shape. On MySQL, a plain index on the set's linked column is made first, because MySQL keeps a foreign key's index and would refuse the drop. On SQLite the table is rebuilt without the rule, every other index kept.
