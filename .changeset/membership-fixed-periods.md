---
"@adminium/server": patch
---

A membership plan with a fixed number of payments now stops after the last one at Stripe too. Stripe was never told to stop, so a member on, say, a plan of 12 monthly payments went on being charged. Within an hour of the update Adminium tells Stripe to end each such membership with the period already paid for. Payments taken past the last one are not refunded by themselves: look at members on such a plan in Admin › Payments › Memberships.
