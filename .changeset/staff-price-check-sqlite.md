---
'@adminium/server': patch
---

A staff save sent with a price check (`expect`) that no longer matched, on a
table priced by an add-on's `adjust` and by someone whose role reaches only some
rows, never answered on SQLite, and every request after it waited behind it.
Adminium read the order back to say the new price through the database's outer
handle while the save's own transaction still held the write lock. It now reads
it inside that transaction, and answers 409 `PRICE_CHANGED` at once.
