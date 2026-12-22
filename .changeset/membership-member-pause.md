---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/manifest": patch
"@adminium/add-on-contracts": patch
"@adminium/public-client": patch
"@adminium/i18n": patch
---

A member can pause their own membership, by the rules of their plan. An app that maps `memberships.plans.memberPause` and `memberships.pauses` gets it: how long, how many in twelve months, the notice, a fee paid before the pause is booked, and whether the pause moves the end of the minimum term. The member reads the dates, the fee and the term before and after (`memberships.previewPause`), and only that is booked (`memberships.pause`). The pause ends by itself: a declined card then makes the membership past due and is tried again on days 1, 3, 7 and 14. Members paid through a service pause only where its add-on says it can bring a pause back (`resumesAtOnce`). A payment add-on that changes prices from the next period only is no longer offered for an upgrade at once: what it said of itself did not reach the server. If the payment service does not give a pause's fee back, the payment is marked as a refund owed and whoever manages payments is told.
