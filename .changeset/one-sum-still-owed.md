---
"@adminium/add-on-contracts": patch
"@adminium/i18n": patch
"@adminium/meta": patch
"@adminium/server": patch
---

What is still owed back of a payment is worked out in one place: what is due, less every refund made or on its way since then, less what was marked as paid another way, less what the bank took with a dispute. It is asked for again right before money is sent and before anybody is told.

- What a person marks as paid another way stays counted. Should more become owed later, only the rest is asked of the payment service.
- Before Adminium sends money back by itself, it asks the payment service what it gave back of that payment. Where the service cannot say and the money became owed a while ago, nothing is sent: the payment managers are told the sum, and to look at the payment service first.
- Every refund since the money became owed counts, whoever made it: also one made by hand while Adminium's own is still on its way, and one made by hand after staff ended a membership with a refund and before that end was on record.
- Where the payment service names money it gave back that Adminium has not heard of, nothing says what it was for. Nothing is sent by itself then: a person is told what is owed. Once that refund is heard of, or fails, the sum is worked out again.
- A purchase paid with more than one online payment is never marked "Refund owed" for more than is owed in all.
- A cancelled order's refund and a pause fee are owed again, and told again, where a lost dispute is won after all or a refund of them fails later.
- The hourly run also finds what goes back by hand after a withdrawal, the fee of a pause that was dropped, and what is missing of a refund promised for a later day, and tells the payment managers once.
- A payment service may answer `refundedOf`, what it gave back of a payment so far (`payment-provider@1`, `subscription-provider@1`). It is optional.
