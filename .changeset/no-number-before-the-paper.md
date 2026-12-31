---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/add-on-contracts": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

An invoice or a credit note is not issued before its document can be made. If the invoice add-on asks for it (`askFirst` in `originals()`), issuing is refused with the list of what is missing, and an invoice stays a draft that can be put right. A number without gaps that this save would have given is not used. For one that was issued before and is held back, the empty fields it waits for can be filled in on the locked record (`fill`), and then it is made. Two originals can never get the same number, not even on two servers at the same moment. A copy of a credit note names whom the credit note was issued to, also when its invoice went to another customer since. The check before issuing also answers `hints`: what holds nothing back and is worth a look, such as a customer's name that the PDF would print as question marks.
