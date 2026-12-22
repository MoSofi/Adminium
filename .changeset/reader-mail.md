---
"@adminium/server": patch
"@adminium/manifest": patch
---

A mail can hold only what its reader may read. `"readsAs": "<entry>"` on an outbox producer sends the message only if its reader may read the row it is about through that public entry, asked when the message goes: a membership that ended, or a post hidden since, sends nothing. An `email.rows` block with `from: { "entry", "since", "orderBy", "limit" }` lists the rows that reader would see on the entry's page, for a weekly mail. `except` leaves out the writer and whoever hid them, `onlyWithRows` sends nothing when there is nothing to tell, and the day and the hour of a message by the clock may come from the app's settings.
