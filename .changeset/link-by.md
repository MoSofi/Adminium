---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/dashboard": patch
"@adminium/meta": patch
---

`rules.linkBy` fills a link with the one row of another table whose columns match the row's own (a lesson's progress to the learner's enrolment, by person and course): on a create and when a matched column moves, and by a job when the matched row is made later or moves, through the write service so the totals over the link settle. Only Adminium writes it. Word `rules.linkBy`, from 0.4.0-rc.19.
