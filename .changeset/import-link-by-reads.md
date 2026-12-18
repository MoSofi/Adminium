---
"@adminium/server": patch
---

An import that names a linked row by another column (`by`) now needs read on the linked table, that column readable and unmasked for the importer, and every row of that table in their reach. Otherwise each line's "found" or "not found" told someone who reads no customers whether an address is a customer's.
