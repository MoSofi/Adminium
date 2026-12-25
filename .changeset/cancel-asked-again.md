---
"@adminium/server": patch
---

A cancelled membership that is paid by link leaves nothing open to pay. When somebody saved the same row at that moment, a cancel could stop halfway and leave a renewal open to pay. Adminium now tries again by itself, and cancelling once more, by the member, by staff or from the cancel page, finishes what was left. Nobody is mailed or refunded twice.
