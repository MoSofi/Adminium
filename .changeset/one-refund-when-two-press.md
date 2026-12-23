---
"@adminium/dashboard": patch
"@adminium/i18n": patch
"@adminium/server": patch
---

Payments: a refund that is owed is given once. When two people refund the same payment, at the same moment or one of them from a page opened earlier, one refund goes out and the other person is told that it was given already. The refund dialog starts with the sum that is owed and shows the last refund of the payment, so a second one for another reason stays possible. The payment service's reason for a refund it refused is now kept with what is owed on a purchase too, and staff are told once, not also of a failed refund.
