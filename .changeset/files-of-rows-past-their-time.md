---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

The files of a row go with it when its time is over: a document or a recording an app keeps for a time was removed from the list, but its file stayed in the file store. It now goes to the bin, as the files of any deleted row do, and is gone for good when the bin is emptied. That holds when the server stops in the middle too: the next night finishes it. Files that earlier versions left behind are counted on Record keeping, and nothing deletes them by itself.
