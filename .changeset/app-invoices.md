---
"@adminium/server": patch
"@adminium/manifest": patch
---

An app that keeps its invoices in tables of its own can say so (`books.invoices` in its manifest). Its invoices and credit notes then have one original each, and on a table with `states` none is issued before its document can be made, as with invoices built on an add-on's shape. Invoices sent before the app says so stay as they are. The check before issuing (`documents/check`) also takes the values of a row that is not saved yet: it answers what would hold the document back and stores nothing.
