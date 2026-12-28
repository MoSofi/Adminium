---
'@adminium/manifest': patch
'@adminium/server': patch
---

Accounting: an app can say that money given back before the sale is owed again (`refunds.beforeSale`). Such a refund is booked as money only, and the sale stands at the order's total.
