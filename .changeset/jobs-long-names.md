---
"adminium": patch
"@adminium/server": patch
"@adminium/meta": patch
---

Background work is queued whatever an app, its tables and its records are called. On PostgreSQL and MySQL a job whose name was longer than 120 characters was refused, so with long table names or long record keys a calendar entry, a payment page or a link between two records could miss a change without a word. On MySQL, two records whose keys differ only by capital letters or accents no longer count as one. A server on a machine with a very long name runs its jobs too.
