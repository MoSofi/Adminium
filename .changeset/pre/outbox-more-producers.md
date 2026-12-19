---
"@adminium/server": patch
"@adminium/manifest": patch
---

An app's outbox takes up to 64 producers, as many as it may have email templates (32 before). More than 32 is the word `outbox.moreProducers`, from 0.4.0-rc.19.
