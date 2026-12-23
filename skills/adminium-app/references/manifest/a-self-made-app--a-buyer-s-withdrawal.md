<!-- produced from apps/docs/src/content/docs/reference/manifest.md § A self-made app — A buyer's withdrawal; do not edit -->

# Manifest spec: A self-made app — A buyer's withdrawal

### A buyer's withdrawal

A payable's `withdraw` opens `POST /api/v1/public/records/<ref>/<id>/withdraw` (`payments.withdraw(ref, id, { legal })`
in the public client) on the buyer's own (claimed) read of the purchases, signed in. The body names nothing but the
legal declaration's words (`{ "legal": { "name"?, "email"?, "language"? } }`, else the buyer's own row's name and
address): one that names an amount, or anything else, is refused (`422`).

| Field | Rule |
|---|---|
| `table`, `link` | The app's withdrawal table and its link to the purchase. One withdrawal a purchase. |
| `within` | `{ "days", "from" }`: so many days (1–365) after the purchase's `from` moment or day. |
| `refund`, `kept` | Columns of the purchase with what is given back and what is kept, worked out by the app's own formulas (a digital course not started gives back in full; a service keeps the sessions had). Copied into the withdrawal row where it has columns of those names. |
| `noRight` | `{ "column", "filled": true }`: a purchase whose column is filled has no right to withdraw (the start-now box ticked). |
| `state` | `{ "column", "to" }`: the purchase's paid status column (`status.column`) and the state it moves to, so a gate that reads the purchase closes. |

Adminium writes the withdrawal row (a row the legal kit's `withdrawalsTable({ ref })` makes, with its declaration and
receipt, works the same), moves the purchase with who and when in the audit log, and starts a refund of `refund` on
its online payments, as a member's own withdrawal is (in the app's own refund rows where it keeps them). A purchase paid
by hand starts no refund: finance gives it as before. A withdrawal that staff entered, or have changed since, is
theirs to settle: the buyer is told `already`. A refusal is `409 PUBLIC_WITHDRAW_REFUSED` with `params.reason`
`window` (past the days), `no-right`, `not-paid` or `already`; somebody else's purchase is not there (`404`). Needs
Adminium 0.4.4.

Once the withdrawal row is there, the rest follows (Adminium 0.4.14). Is the server stopped or the write cut off
halfway, the buyer's next ask finishes it, or Adminium does by itself within a few minutes: the purchase moves, and the
refund is asked for once. A purchase paid in parts online is given back payment by payment. Where it cannot be finished
(the app's rules refuse the move, the purchase was moved elsewhere meanwhile, the refund is refused), the payment is
marked "Refund owed" in Payments › Activity for someone who may refund, the payment managers are told how much, and from
then on nothing is asked back by itself, also once the mark is gone. What staff gave back on the purchase since the
withdrawal counts towards it. A refund that the payment service took and that fails days later is marked the same way,
Adminium's own or one that staff made.

#### Paying from the app's own customer screens

A customer side asks the public API three things about payments, under the app's own key (the
public client's `payments`). Only the app's own payables are answered, never a table another app or
a person made payable:

| Call | What it answers |
|---|---|
| `GET /api/v1/public/payments/available` (`client.payments.available()`) | `{ "online" }`: true only while someone who manages payments has switched the app on, a payment service is live and customers can reach the pay address. Show **Pay now** only then; otherwise the screens read as they always did. `test: true` while someone who manages payments rehearses the checkout on this address (show the TEST band). |
| `POST /api/v1/public/payments/start` with `{ "ref", "id" }` (`client.payments.start(ref, id)`) | `{ "payUrl" }`: the pay link of a record the visitor can read through the entry `ref`. A proof is owed (`pay-start`; the client solves it). A record the visitor cannot read is `404 PUBLIC_REF_NOT_FOUND`, as for a read; one that cannot be paid now is `409 PUBLIC_PAY_REFUSED` with `params.reason` `off`, `not-payable`, `nothing-due` or `not-now`. The amount is always the record's own. |
| `GET /api/v1/public/payments/state?ref=…&id=…` (`client.payments.state(ref, id)`) | `{ "state", "test"? }`: how the record's newest online payment stands, for the customer who comes back from the pay page. Read through the entry `ref` as a start is, with the same `404`. `none` (no payment was started online), `open` (a checkout is open at the service, which has not said yet: show "Checking your payment…" and ask again), `confirming` (the bank is confirming it, which some ways take days for: say so, and not to pay again), `paid` (the money arrived; read the record again for what it now says), `failed` (it did not finish; nothing was taken) or `expired` (the time to pay on the service's page ran out; nothing was taken). `test: true` for a rehearsal's test payment. One word and nothing else: no amount, no service, no id, nothing of the customer. Never kept by a browser or a cache. Adminium 0.3.61 and later. |

All three are limited as every public call is (`429 PUBLIC_RATE_LIMITED`). A payable's `returnTo`
is where the pay page's **Back to …** sends the customer, whether the payment went through or not; it
carries no token, so the screen there finds the record by the customer's own session or claim, then
asks `state`. It is a path on the app's own customer address. A test payment goes back on the host
the signed-in person is on, so a rehearsal keeps going.
