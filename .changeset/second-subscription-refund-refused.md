---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
---

When a member ends up with a second subscription for one membership, Adminium cancels it and refunds what it took. If the payment service refused that refund, the membership still said that the money was refunded. GoCardless, for example, makes no refund in the first days after a debit. Now the membership says that the refund is not confirmed yet, and Adminium asks for it again every day, also for a debit that is still on its way and after days on which the payment service could not be reached. A refund that was made is followed until it has arrived. What is refused for ten days, or comes back, is handed to a person, with a sentence that says so.

People who manage payments can now mark such a membership as checked, under Payments, Memberships. That ends the asking, for example because the money was given back by bank transfer.
