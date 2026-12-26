---
"adminium": patch
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/i18n": patch
---

On SQLite, a text with an underscore, a percent sign or a backslash is found again. A scheduled automation that looks for such a text ("status is awaiting_transfer") started nothing, a count of related records with such a condition was always 0, a section of a summary mail stayed empty, and a search on an add-on's page, among people or among e-mail templates found nothing. PostgreSQL and MySQL were right. On MySQL, searching the files by name no longer answers with an error. The activity log's filter reads such a text as it is written, too.

If you use SQLite, no automation starts for all your old records at once because of this:

- **One you made yourself that never started for this reason, and that matches records now, is switched off once at the update.** Everybody who may manage automations gets a notice with their names and how many records each matches; the automation's own page says it too. Switch on what you still want: it then starts for every record that matches.
- One that came with an app or an add-on stays on. The records that match on the day of the update are taken as seen; it starts for what matches from then on.
- One that counts related records ("each day, for each customer with a bill that is past_due") stays on and is named in the notice, because it counted wrongly until now. Where it would now do something for a customer that it never did, it waits until the records it counts have changed. Where it did something only because the count was always 0, it stops.
