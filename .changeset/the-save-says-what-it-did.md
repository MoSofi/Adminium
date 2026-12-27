---
"@adminium/server": patch
"@adminium/adapter-sqlite": patch
"@adminium/meta": patch
---

When two people save the same record at the same moment, everything that follows a save now goes by what that save really changed: the activity log, Undo, emails, automations, refunds, live screens and add-ons. Before, some of them could name an amount the other save had already changed, and Undo could bring back such an amount. A record moved twice in one save is told with its final totals, and a price typed by hand is kept when its quantity is back in the same price band.
