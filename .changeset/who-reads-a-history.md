---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/meta": patch
"@adminium/i18n": patch
"@adminium/ui": patch
---

A table can say who reads its rows' history. With `history: "named"` on a table, when, how and by whom a row was changed is told only to a role that holds `table:@<ref>:history`, for the rows that role reads, and to the Super Admin. It holds a record's history, its removed rows, the audit log and the name of who changed a field. A rule that a change of such a table sets off (a mail, a notice, a web request) stands on the right of whoever wrote it: they hold `history` on every row when they save it, switch it on, copy it or try it, and at each run. A run whose writer has lost it is cancelled and says so. The audit log leaves out every entry about such a table, however the entry names it, and an entry about a payment, a pay link, a text or a connected account now says which database it is of. A colleague sees a shift on the rota, and not that it was moved. An add-on's table takes the word too, and `appGrants` says whether an app may be given it. Tables without the word stay as they were. Needs Adminium 0.4.17.
