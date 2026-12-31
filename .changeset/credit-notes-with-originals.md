---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/meta": patch
"@adminium/add-on-contracts": patch
"@adminium/i18n": patch
---

A credit note on a part of an invoice can have one original, as the invoice has: made once, with its own number, for whom the invoice was issued to, and kept as long. It waits for the invoice's original. The credit note can list the invoice's lines (`of` in a document's `collection`), and say which tax rate it takes back (`rate` in a shape's `books.credits`), so the books take it from the sales of that rate. Where the credit note's own mapping names nobody, it names the customer of its invoice; if it can't, it is not drawn, and says which detail to map. Add-ons that make no such original draw credit notes as before.
