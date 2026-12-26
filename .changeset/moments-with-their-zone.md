---
"@adminium/server": patch
---

On SQLite, an add-on that keeps a ledger is now handed dates with a time as the exact moment in UTC, as it already was on Postgres and MySQL. Before, it got the server's own clock time with no zone, so hours counted by an add-on could be off by the server's distance from UTC, and a return of a paid order was priced as of a moment that was off by as much. On a server that runs on UTC the moments are the same as before.
