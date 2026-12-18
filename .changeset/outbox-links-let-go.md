---
"@adminium/server": patch
---

A row is never held by the app's messages about it: removing a row through Adminium (a staff delete, a bulk delete, an undo of its creation) lets go of every outbox link that names it, not only an `onDelete` producer's. A sent message stays in the log naming no row; one still waiting is skipped as no longer needed. Before, a teacher could not remove a recording a mail had been written about (a foreign-key refusal).
