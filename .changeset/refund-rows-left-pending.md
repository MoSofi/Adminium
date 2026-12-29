---
'@adminium/server': patch
---

Refunds: in an app that keeps its own list of refunds, a refund that went on saying "pending" or "asked" although it was done or had failed is put right by itself after the update. No money is sent for it. An email the app sends once a refund is done goes out then.
