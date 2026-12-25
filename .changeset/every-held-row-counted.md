---
"@adminium/server": patch
---

The search for a person's data counts every row it finds, past 2,000 too, and a download that is too long for one file says how many rows are left out. On MySQL, a search for `jose@example.com` no longer finds what `josé@example.com` holds on an add-on's table.
