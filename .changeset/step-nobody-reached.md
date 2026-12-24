---
"@adminium/server": patch
---

A status page no longer ticks a step nobody reached. A step that says when it was reached and has no time was passed over, so it is left out: a repair that never waited for parts does not show "Waiting for parts" as done. A step whose app names no time for it is ticked as before.
