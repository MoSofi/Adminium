<!-- produced from apps/docs/src/content/docs/reference/manifest.md § A self-made app — `payments`; do not edit -->

# Manifest spec: A self-made app — `payments`

### `payments`

Which tables take payments, and how. Never a key, a bank account or a contact: those are the
owner's to give after the install.

Any app may carry `payables` (Adminium 0.3.60 and later). A catalog app's payables arrive switched
off: installing or updating it asks for no payments right, and someone who manages payments switches
the app on in Payments. Each is checked at install as the payments screen checks a mapping (money
columns, the currency's decimals, the way-to-pay values, a unique reference), on tables the app made
itself, never one shared with another app or made by hand; one that fails is not made. An update that
changes how an app's money lands switches it off again and tells the payment managers. Its payments
table's reference is a text column marked `unique`, and no public entry writes it or the columns a
payment fills (`provider`, `approvalCode`, `last4`). `ways` and `payPage` stay a self-made file's.

What Adminium guards in the payments table, whoever writes (staff, an API key, the app's own code):

- **A row taken online** (a payment service took it: Adminium's attempt for it was recorded into this
  row and names the service's charge) is the payment's whole: only the
  payment makes it and only a refund changes it. Nobody edits any of its columns — its amount, service,
  approval code, last four — nor voids or deletes it (`403 TABLE_FORBIDDEN`, `reason: online-payment`).
- **The reference**, **`refundedElsewhere`**, **`country`** and **`fee`** are filled by Adminium alone,
  on any row (`reason: payment-column`); so are a refund table's `providerRef` and `state` stamps.
- **A dated money events table** (`events`, below) is Adminium's whole: nobody else makes, changes or
  deletes a row of it.
- **A row recorded by hand** (no service took it, whatever its reference holds: none, the `hand_…` one
  Payments gives a hand payment, or a bank transfer's reference typed at the desk) stays its person's.
  From Adminium 0.4.2 a reference decides nothing: one that reads like an attempt's id makes no row
  online, and a row a service took stays online whatever its reference column says. A row recorded by
  hand is made, corrected and removed as before — its approval code and last four included, which a
  card paid on the counter's own terminal is written with. The same goes for `provider` and `paidAt`.
- **A refund given outside** (by bank or in cash) of a row recorded by hand is written down through
  Payments (`POST /api/v1/payments/record-refund`, a person with the right to refund payments), from
  Adminium 0.4.1: one dated `refund` event of the events table about that payment (`source: staff`,
  keyed `outside-refund:<payment>:<n>`), told to the app's outbox, rules and postings as an online
  refund's event is, and the row's `refunded` moves with it. Never more than is left of the payment,
  two at once included; a partial one is fine. A payment taken online is refunded through its
  service instead. Adminium moves no money: it records what the business did.
