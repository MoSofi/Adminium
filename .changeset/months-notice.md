---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/meta": patch
"@adminium/public-client": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

A membership can be left with a month's notice once its first term is over. An app maps `"noticeMonths"` on its plans: a cancel then ends the membership that many months after it arrived, or with what is paid when that is sooner. Nothing more is charged, access ends on that day, and what was paid for the days after it goes back by itself; where the payment service refuses, the payment is marked "Refund owed" and the payment managers are told. The member's page, the cancel page's receipt and a recorded letter name the day and the sum. `"endsAt"` on the member row holds the day a cancelled membership ends. A plan without the column ends as before. What staff refunded earlier for another reason does not count against that sum, up to what the payment still holds; if they refund between the cancel and the day, the member and the payment managers are told the new sum. A charge in dispute waits until the bank has decided.
