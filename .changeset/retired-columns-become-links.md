---
'@adminium/server': patch
'@adminium/manifest': patch
'@adminium/docs': patch
---

**An app update can retire a column and turn its values into links.** A table of an app may list `retired` columns: ones the app no longer declares and the database still keeps. The update that first retires one makes it optional (Postgres drops NOT NULL, MySQL modifies the column, SQLite rebuilds the table), so new rows are no longer refused for leaving it out. With a `link`, it also writes the declared rows into the linked table while that table is empty, named in the language of the person who runs the update, and links each existing row to the row whose key column holds its old value. A value that names no row is left unlinked; a link already set is never moved; running the update again writes and links nothing twice; a fresh install never runs the step. The manifest check refuses a column the table still declares, a link that is not a nullable link of the table, a key column that may find two rows, rows that do not carry their key, and `retired` on an add-on.
