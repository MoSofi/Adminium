---
'@adminium/server': patch
'@adminium/i18n': patch
'@adminium/add-on-contracts': patch
---

Accounting: an invoice or a credit note whose customer was removed before it went to the books no longer goes under the name "Erased person". It waits for a person, says why, and can be sent to a collective contact or be entered by hand and left out. What was sent before the removal stays as it is. An add-on for a bookkeeping service is told when a look follows a create that was never answered (`find` with `afterPut`), also when a later create was refused or this is a restored server: only then may it finish what belongs to that create.
