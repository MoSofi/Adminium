---
"@adminium/server": patch
"@adminium/manifest": patch
---

A public entry may carry a `name`, unique on its key, and a child names its parent by it: `visibleWith.entry` and `holds.via.entry`. A catalogue anyone reads and the courses a person holds can be two entries of one table, the outline a child of the catalogue and a course's posts held through the held courses. A row may be held through a row that is itself held through another (a report through its post through its course): two steps, never three. Words `publicAccess.name` and `publicAccess.holds.viaTwo`, from 0.4.0-rc.18.
