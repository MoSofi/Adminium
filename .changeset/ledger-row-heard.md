---
"@adminium/server": patch
---

A mail an add-on sends when its ledger adds a row is queued. Until now nothing was queued unless something else also listened for changes of that table. A rule on each new or changed row of such a table runs too.
