---
"@adminium/server": patch
---

A cancelled membership that is paid by link leaves nothing open to pay. When somebody saved the same row at that moment, a cancel could stop halfway: a renewal already written stayed due, the member went on reading as active, and cancelling again was refused. Adminium now tries again by itself, and cancelling once more, by the member, by staff or from the cancel page, finishes what was left. Nobody is mailed or refunded twice.
