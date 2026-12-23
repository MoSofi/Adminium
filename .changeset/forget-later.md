---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
"@adminium/public-client": patch
---

"Delete my details" now waits while you keep a person's records on hold, as erasing them from Studio already did. Nothing is changed, and the person reads that it can't be done right now and that their request has reached the team (`409` `PUBLIC_FORGET_LATER`), never why. The request stands under **Record keeping → Holds**, with the day they asked. Whoever may open that page gets a notification, and another once the hold is lifted and the deletion is due.
