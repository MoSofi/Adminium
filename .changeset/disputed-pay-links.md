---
"@adminium/server": patch
---

A withdrawal during a dispute waits for the bank, whichever way the member paid. A payment by pay link was marked "Refund owed" at once, and the payment managers were told to pay it another way before the bank had decided. Now it waits as a subscription's charge does: won, the refund is asked of the payment service; lost, what the bank gave back counts, and only the rest is asked.

- A dispute the bank decided for the member is written down before anybody looks at what is still owed, so nobody is told to pay the same money again.
- A "Refund owed" somebody has checked, or that is over a month old, is told again only when its sum changes.
- Where an earlier refund of a payment by pay link fails after the withdrawal, what the member is missing is marked "Refund owed".
- A refund staff give as they end a membership, while the bank holds a dispute on that charge, is marked "Refund owed" at once, also for a subscription. It is sent by itself once the dispute is won.
