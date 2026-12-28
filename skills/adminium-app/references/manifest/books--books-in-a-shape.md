<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Books — Books in a shape; do not edit -->

# Manifest spec: Books — Books in a shape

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
