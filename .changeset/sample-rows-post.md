---
"@adminium/server": patch
"@adminium/manifest": patch
---

An add-on's ledger action may let an app's sample rows post into it (`"sample": true` on the action). Once the app's rows for that add-on are in, each of the app's own sample rows that a rule posts into such an action on its create has the rule's `post` phase run through the write service, so the add-on's own code writes its rows (a payee's share of a sample payment) and every check of a real save holds. What it wrote leaves with the sample, adding again posts nothing twice, and a refused posting takes the app's rows for the add-on out again (`SAMPLE_POST_REFUSED`). Never on an action that holds or decides an amount. Needs Adminium 0.4.2.
