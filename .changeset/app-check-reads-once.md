---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
---

Checking an app before an install or an update is quicker on a large database: the database is asked for its tables once, not once for the app and again for every add-on it uses. While the check runs, the Apps page says so.
