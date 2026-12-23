<!-- produced from apps/docs/src/content/docs/guides/take-payments.md § Disputes; do not edit -->

# Take payments: Disputes

When a customer disputes a payment with their bank, the payment is marked **Disputed** and the
people who set up payments are told. Answer the dispute in the Stripe or PayPal dashboard. While it
is open, the payment cannot be refunded.

A refund that becomes owed meanwhile (a cancelled booking, a purchase withdrawn from) waits for the
bank, and Activity shows it beside the dispute (from Adminium 0.4.14). Do not pay it another way: if the
dispute is won, Adminium sends it by itself; if it is lost, the bank has given the money back. If somebody
marked it as paid another way and the bank gives the money back as well, the people who set up payments
are told that both were paid.

When the dispute ends, Adminium records how:

- **Won:** the payment says the dispute was won, and nothing else changes.
- **Lost:** the money went back to the customer. It is recorded on the payment as a line of its own,
  "Dispute lost — €120.00 returned to the customer", like a refund: the balance opens again by that
  amount (for a live payment), **Refund…** can give only what is left, the people who set up payments
  are told, and Activity flags it for a look. The invoice's status changes only through the
  "refunded in full" value you mapped.

A dispute you settle by refunding the customer (in the PayPal dashboard, for example) is the same
money as the lost dispute that follows it: it is counted once, whichever Adminium hears of first.
If such a refund fails after the dispute was lost, the bank took that part too, and it gets a line of its
own, dated the day the bank decided.
If a dispute recorded as lost is later reported won, the line comes back off: the money is counted
as yours again and the balance follows.

These notices go out in test mode too, marked "Test", so you can see them while you set up.
