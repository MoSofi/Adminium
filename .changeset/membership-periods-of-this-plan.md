---
"@adminium/server": patch
"@adminium/i18n": patch
---

A plan with a fixed number of payments now counts only the payments made on that plan. Before, a member who paid by pay link and changed to a plan of 12 payments after a year on another plan was ended at once, because the first year was counted too. A payment you refunded still counts as one of the 12, so no thirteenth is charged. If the app does not note which plan each payment was for, and Adminium cannot be certain, it ends nobody: the membership is marked "needs a look", and you count the payments and cancel it after the last one. If you sell such plans by pay link, check Admin › Payments › Memberships for members who changed plans and were ended too early.
