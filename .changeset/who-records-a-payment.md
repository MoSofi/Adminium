---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/meta": patch
---

An app can say who may record a payment by hand: `payments.payables[].recordBy` names its roles, or the right to give refunds. It is asked everywhere a payment can be written: on the Payment panel, for a membership at the desk, in the payments table, in an import and with an API key. Apps that say nothing work as before, and `app check` tells their author which roles could record a payment though they have no other right to money.
