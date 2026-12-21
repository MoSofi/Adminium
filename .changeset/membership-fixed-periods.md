---
"@adminium/server": patch
---

A plan of a fixed number of periods ends after the last one at Stripe too. Stripe keeps no count of its own, and nothing told it to stop, so a member on such a plan went on being charged. Stripe is now told once the last period is paid.
