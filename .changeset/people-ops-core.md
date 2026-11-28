---
'@adminium/server': patch
'@adminium/manifest': patch
'@adminium/meta': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
'@adminium/widgets': patch
---

**What a staff app like People needs, in the engine.** An app can now declare a leave table (`table.leave`) and get one door for it: requests, two-step decisions, covers, changes, cancelling, coming back early, sickness reported a day at a time, past days recorded, and a manager's queue, team and away answers, each reader seeing only what their part in a request allows. Balances are dated lots worked out by one pure core shared with the app's demo, with presets for England and Wales, Germany and the US that state what they don't model, and HR's period runs (year close with proved notices, recounts, changes of terms, a leaver's statement, a company closure, opening balances), each previewed, applied a person at a time and undone newest first.

Staff accounts can follow an app's people (`staffAccounts`): HR invites, suspends and ends access on a set day; a role can follow the data (`followsFrom`), a Starter becomes an Employee on their first day, and people can be brought in from a file (`personImport`). A table can be named-access only (`access`) and read-logged (`readLog`); record classes (`recordClasses`) keep and sweep records by their own rules, with holds; Record keeping in the console shows what's kept, held and who opened what; an accountant's leave report has its own grant and logs every download; and a staff person can be found, exported and erased by their account.

New opt-in words, each with no effect until a manifest uses it: `stamp.follows`, `fromTemplate`, `expiryNotice`, `clearsWithLink`, `notLoop`, `identity`, and the `leave-figures` widget binding.
