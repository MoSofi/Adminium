---
'@adminium/server': patch
---

**A table with a before hook judges a change on what the writer saw again.** On a table whose writes run through a before hook (every table that records the legal texts an order was placed under, an outbox, a project hook), the state a screen loaded and the columns a form showed were lost on the way to the database. So an undo of a status move (packed back to paid) was refused as if it named no state, and a stale screen's move or a form that loaded a value someone has changed since was made instead of refused. Both now behave as they do on a table without a hook.
