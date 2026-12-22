---
"@adminium/server": patch
---

On SQLite, the tables an app or an add-on made now refuse a text where a number goes, a word that is no yes or no, and broken JSON, as they already do on PostgreSQL and MySQL. Until now SQLite kept such a value, and every total counted it as nothing. It holds for a new row, a change, a save with rows below it, a bulk edit, an import and a customer's write. An empty field is still taken, a row that holds such a value from before can still be changed in its other fields, and your own tables stay as they were.
