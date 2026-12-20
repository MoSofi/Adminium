---
"@adminium/server": patch
"@adminium/manifest": patch
---

A formula compares two columns of its row with `same` (`formula.same`): two links naming one row, two numbers by value, or the same text, both filled. An `eq` or `neq` whose value names another column that its own column can never hold, which was always false and said nothing, is refused at install. Needs Adminium 0.4.4.
