---
"@adminium/server": patch
"@adminium/adapter-postgres": patch
---

A save on PostgreSQL that waits for somebody else's now waits ten seconds at most, and is then told to try again: `409` `WRITE_CONFLICT` with `retry: true`, and `PUBLIC_SLOT_BUSY` to a customer. Before, it ended in an internal error after fifteen; a save that got its turn between the tenth and the fifteenth second went through, and is refused now. Nothing is saved, and the same save goes through once the other is done.

- A save the database cuts off for its time, on PostgreSQL, MySQL or MariaDB, answers `WRITE_CONFLICT` with `reason: "OUT_OF_TIME"` and no `retry`: it would run as long again.
- A read of a table that is being changed answers `503` `READ_BUSY`, "This is being changed at this moment. Look again shortly.", instead of an internal error. A slow list or report keeps its own answer.
- An undo that was given up this way can be tried again while its minute lasts.
- A wait you set yourself stays: in the connection's address (`options=-c lock_timeout=…`), on the role, on the database or in the server's configuration.
- A pooled address (Neon's pooler, Supabase's port 6543, pgbouncer) refuses such settings, so there a save waits as before.
