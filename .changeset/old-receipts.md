---
'@adminium/server': patch
---

An app that was removed with its tables and installed again now hands over its first new records to an add-on. The new records get the old ones' numbers, and the add-on's old receipts said they were done already, so the first sales took no stock and nothing was said. The old receipts are now set aside when the tables are dropped, never deleted, and also when a new record is made under the number of one that is gone (SQLite gives such numbers out again). Where this happened before, the old receipts are set aside at the next start, as the audit log says which tables were dropped and when; where it does not say, they are left and the server's log names the tables. Records that were left out before are not handed over afterwards: count the stock once in a shop that was installed again.
