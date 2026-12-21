---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/i18n": patch
---

Members who cancelled a PayPal membership and went on being charged are cancelled for good after the update. Within the hour Adminium finds each membership that was cancelled (on the cancel page, by a letter you recorded, signed in, by your staff, with "End every membership", or by erasing the member) and that PayPal was never told of. It ends it at PayPal and keeps the days already paid for. A membership somebody did something to after the cancellation is left as it is, because the member may have stayed. Nothing is refunded by itself: if a member was charged after the end they had asked for, the payment managers are told how many there are, and each one is marked "needs a look" in Admin › Payments › Memberships.
