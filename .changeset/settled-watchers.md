---
"@adminium/manifest": patch
"@adminium/server": patch
---

A watcher of a column a total moves after a save (an issue's `when`, an outbox producer's `onChange`, a rule's `changedColumn`) is refused unless the column is a formula over the total that carries `"announce": true`: a rollup, its balance, or an unannounced formula over one is never told of its move, so such a watcher never fired. The settled move of an announced formula is heard by all of them, and by open screens. A rule made by hand on such a column is refused at the save the same way.
