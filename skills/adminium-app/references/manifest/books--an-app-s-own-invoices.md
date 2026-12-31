<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Books — An app's own invoices; do not edit -->

# Manifest spec: Books — An app's own invoices

### An app's own invoices

An app that cannot build its invoices on an add-on's shape names its own tables in `invoices` (needs 0.4.33, the word
`books.invoices`). Its rows are then issued as a shape's are: [one original each](https://docs.adminium.dev/reference/manifest/#the-one-original-of-an-issued-row),
refused while its document can't be made, credit notes with an original of their own.

```json
"books": {
  "invoices": {
    "table": "bills",
    "document": {
      "number": "number", "day": "issued_on", "due": "due_on", "currency": "currency",
      "when": { "column": "status", "in": ["sent"] }, "void": { "column": "status", "in": ["void"] },
      "net": "net", "tax": "tax", "total": "total",
      "lines": { "part": "bill_lines", "net": "net", "tax": "tax", "rate": "tax_rate" }
    },
    "credits": { "part": "bill_credits", "number": "number", "day": "issued_on", "amount": "amount" }
  }
}
```

- `document` and `credits` are the words of [a shape](https://docs.adminium.dev/reference/manifest/#books-in-a-shape), and each `part` is a table of the app: it has one
  link to `table`. There is no `payments`: `payments.payables` says which payment is of which invoice.
- Give `table` and the `part` of `credits` their [`states`](https://docs.adminium.dev/reference/manifest/#states): only then is the add-on asked before a row is
  issued. Without them an invoice or a credit note is issued all the same, and its original is held back until what is
  missing is there.
- None of the tables may be built on a shape: the shape says it already, and there is only one answer to what an invoice is.
- The app draws them with its own [`documents`](https://docs.adminium.dev/reference/manifest/#documents), and one of those on `table` says in `issuedTo` whom a row
  is for.
- An invoice that was sent before the app said so stays as it is: it has no original and gets none.
- The books do not read `invoices` yet: only `takings`, and invoices built on a shape, are sent to the business's books.
