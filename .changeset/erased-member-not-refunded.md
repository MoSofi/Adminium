---
'@adminium/server': patch
'@adminium/meta': patch
---

Two faults that cancelled or refunded a member's own payments by mistake are mended. Both could happen since 0.4.0. In both, Adminium took the member's own subscription for a second one made by accident.

**A member who was erased.** Erasing a person empties the payment service's references on their membership once it has ended. If an event of that same subscription was read afterwards, everything the member had ever paid was refunded, without telling anybody. A membership without its references now never has a subscription cancelled or refunded for that reason, also by a job that was waiting already.

If you erased members with a paid membership, look at your payment service for refunds of all payments of a former member, one or several, made within moments of each other. Stripe shows the reason "duplicate" on them; PayPal and GoCardless show none.

**A member who joined from a free trial without a card.** If the payment service's news of the new subscription, or of its first payment, was handled before the sign-up itself, the subscription was cancelled at once and the first payment refunded. This could happen with Stripe and GoCardless. Adminium now asks the service about the member's own sign-up first, and waits when the answer is not certain. A real second subscription is still stopped and refunded.

If you offer free trials without a card, look at your payment service for a subscription that was cancelled and refunded right after a member joined from their trial; where the first payment was still to come, it was only cancelled. In Adminium the membership was marked with the note that a second subscription was cancelled and refunded. These members did nothing wrong: tell them so, and invite them to join again.

**Erasing somebody who has a payment page open** now closes that page at the payment service. PayPal cannot close one: if it is approved afterwards, the subscription is stopped and the payment refunded.
