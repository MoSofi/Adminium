---
"@adminium/server": patch
---

New apps are paid in your database's currency: when you install an app that takes payments, its settings start with the currency set for the database instead of the app's own (often USD or EUR), unless the app or you name another. An app you already have keeps its settings as they are: if its currency differs from the database's, look at it in the app's settings.
