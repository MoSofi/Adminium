---
'@adminium/server': patch
'@adminium/docs': patch
---

**An app's earlier legal texts are copied after its starting rows.** An update that brings a table of legal-text versions together with its first rows now copies them into Adminium: the copy used to run before the rows were written, found the table empty, and was never tried again. A copy that finds nothing now runs again on the next update, as long as the install has no version of its texts in Adminium yet.
