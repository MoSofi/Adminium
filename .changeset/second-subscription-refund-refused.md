---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/meta': patch
'@adminium/i18n': patch
---

When a member ends up with a second subscription for one membership, Adminium cancels it and refunds what it took. If the payment service refused that refund, the membership still said that the money was refunded. GoCardless, for example, makes no refund in the first days after a debit. Now the membership says that the refund is not confirmed yet, and Adminium asks for it again every day, also for a debit that is still on its way and after days on which the payment service could not be reached. A refund that was made is followed until it has arrived. What is refused for ten days, or comes back, is handed to a person, with a sentence that says so.

People who manage payments can now mark such a membership as checked, under Payments, Memberships. That ends the asking for good, for example because the money was given back by bank transfer, whatever else happens to the membership afterwards. A refund that was on its way by then is still followed: if it comes back, the membership is marked again.

This also works on a membership that has ended. The people who manage payments get a notification when money of such a second subscription is left for them on an ended membership, or when the membership was removed together with its database connection.
