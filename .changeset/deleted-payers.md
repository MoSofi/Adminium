---
"@adminium/server": patch
"@adminium/i18n": patch
---

People who deleted their own details while they paid for a membership, and are still charged, are found once after the update and marked "needs a look" in Payments > Memberships; the payment managers are told how many. Only where it is certain: the activity log holds the person's own delete, their row is still empty, they are the one who pays, and the payment service says the subscription runs with no end. Nothing is cancelled or refunded by itself.
