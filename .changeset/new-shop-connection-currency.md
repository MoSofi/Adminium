---
"@adminium/server": patch
---

New apps are paid in your database's currency: when an app that takes payments is installed, or its settings are saved for the first time, and nobody named a currency, it takes the one set for the database instead of the app's own (often USD or EUR). Settings that are already there are not changed: look at the currency in each app's settings if yours differs from the database's.
