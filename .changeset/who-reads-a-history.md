---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/meta": patch
"@adminium/i18n": patch
"@adminium/ui": patch
---

A table can say who reads its rows' history. With `history: "named"` on a table, when, how and by whom a row was changed is told only to a role that holds `table:@<ref>:history`, for the rows that role reads, and to the Super Admin. It holds a record's history, its removed rows, the audit log and the name of who changed a field. A colleague sees a shift on the rota, and not that it was moved. An add-on's table takes the word too, and `appGrants` says whether an app may be given it. Tables without the word stay as they were. Needs Adminium 0.4.17.
