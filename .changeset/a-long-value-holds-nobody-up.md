---
"@adminium/server": patch
---

One value of a form can no longer hold the whole server up. A number such as `1e99999999` in a column that a formula or a total reads, and a text of many thousand characters where an e-mail address goes, were worked on for seconds or minutes, and nobody else was answered meanwhile. Both are now judged at once and refused as before. A formula reads a number of more than 400 digits as none.
