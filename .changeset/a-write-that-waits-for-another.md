---
"@adminium/server": patch
"@adminium/adapter-postgres": patch
---

A save that waits for somebody else's on PostgreSQL is told to try again, mostly after ten seconds, instead of ending in an internal error after fifteen: `409` `WRITE_CONFLICT` with `retry: true`, and `PUBLIC_SLOT_BUSY` to a customer. Nothing is saved, and the same save goes through once the other is done. A save the database cuts off for its time, on PostgreSQL or MySQL, answers the same way. A slow list or report keeps its own answer. A wait you set yourself in the connection's address (`options=-c lock_timeout=…`) stays.
