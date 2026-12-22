---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/manifest": patch
"@adminium/add-on-contracts": patch
"@adminium/public-client": patch
"@adminium/i18n": patch
---

A membership can start after the withdrawal period. An app that maps `memberships.member.startsAt` (and a `scheduled` status) gets it: a member who does not ask to start at once is `scheduled` until the fifteenth day. Until then it gives nothing and nothing is charged; the first charge, or the first pay link, falls on that day, the minimum term counts from it, and it can be cancelled or withdrawn from before it begins. A payment add-on is told apart a later start from a free trial (`firstChargeFor`). A joining fee charged with a card's first period no longer marks the membership as needing a look.
