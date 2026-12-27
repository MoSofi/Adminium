---
"@adminium/server": patch
---

A form whose lines also count towards another record (an order's lines that add to a customer's total) no longer answers "Someone else changed this at the same moment" when several people save such lines together: the saves wait for each other, and each one is kept. The same goes for taking such a form back with Undo.
