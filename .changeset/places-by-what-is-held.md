---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/meta": patch
"@adminium/public-client": patch
---

An app can let people book a place in a class by what they hold: a membership, a pack, a single price, or nothing for a free class (`book` on the bookings table, and on the person's own entry). The place, what pays for it and the spot are taken in one save. Cancelling says first whether it is still free and what a late cancel costs. The front desk books through the same rule, and Adminium closes the bookings of a class that is called off and gives back what they took. A posting's give-back can carry inputs of its own (`reverse.map`), and an offer's tag can be a link.
