---
'@adminium/manifest': patch
'@adminium/server': patch
---

Accounting: an order can have more than one tax rate. An app names the net, tax and rate of each (`books.takings[].parts`, the same kind once for each rate), and what a refund gave back of each (`parts[].back`). Each rate is a line of its own in the day, so food and drink on one ticket no longer keep a whole day out of the books. Nothing changes for an app with one rate on an order.
