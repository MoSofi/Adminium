---
"@adminium/manifest": patch
"@adminium/meta": patch
"@adminium/server": patch
---

A row can take two resources for the same time (`occupies.resource` with two columns): a class takes its teacher and its room. Each is judged under its own lock, and a refusal says which one is taken. A rule with one resource works as before.
