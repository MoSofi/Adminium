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

| Field | Rule |
|---|---|
| `payables` | Up to 16 payable tables, each once: `table`; `amount: { "column", "unit"? }` (`units` or `minor`); `currency` as `{ "column" }`, `{ "fixed": "EUR" }` or `{ "connection": true }`; `due: { "column" }`; `payments` as `{ "kind": "kept" }` (Adminium keeps them) or the table's own payments table, column by column (then `due` is required); and optionally `label`, `status: { "column", "paid", "refunded"?, "from"?, "refundedFrom"?, "set"? }`, `customerEmail`, `customerCountry` and up to 50 `pageFields`. Every column is one of that table's. `currency` may also be `{ "setting": { "table", "column" } }`, a text column of the app's one-row settings table. The payments table may leave out `date` when it names `paidAt` (the moment), and names `provider`, `approvalCode`, `last4` and `currency` columns, which Adminium fills on a payment taken online (a payment recorded by hand fills them as its person writes them: what is guarded is listed above). `status.from` lists the states a payment moves a row to `paid` from (`["paying"]`); a row in any other state keeps its state. `status.set` (Adminium 0.3.62 and later) names up to 4 more columns of the record, with fixed values, that a payment made on the pay page writes in the same write as its move to `paid` — a ticket order's `{ "paid_method": "online" }`; a payment recorded by hand, or taken on a card reader, writes none of them. Only plain columns of the payable's own table: never the state column, the amount, the balance, the currency, a money column, a key or a link. Also: `payableWhen` (1–8 conditions on the row, the `requires` grammar: outside them there is no link and no checkout), `returnTo` (a path on the app's customer side, no query and no fragment), `receipt` (`app` or `engine`: who mails the receipt, never both), `onlyOnline` (the pay page offers no way to pay by hand) and `instantOnly` (`true`, or `{ "where": [...] }`: only ways that settle at once). And `withdraw` (Adminium 0.4.4, the word `payments.withdraw`): a buyer withdraws from their own purchase online, `{ "table", "link", "within": { "days", "from" }, "refund", "kept"?, "noRight"?: { "column", "filled": true }, "state": { "column", "to" } }` — see [A buyer's withdrawal](https://docs.adminium.dev/reference/manifest/#a-buyers-withdrawal). An invoice built on the Invoices shape at version 2 or later is `{ "table", "shape": true }` with only `returnTo`, `receipt` and `onlyOnline`. |
| `payments.country`, `payments.fee` | Adminium 0.4.0-rc.17 and later (plan 92 LA16). Columns of the payments table Adminium fills on a payment taken online with what the payment service says: `country`, the two-letter country it knows the payer by (a card's issuing country, a PayPal account's), a third party's word on where the buyer is for EU VAT, never typed by the buyer; `fee`, what the service kept, in the amount's unit, written when it is in the payment's currency. Either may stay empty: a service that does not say. |
| `payments.events` | Adminium 0.4.0-rc.17 and later (plan 92 LA21). `{ "table", "payment", "ref", "kind", "amount", "at", "currency"?, "source"? }`: a table of the app's own where Adminium writes one row for each refund done (`refund`) or undone (`refund_undone`) and each dispute opened (`dispute_opened`), won (`dispute_won`) or lost (`dispute_lost`) on a payment taken online and recorded in the payments table. `payment` links to the payments table; `ref` is a unique text column (Adminium's key: each event is written once, however often a payment's record follows); `kind` holds the five kinds (an enum lists them all); `amount` is in the amount's unit; `at` is a `timestamptz`, when the money moved (a refund as the payment service dates it, else when its event was made, else when it succeeded; a dispute when it opened and when it closed); `source` says who sent a refund (`staff`, `member`, `app`, `auto`, `provider` for one made in the service's dashboard). A lost dispute's money is its own event, never a refund too. The rows are written as a payment's and told to the app's outbox, rules and postings as every write is, so an add-on's ledger posts dated lines from them. No public entry writes the table. A test payment writes none. |
| `ways` | Up to 32 ways to pay, each `{ "source", "method" }` once: `manual` or a payment service's key, and the way to pay, with `enabled`, a `label` per language, `rules` (`countries`, `currencies`, `min`, `max`) and `position`. |
| `payPage` | The pay page's plain settings: `shopName`, `shopCountry` (two letters) and `showLines`. Never a logo or a contact. |
