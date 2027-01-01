---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

A payment for a membership is written down after the business has changed its currency. A period is asked for, and its payment compared, in the currency the membership was agreed in; any other payment in the currency it was asked in. Members who pay by a link are asked in the membership's own currency. Payments that were refused for this reason before are listed under Payments with a "Record it" button for the staff who handle payments. Where an app's total would add two currencies up, the payment is recorded and marked for a person to look at. A member agreed in the earlier currency can't be moved to another plan or price, since those are sums in the new one: the page says so, and a change that was booked before is dropped and marked for a person. The member goes on paying their own price. The regional settings now warn that open orders without a currency of their own are asked for in the new one.
