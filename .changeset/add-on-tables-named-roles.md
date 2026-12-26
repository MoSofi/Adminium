---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

An add-on can keep a table for the roles that name it, as an app can: `"access": "named"` on the table. A role that may use every table then no longer reads it, in lists, search, exports, the activity log or the assistant. When an update adds this to a table you already use, the check first shows which of your roles lose it and what they lose. You say yes to that list and to no other: when a newer version has arrived meanwhile, or somebody was given one of the roles, it is shown anew. A version that opens such a table again is asked about in the same way.
