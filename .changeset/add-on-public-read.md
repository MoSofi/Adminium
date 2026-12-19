---
"@adminium/server": patch
"@adminium/manifest": patch
---

An app's people may read an add-on's rows that their own app row links: an affiliate signed in to the app reads their own Earnings lines. The add-on lets a table be read (`requiredSchema.tables[].publicRead: { via, columns }`), and the app says through which of its rows (`publicReads: [{ addOn, table, select, through: { table, link, via } }]`). Read only, through the parent entry's whole scope at each request; the read rides the app's key while the add-on is here for the app and lets it be read. Words `publicReads` and `table.publicRead`, from 0.4.1.
