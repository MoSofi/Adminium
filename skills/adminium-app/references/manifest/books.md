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
| `parts` | 1 to 6 parts, each once: `sales`, `delivery`, `packs`, `memberships` or `cards` (gift cards sold). |
| `money` | Only where the payable does not say enough: `amount`, `tips` and `less` (money given back that a payment keeps as a figure) of the payment, `tipNow` of the order, `minus` for payment rows that are money given back, and `undone` for payments that went back by themselves. |
| `paid` | The order's own sum of its payments, and whether money given back is still in it (`left-in`) or not (`taken-off`). It is checked against the payment rows. |
| `rest` | Money taken with no payment row: its `amount`, the `way` it was paid, and `at`. |
| `refunds` | Needed where the payable's refunds are rows. `at` is when one was made; `way` how it was given back. |
| `drawers` | Cash counted less cash expected, of a drawer or shift that is closed. |

**A part says its tax in one of three ways.** `net` with its own `tax` and `rate` columns: the rate is read, never worked
out from the sums. `amount` with `"tax": "inside"`: the business says the rate when it matches the line. `amount` with
`"tax": "none"`. A part of gift cards has only an `amount`: whoever keeps the books says when its tax is due. `place`
beside `rate` names a state or a region, for a tax that comes on top of the price.

**A refund is split like its order**, unless it says more: its own `tax`, the parts it can ever give back (`only`), or a
link to the row that says what came back (`via`) with a sum for each part (`parts`).

**What stops a day.** An order that does not add up to its `total`, or whose payments are not what `paid` says, stops the
day it is in, with the order named. It is never corrected by a guess. Name no column with personal data: the check refuses it.

**A test payment is never booked,** and takes no real order with it: an order with real money in it, or money taken at the
door, is a sale. An order whose only money is a test payment is none, whatever state it is moved to. It stands among what
was left out, as `test-payment`, with its sum. Real money makes it a sale by itself; else the owner can say that it was a
real sale, and the books keep who said so and when. That can be taken back.

**Write the day of everything.** An order, a payment, a refund or a drawer without its day belongs to no day of the books.
It is listed beside the months until its day is entered. So fill `sold.at`, a refund's `at` and a drawer's `at` in the same
save as the rest, and give older rows theirs in an update of the app.

**What a person sees to by hand** (a change while corrections are off, a deleted sale, a row too far back) is closed with
their name, the moment and a note. It counts as entered: it never goes by itself later, and only what changes after it does.

### Books in a shape

An add-on says it once for every app built on its shape, as `books` beside the shape's `parts`. Every column is one of a
part of the shape. Such an invoice goes to the books by itself, with its payments, its credit notes and whom it is for.
The customer comes from the `customerName`, `customerLines`, `customerEmail` and `customerTaxNumber` the app maps for its
invoice document.

```json
"books": {
  "document": {
    "number": "number", "day": "issued_on", "due": "due_on", "currency": "currency",
    "when": { "column": "status", "in": ["sent"] }, "void": { "column": "status", "in": ["void"] },
    "net": "net", "tax": "tax", "total": "total",
    "lines": { "part": "lines", "net": "net", "tax": "tax", "rate": "tax_rate" }
  },
  "payments": { "part": "payments", "day": "paid_on", "amount": "amount", "method": "method", "unless": "voided" },
  "credits": { "part": "credits", "number": "number", "day": "issued_on", "amount": "amount" }
}
```

`document` has one `rate`, or `lines` with a rate each. `note` and a line's `exempt` say why there is no tax. An add-on
that says `books` in a shape needs Adminium 0.4.22 too.
