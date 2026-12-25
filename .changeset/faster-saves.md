---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/manifest": patch
"@adminium/adapter-postgres": patch
---

Saving many rows at once is much faster, on all three databases. In our tests with a club's fee run, a save with 1,000 rows below it takes about 4 seconds on PostgreSQL where it took two minutes, a change of 1,000 bills at once about 10 seconds where it took almost three minutes, and a file of 5,000 payments about 13 seconds where it took almost one. What is saved is the same: the same totals, numbers, mails, log and refusals. Adminium now reads its own settings and the schema once per save, adds up the totals of many rows together, and keeps the schema in memory until something changes it, here or on another server that uses the same database.

Each link a total goes over now has an index. Adminium makes it with the table at an install, and in the background for tables that are there already, without holding up a save. The server's log and `adminium app check` name a link that has none.
