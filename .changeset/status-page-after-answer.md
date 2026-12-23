---
"@adminium/server": patch
"@adminium/dashboard": patch
"@adminium/meta": patch
---

Right after somebody answers on a status page, the page shows where the row stands now. It said "Thank you" while the step below still waited for the answer, because the app's rules that move the row on had not run yet. The page now waits a moment for them, and for the rows an answer issues that its sums are added up from, and reads again by itself where they take longer. It waits for what this answer set off alone, never for another customer's. Whoever answers late, from a page that was open since before, is told what was answered already and sees the same page.
