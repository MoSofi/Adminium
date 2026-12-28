---
'@adminium/manifest': patch
'@adminium/server': patch
'@adminium/i18n': patch
---

Accounting: an app can say that money given back before the sale is owed again (`refunds.beforeSale`). Such a refund is booked as money only, and the sale stands at the order's total. An add-on can say which rows of its gift cards only brought value over from another system (`books.cards.way.brought`): they make no difference between the cards and the books, however old they are. While the days of an app were not looked through yet, the comparison says that the gift cards are not compared.
