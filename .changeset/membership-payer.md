---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/public-client": patch
---

A guardian can join a membership for a child. An app that maps `memberships.member.payer` gets it: the guardian names the child they follow when they join (`memberships.start({ for })`), the child is the member and books on it, and the guardian pays. The card, the plan, the end and every other action are the guardian's alone; the child reads that they hold it. Two children on one plan hold one each, and each has a free trial of their own. The public cancel page no longer ends a membership for its member when somebody else pays for it.
