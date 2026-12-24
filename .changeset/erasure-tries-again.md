---
"@adminium/server": patch
---

Erasing a person goes through when somebody saves one of their rows at the same moment. The database may give up one of two such writes, most often on MySQL, and the person who pressed "Erase" was told to try again. Adminium now tries again by itself, a few times with a short pause, and says so only when that did not help. Nothing is deleted or counted twice.
