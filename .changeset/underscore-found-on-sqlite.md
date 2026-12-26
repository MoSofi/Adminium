---
"adminium": patch
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/i18n": patch
---

On SQLite, a text with an underscore, a percent sign or a backslash is found again. A scheduled automation that looks for such a text ("status is awaiting_transfer") started nothing, a count of related records with such a condition was always 0, a section of a summary mail stayed empty, and a search on an add-on's page, among people or among e-mail templates found nothing. PostgreSQL and MySQL were right. **A scheduled automation you made yourself that could never start for this reason, and that matches records now, is switched off once at the update, so it does not start for every old record at once.** Everybody who may manage automations gets a notice with their names and how many records each matches; the automation's own page says it too, and you switch on what you still want. One that counted wrongly stays on and is named in the same notice. On MySQL, searching the files by name no longer answers with an error.
