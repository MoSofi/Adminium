---
"@adminium/server": patch
---

A bulk edit, a bulk delete and a file brought in now save their rows together with what they move: the totals of the rows above them and the rows that follow them. Before, a server that stopped at the wrong moment could leave the rows changed and the totals as they were. If a total cannot be saved, a bulk edit now changes nothing, and an import leaves out that line and says so. A bulk edit that more than 50,000 rows follow together, or more than 10,000 that each work out an amount of their own, is refused with a sentence that says so, and changes nothing: make it in smaller parts.
