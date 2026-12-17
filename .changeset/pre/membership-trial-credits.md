---
"@adminium/manifest": patch
"@adminium/add-on-contracts": patch
"@adminium/server": patch
"@adminium/meta": patch
---

A no-card trial gives the plan's credits when the admin switches them on and the app's periods take a `trial` kind (`periods.trials`). A withdrawal gives an upgrade's difference back too; a payment service that changes prices from the next period only (`changesAtOnce: false`) is never offered an upgrade at once; plans priced in a business's own settings currency are offered; a grace is at most 30 days.
