---
'@adminium/server': patch
'@adminium/manifest': patch
---

What an add-on keeps about a record (which stock a dish takes, which gift card paid an order) no longer passes to another record that gets the same number. This happened after an app was removed with its tables and installed again: the first dish could take the old first dish's stock, and a refund could go to a stranger's gift card. Such rows are now set aside when the tables are dropped, also those of an add-on that is switched off or was taken away, and when the database gives a new record the number of a deleted one. They are never deleted, and the audit log says for each table how many were set aside. When in doubt whether a link is right, it stays: a file that brings its own numbers, an undo and a database put back from a copy all keep their links. Links made by hand carry no date, so where this has already happened they cannot be told from right ones: if you removed an app with its tables and installed it again, look through its links in Inventory, Offers and Earnings once.
