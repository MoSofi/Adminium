---
'@adminium/server': patch
'@adminium/meta': patch
---

Refunds: in an app that keeps its own list of refunds, a refund that went on saying "pending" or "asked" although it was done or had failed is put right by itself after the update. No money is sent for it, and a refund that somebody has changed since stays as they left it. If the refund ended more than 24 hours ago, no email goes out for it and no rule starts.
