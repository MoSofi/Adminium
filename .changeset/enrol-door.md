---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/public-client": patch
---

The enrol door: `enrol` on a person's own read of their enrolments opens `POST /public/enrol/:ref/:id` (`enrol()` in the public client). A signed-in person enrols free on a course that allows it, or spends a credit of their own current membership within the month's credits; Adminium writes the credit and the enrolment with its own values, answers an enrolment already there, keeps one of two credits that raced for the last, and refuses with `PUBLIC_ENROL_REFUSED` and a reason. Word `publicAccess.enrol`, from 0.4.0-rc.18.
