<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Books; do not edit -->

# Manifest spec: Books

`books` says which rows of an app are sales and which are money, for a business that keeps its books in another
service. Adminium reads the columns the app names, adds up each day and sends the day there as **one entry**. The app
names columns and nothing else: which account and which tax code a line goes to is matched by the business, and nothing
is sent before the owner switches it on. In an app folder it is its own part, `books.json`. Needs Adminium 0.4.22 (the
word `books`).

An app whose invoices are built on an add-on's shape says nothing for them: [the shape does](https://docs.adminium.dev/reference/manifest/#books-in-a-shape).

```json
"books": {
  "takings": [
    { "id": "orders", "table": "orders", "number": "number",
      "sold": { "when": { "column": "status", "in": ["shipped"] }, "at": "shipped_at" },
      "kept": ["no_show"],
      "none": ["paying", "cancelled"],
      "total": "total",
      "parts": [
        { "as": "sales", "net": "goods_net", "tax": "goods_tax", "rate": "tax_rate" },
        { "as": "delivery", "amount": "shipping", "tax": "none" },
        { "as": "cards", "amount": "gift_cards" }
      ],
      "paid": { "column": "paid", "refunds": "taken-off" },
      "refunds": { "at": "made_at", "way": "method" } }
  ],
  "drawers": [ { "table": "shifts", "amount": "cash_over", "at": "closed_at" } ]
}
```

| Field | Rule |
|---|---|
| `takings` | 1 to 8 entries, one for each table of orders, tickets or purchases. The table is one of the app's payables, and its payments are rows (`payments.payables`): a day is proved by them. |
| `id`, `number` | A kebab-case id, and the column with the number people call the order by. |
| `sold` | `when`: the states in which it is sold. `at`: the moment that dates the sale, or `"paid"` for the payment that filled it. |
| `kept` | States without a sale in which money not given back stays with the business, such as a deposit after a no-show. |
| `none` | States in which nothing is booked. **Every state stands in one of the three lists, and in one only.** |
| `total` | What the order costs. Its parts add up to it. |
| `parts` | 1 to 6 parts: `sales`, `delivery`, `packs`, `memberships` or `cards` (gift cards sold). Each once, or once for each tax rate, see below (needs 0.4.25). |
| `ownRate` | `true`, where each order says its own tax rate in the `rate` beside its `net` and `tax`, see below (needs 0.4.33). |
| `money` | Only where the payable does not say enough: `amount`, `tips` and `less` (money given back that a payment keeps as a figure) of the payment, `tipNow` of the order, `minus` for payment rows that are money given back, and `undone` for payments that went back by themselves. |
| `paid` | The order's own sum of its payments, and whether money given back is still in it (`left-in`) or not (`taken-off`). It is checked against the payment rows. |
| `rest` | Money taken with no payment row: its `amount`, the `way` it was paid, and `at`. |
| `refunds` | Needed where the payable's refunds are rows. `at` is when one was made; `way` how it was given back. `done` (needs 0.4.23) is when the money of one that was only asked for went: it is booked on that day, and on `at` where `done` is empty. `beforeSale` says what one made before `sold.at` is, see below (needs 0.4.24). |
| `unentered` | `"ask"`, where a business may not enter every payment here (needs 0.4.23; not with `sold.at` as `"paid"`). The owner is asked before the first day goes. On a no, a sale is booked only as far as its money was entered, on the day it was, and the rest is named beside the month. |
| `drawers` | Cash counted less cash expected, of a drawer or shift that is closed. |

**A part says its tax in one of three ways.** `net` with its own `tax` and `rate` columns: the rate is read, never worked
out from the sums. `amount` with `"tax": "inside"`: the business says the rate when it matches the line. `amount` with
`"tax": "none"`. A part of gift cards has only an `amount`: whoever keeps the books says when its tax is due. `place`
beside `rate` names a state or a region, for a tax that comes on top of the price.

**A refund is split like its order**, unless it says more: its own `tax`, the parts it can ever give back (`only`), or a
link to the row that says what came back (`via`) with a sum for each part (`parts`).

**More than one tax rate on an order** (needs 0.4.25). Say the same part once for each rate, each with its own `net`, `tax`
and `rate`. Each rate is a line of its own in the books, one with no sales on the order is left out, and `total` is checked
against all of them. `back` beside a part names what a refund gave back of it: `net` and `tax`, or one `amount` with the
tax in it. They are columns of the refund's own row, or, with `refunds.via`, of the row it links to. Say it at each part of
the kind or at none; without it a refund is shared over the rates as the order has them. `refunds.tax` and `refunds.parts`
know one sum for a kind and not one for each rate, so they are refused there. The owner of such an app is not asked whether
each order has one rate.

```json
"parts": [
  { "as": "sales", "net": "food_net", "tax": "food_tax", "rate": "food_rate", "back": { "net": "food_net", "tax": "food_tax" } },
  { "as": "sales", "net": "drink_net", "tax": "drink_tax", "rate": "drink_rate", "back": { "net": "drink_net", "tax": "drink_tax" } }
],
"refunds": { "at": "made_at", "way": "method", "only": ["sales"] }
```

**Each order at its own rate** (needs 0.4.33). An app names the shop's one rate in `rate`, or the rate of the very order,
and only the app knows which. With `"ownRate": true` it is the order's own: the owner is not asked whether all orders have
one rate, and each rate in use is a line of its own. Where `rate` is empty and there is no tax beside it, the sum in `net`
has its tax inside, at the rate the owner matches the part's line with (older orders, say). An empty rate beside a tax stops
the day, with the order named.

**Money given back before the sale.** An order is paid in part, some of it goes back, and only then it is picked up. Does
the customer owe that money again? Then say `"beforeSale": "money"` in `refunds`: the order's `total` stands, and a refund
made (`at`) before the moment in `sold.at` is only money, whenever that money went. So 10.00 paid, 4.00 given back and
23.00 paid at pickup are a sale of 29.00. One made at the moment of the sale or after it takes its part of the sale with
it. Money given back that is only a figure on a payment (`money.less`) has no day: it takes nothing of the sale as far as
more was paid since than the `total`. Without the word every refund takes its part of the sale, which is right where the
order is settled as it stands: 30.00 paid, 5.00 given back and nothing owed is a sale of 25.00. A cancelled order that
keeps money (`kept`) is the same with the word and without.

**What stops a day.** An order that does not add up to its `total`, or whose payments are not what `paid` says, stops the
day it is in, with the order named. It is never corrected by a guess. Name no column with personal data: the check refuses it.

**A test payment is never booked,** and takes no real order with it: an order with real money in it, or money taken at the
door, is a sale. An order whose only money is a test payment is none, whatever state it is moved to. It stands among what
was left out, as `test-payment`, with its sum. Real money makes it a sale by itself; else the owner can say that it was a
real sale, and the books keep who said so and when. That can be taken back.
