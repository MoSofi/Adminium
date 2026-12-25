---
"adminium": patch
"@adminium/server": patch
"@adminium/meta": patch
---

On SQLite, a text with an underscore, a percent sign or a backslash is found again. A scheduled automation that looks for such a text ("status is awaiting_transfer") started nothing, a count of related records with such a condition was always 0, a section of a summary mail stayed empty, and a search on an add-on's page, among people or among e-mail templates found nothing. PostgreSQL and MySQL were right. **If you wrote such a scheduled automation yourself and your data is in SQLite, look at it before you update: at its next time it starts for every record that matches, old ones too.** On MySQL, searching the files by name no longer answers with an error.
