---
'@adminium/server': patch
---

On PostgreSQL, the address of a record whose key is not a number (or too large for the column) answers "not found" instead of a server error. On MySQL, `1abc` no longer opens record 1.
