---
'@adminium/manifest': patch
'@adminium/add-on-contracts': patch
'@adminium/server': patch
'@adminium/i18n': patch
---

An action of an add-on's ledger can take a row that may be left empty (`rowRef?`): material taken for a job, or for none. And an add-on that keeps stock can say that something is blocked, as a reason to refuse a save and as a note; the dashboard says it in the reader's language.
