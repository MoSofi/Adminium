---
'@adminium/server': patch
---

A member who was erased no longer gets every payment back by mistake. Erasing a person empties the payment service's references on their membership once it has ended. If an event of that same subscription was read afterwards, Adminium took it for a second subscription made by accident, and refunded everything the member had ever paid, without telling anybody. This could happen since 0.4.0. A membership without its references now never has a subscription cancelled or refunded for that reason, also by a job that was waiting already.

If you erased members with a paid membership, look at your payment service for refunds of several payments of one former member, made on the same day. Stripe shows the reason "duplicate" on them; PayPal shows none.
