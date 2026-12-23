---
"@adminium/i18n": patch
"@adminium/meta": patch
"@adminium/public-client": patch
"@adminium/server": patch
---

A member may withdraw until the 14 days are over, also when the membership has ended meanwhile, by staff or by the member's own cancel. The member's page offers it on the ended membership, where something was paid for it.

- The withdrawal gives what it gives by the day the membership ended, less every refund made since that day, and never more than was paid. A refund staff gave with the end and still owe becomes a part of it.
- `memberships.withdraw` answers `refund`, what still comes back (null: nothing more does), and `pending`, a payment still on its way at the bank. The notice under the UK rules says the same.
- What was paid at the desk goes back by hand: the payment managers are told the sum, and by when.
