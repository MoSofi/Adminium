---
'@adminium/manifest': patch
'@adminium/server': patch
'@adminium/meta': patch
'@adminium/i18n': patch
---

Accounting: gift cards that an add-on sells on a page of its own go to the books, as one entry a day, with what was left on the cards at the start. Each month shows whether the books owe as much on the cards as is left on them. An add-on says so with `books.cards`; `books.takings` in an add-on is refused, because nothing would come of it. While such cards are not sent, the books say how many were sold this month and the month before, and for how much.
