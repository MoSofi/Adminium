---
"@adminium/server": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

- An invoice, a receipt or a statement is in the currency its record is paid in, as the app says it, and no longer only in the one of a column called `currency`. A receipt takes the currency of the record it is for. Where nothing names one, a payment already made for the record does.
- **Changed:** where no currency is known at all, a document shows its amounts as plain numbers with two decimals, and no longer in US dollars. If your documents showed `$` only because no currency was set, set the connection's currency once after the update: Data connections, then Regional settings. The record page, the preview of a mapping and the Documents page say so where it is missing.
- A document that cannot be made without a currency is not made, and gives that as the reason.
