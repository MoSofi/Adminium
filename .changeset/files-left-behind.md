---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

Record keeping lists the files nothing uses any more, and a Super Admin can delete them. The new tab "Files left behind" says how many there are, how large and how old, with their names, their pictures and the record they belonged to. A file is listed once it is 30 days old, no row, setting, page, waiting message, hold or kept copy names it, and the record it was attached to is gone. Adminium looks once a week, or when asked, and never deletes one by itself; before a deletion each file is checked again. While a database or a table can't be read, nothing is listed, and the page names what is in the way. A listed file that belonged to a record of a read-logged table is written to the read log before it is shown. Erasing a person also leaves a file that somebody else's row names.
