---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/meta": patch
---

A staff table may say whether each person has a second factor: `rules.secondFactor: { user }` on a yes/no column with a default (`column.secondFactor`). Adminium keeps it when the row is written and on every row naming the person when they set one up or take it off; it is read under the normal table grant, and a write that would change it is refused (`ADMINIUM_DECIDES`). Needs Adminium 0.4.4.
