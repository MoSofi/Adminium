<!-- produced from apps/docs/src/content/docs/guides/take-payments.md § What the customer sees; do not edit -->

# Take payments: What the customer sees

The pay page shows the shop's name, logo and contact, the invoice or record number, the amount due
and the due date, and the lines when you switched them on. It never shows the customer's name,
address or email, or their past payments: links get forwarded. A partly paid record says only how
much is already paid.

The customer chooses a way to pay and goes to the Stripe or PayPal page. When they come back, the
page says whether the payment arrived. A payment the bank still has to confirm, such as a SEPA
Direct Debit, says so and asks them not to pay again.

The pay page speaks the customer's language: one of the languages your Adminium speaks, the eight it
ships and any you added, with the words you changed for it. The Stripe page does not offer Arabic.

### From an app's own screens

An app whose payables you switched on may show **Pay now** on its own customer screens (an order,
a quote, a booking). Its **Pay now** opens the same pay page, and the pay page's **Back to …**
returns the customer to the app's screen. There the app asks Adminium how the payment stands and
says it in its own words: still being checked, paid, the bank confirming it, didn't finish, or the
time to pay ran out. The app is told that one word and nothing else of the payment: no amount, no
service and no card. While the app is switched off in Payments, its screens read as they always
did.

Switching an app on or off changes more than its screens, when the app says so in its manifest
(Adminium 0.3.62 and later):

- **What a customer can make.** An app that asks for payment up front (a hotel set to "ask guests to
  pay now") takes a booking that waits for its payment while it can take payments online, and books
  as it always did while it cannot — whatever the customer's browser sends. Nobody gets the rooms
  unpaid by calling the app's public address directly.
- **Which emails go.** An app may send one email while it takes payments online ("Pay for your
  order") and another while it does not ("We'll send an invoice"), each with its own subject and
  preview line. A mail that only makes sense with payments on is not sent while they are off.
- **What waits for money on its way.** An order whose customer is paying is not moved to "pay when
  you pick up instead" while the bank is still confirming the payment; the customer is told to
  wait.

### Try an app as a customer

Before you go live, walk an app's own checkout yourself. In **Admin → Payments → Apps that can take
payments**, **Try {app} as a customer** switches rehearsal on for you and opens the app's customer
screens on this server's address. You need the right to set up payments. Rehearsal works whether
or not the app is switched on, and ends by itself after four hours, or when you click **Stop
rehearsing** on the TEST band.

While it is on, for you alone:

- The app shows **Pay now**, and its pay page takes test payments only. Once paid, it takes you back
  to the app on this server's address (Adminium 0.4.11).
- Every row you make on the app's customer screens is sample data, and **Remove sample data** takes
  it away. Only what an account that was there before wrote, and that is no part of what you tried
  out (a post, a message), is named and kept (Adminium 0.4.15). A test payment is written into the app's tables like a real one, but only on such a row;
  a test payment never reaches a real order.
- On the app's staff screens, an order, a booking or an invoice you add is sample data too, so you
  can pay for it with a test payment. Everything else you type is yours and stays: a location, a
  price, a customer, the app's settings. An order you typed and never paid for with a test payment
  may be a real one: **Remove sample data** names it and keeps it, unless you untick **Keep the ones
  I changed** (from 0.4.11).
- The app's emails about those rows come to you, marked `[TEST]` in the subject, never to the
  address on the order. They carry what a customer's would (Adminium 0.3.63): the order's own link,
  and a test pay link that opens for you on this server's address. The test link is the one your
  checkout already opened while it works, else a new one for an hour.
- What Adminium makes out of such a row is your rehearsal's too, days later as well (Adminium
  0.4.14): the fee for a booking cancelled late, a payment and its refund, a row one of your
  automations adds, a place offered from a waiting list, a test membership's next period. Its email
  comes to you, marked `[TEST]`. **Remove sample data** takes it, or keeps it beside an order you
  typed that it keeps.
- An automation's own **Send email** step to the address on such a row is skipped, and its log says so.
- An email about a real row stays an ordinary email while you rehearse (Adminium 0.3.63). A note
  you add to a real order, or a message you queue about one, goes to the real customer as it always
  would, unmarked, with payments as they really are. Only a row you made in your rehearsal, and
  still sample data, sends its email to you.
- An email to you never carries the link of a row you did not make in your rehearsal, and a real
  customer's email never carries a test link.
