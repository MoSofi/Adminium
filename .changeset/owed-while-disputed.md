---
"@adminium/dashboard": patch
"@adminium/i18n": patch
"@adminium/meta": patch
"@adminium/server": patch
---

A refund that is owed while the bank holds a dispute on its payment waits for the bank, and nobody is asked to pay it another way meanwhile. That holds for a withdrawal, a notice, a membership staff end, a cancelled order or booking and a pause fee.

- The payment managers are told once, as it becomes owed: the sum, the day it is due by law where there is one, that the payment is disputed, and the two ways out. They are told again shortly before that day while the dispute is open. The member's mail says that the refund waits for the bank's decision.
- A dispute that is won sends the refund by itself. One that is lost settles it with what the bank gave back.
- Payments › Activity shows "Refund owed" beside "Disputed". The two are checked apart: a check on the dispute leaves the refund owed.
- Where a refund was marked as paid another way and the bank gives the money back as well, the payment managers are told that both were paid.

What staff give back as they end a membership is written down before it ends, and the hourly run finishes an end or a refund that was cut short. A member's withdrawal counts also when staff ended the membership in the hour before: what it gives is worked out once, less what staff gave back, and never more than was paid. The answers and the mails name the sum that was sent or is on its way.
