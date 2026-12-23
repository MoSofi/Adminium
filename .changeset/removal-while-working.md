---
"@adminium/server": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

"Remove sample data" pressed while Adminium is still writing rows of the sample (a round of memberships, a timetable being made) takes all of it. Rows made or moved during the removal used to pass for records of your own, and kept every person and place they named. The removal now waits for the writing to end; when that takes longer than half a minute, the dialog says so and the rest goes by itself.
