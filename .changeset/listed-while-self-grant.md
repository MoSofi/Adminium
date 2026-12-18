---
"@adminium/manifest": patch
---

A role whose reach counts a listing only while a column holds a value (`listedWhile`) is refused at install when the same role may write that column on the listing table, by a change or a new row: a teacher could tick their own listing's `grades` and grade the course. Keep the column out of the role's `writable` and `creatable` there, or its values off the counted ones.
