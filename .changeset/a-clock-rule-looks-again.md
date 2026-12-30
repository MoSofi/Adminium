---
'@adminium/server': patch
'@adminium/meta': patch
---

Automations: a rule on a schedule asks its conditions of each row once more as the row's run begins. Until now a run that began late acted on what the schedule had seen: it could undo a choice somebody made in between. A row that no longer matches is skipped, the workflow log says so, and a rule that runs once per record still runs for it when it matches again. A rule meant to act on every row as it was at the scheduled moment now skips those changed before their run began.
