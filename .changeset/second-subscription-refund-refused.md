---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
---

When a member ends up with a second subscription for one membership, Adminium cancels it and refunds what it took. If the payment service refused that refund, the membership still said that the money was refunded. GoCardless, for example, makes no refund in the first days after a debit. Now the membership says that the money is not refunded yet, and Adminium asks for it again every day, also for a debit that is still on its way. What is refused for ten days is handed to a person, with a sentence that says so.
