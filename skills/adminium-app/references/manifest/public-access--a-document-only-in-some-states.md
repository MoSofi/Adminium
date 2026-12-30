<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Public access — A document only in some states; do not edit -->

# Manifest spec: Public access — A document only in some states

### A document only in some states

A row a person sees may have a document that is not theirs yet: an invoice before the order is
paid, a contract before it is accepted. A page that hides the button does not keep it from them,
since anyone can send the request by hand. `when` does:

```json
{ "table": "orders", "methods": ["GET"], "claimedBy": { "table": "customers", "column": "customer_id" },
  "select": ["number", "status", "total"],
  "documents": ["order-confirmation", { "kind": "invoice", "when": { "status": ["paid", "shipped"] } }] }
```

`when` names one to four columns of the entry's table, each with the values it may hold (`null` for
empty); the row must meet all of them. A column with a secret, a code or personal data cannot be
named. A kind is listed once.

- Asked for in another state, the document is not there (`404`): nothing is drawn, and no number is
  taken.
- One the office drew in another state stays the office's, also when the row stands right later. The
  person's is then drawn when they ask for it, under the same number.
- One drawn while the row stood right stays theirs, whatever becomes of the row: an order refunded or
  cancelled since keeps its invoice open.
- [The original of an issued row](https://docs.adminium.dev/reference/manifest/#the-one-original-of-an-issued-row) is made once, so none is drawn
  anew. The person it was issued to opens it once the row has stood right (when it was issued, or
  later), and it stays theirs from then on.
- An email the app or the office sends carries the document itself, not a link to it, also in a state
  `when` does not name.

When a new version of an app starts to use `when`, a document a customer could open before may close
to them, and the check before the update names it. Of documents drawn before, only those open whose
state the log of changes still tells. Needs Adminium 0.4.29.
