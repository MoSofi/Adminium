---
'@adminium/server': patch
'@adminium/manifest': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
'@adminium/docs': patch
---

**An app update can make a column optional again.** When a new version of an app lets a column of its own table be empty that the version before required (often asked for only on a condition, `requiredWhen`), the update now makes the column nullable in your database before it writes the new rules, and the update's review lists it as "may be left empty again". It changes no value and loses nothing; an update never makes a column required. Before, such an update stopped with "is never empty already" (the Online Shop's optional order email, updating from 0.2.27 or earlier), and running it again failed the same way: run it again now and it finishes.
