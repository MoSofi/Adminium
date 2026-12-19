---
"@adminium/server": patch
---

The request log no longer carries a signed media link's token: `/api/v1/public/media/<token>` is logged as `/api/v1/public/media/[REDACTED]`.
