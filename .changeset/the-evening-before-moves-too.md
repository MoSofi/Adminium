---
"@adminium/server": patch
---

A time worked out from a followed date moves with it. When a show moved to another day, its orders and tickets took the new door time but kept the old "evening before", so the reminder could go out on the wrong day. Orders and tickets already stored are put right the next time the show's door time changes.
