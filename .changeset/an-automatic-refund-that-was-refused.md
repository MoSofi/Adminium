---
"@adminium/dashboard": patch
"@adminium/i18n": patch
"@adminium/meta": patch
"@adminium/server": patch
---

Payments: when a booking or an order is cancelled and its automatic refund is refused by the payment service, staff no longer read "Refunded automatically". That is said once the service has taken the refund. A refund it refuses, at once or days later, or that cannot be asked for, is listed as "Refund owed" with the service's reason, and the payment managers are told once. For a test payment, also one of a membership, they read that it was a test and that no money is owed. For an app that keeps its refunds as rows, a refund asked for a member's or a buyer's withdrawal is no longer asked a second time when its row is brought up to date.
