---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/add-on-contracts": patch
"@adminium/meta": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

Add-ons that keep stock: a ledger's read can ask for only the columns its code needs, and one save can read more rows. A column can be kept for the ledger's own code, so nobody changes it by hand (`ledgerOnly`). Three new reasons for a refused save: a number that is in stock already, one that is not in stock, and goods that belong to somebody else.
