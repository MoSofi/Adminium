---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/public-client": patch
---

The enrol door opens a third way: `{ "way": "membership" }`, for a member whose plan opens the course. `publicAccess.enrol.membership` names the member table and the enrolment's link to it, the plans (with conditions that leave out a plan that gives credits), and what a plan opens: every course (`everything`, a column of the plan row such as `covers: "all"`), the courses its link table names (`cover`, a collection), or both. The door writes the enrolment naming the person's own current membership; a plan that does not open the course is refused (`plan`), and so is a person with no current membership of their own (`membership`). A gate source that would open on such an enrolment without a `member` condition on that link is refused at install, so a member who stops paying loses the course at once, the enrolment and their progress kept. Needs Adminium 0.4.2.
