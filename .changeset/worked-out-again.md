---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/add-on-contracts": patch
"@adminium/dashboard": patch
---

When an add-on worked nothing out for a row, a page of the add-on can now ask for it to be worked out again (`useWorkOutAgain`). The add-on names who may ask, by the right to correct its rows (`again` on the action of its ledger); without that nobody may. A row that already has its result is left alone, so asking twice never counts twice.
