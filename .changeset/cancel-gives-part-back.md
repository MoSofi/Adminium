---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/meta": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

A cancelled record can give back a part of its money. An app names the sum with `refundOn.amount`, a column that Adminium works out by a formula; without it, everything goes back as before. The newest online payment gives first, never more than it still holds, and nothing in the column gives nothing back. What was not paid online is marked "Refund owed" with its sum, for a person to give back by hand. Activity and the notice name what is still left to give. A table names a sum or a buyer's withdrawal (`withdraw`), not both.
