---
'@adminium/server': patch
---

**An app update no longer stops at its derived-columns step when the database gives it up in a lock race.** The update fills the columns Adminium works out for the rows already there in one transaction, beside the live app's own writes; when Postgres or MySQL gave that transaction up (a deadlock) the update stopped with "Update it again to finish". The fill is rolled back whole and lands the same result however often it runs, so it now runs again, up to three times, and the update finishes on its own.
