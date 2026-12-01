---
'@adminium/server': patch
---

**An app's sample rows for an add-on may name the app's own starting rows.** A row of the file an app ships for an add-on (`sampleData.addOns`) that names one of the app's `seeds` rows by its label (`{"@ref": "<label>"}`) is now filed under that row, as the app's own sample file already could. Before, the row was left out without a word. A starting row the operator deleted since is not there to name: the row that names it is left out, and the rest still go in.
