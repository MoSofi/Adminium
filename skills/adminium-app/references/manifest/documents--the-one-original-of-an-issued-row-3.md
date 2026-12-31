<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Documents — The one original of an issued row; do not edit -->

# Manifest spec: Documents — The one original of an issued row

**A credit note on a part of an invoice** (needs 0.4.33) is a row of its own, in the table built on the part the shape's
`books` names in `credits`. An add-on that makes originals of such rows says `{ "kind": "credit-note", "when": "credited" }`
in `originals()`. The row is issued as soon as it has its number:

- The original has the number of its own row. Two rows never share one, not even when two servers make them at the same moment: a credit note that says the number of a
  cancellation, or of another record's document, is held with that reason.
- Whom it names, and whom it belongs to, is whom **the invoice's original** was issued to, not whom the invoice's row
  names today. Its own mapping need not read them; what it reads of the customer besides, and the invoice's original does
  not say, is left out. Where the invoice has no original, only the mapping says whom the credit
  note is for: map the customer's details for it as well, by the same names as for the invoice.
- The invoice's original is made first. While that one is held, for an address that is missing for example, the credit
  note waits too, and says so.
- The add-on is told of the invoice's original in `original.others`, so the credit note can name its number.
- `of` (above) lists the invoice's lines, and the other credit notes on it.
- Map the customer's name on the credit note too. Where the invoice has no original and the credit note maps nobody,
  Adminium prints whom the invoice names now. A customer who asks for it is not given that: such a credit note is not drawn
  for them, and the refusal says which detail to map. A copy of a credit note names whom its own original names.
  If the invoice's row went to somebody else before a held credit note could be made, it waits until the row is given back.

```json
{ "kind": "credit-note", "addOn": "invoices", "table": "credit_notes", "name": "Credit note",
  "mapping": {
    "clientName": { "via": "invoice_id", "column": "customer_name" },
    "lines": { "collection": { "table": "invoice_lines", "via": "invoice_id", "of": "invoice_id", "orderBy": "position",
                               "columns": { "description": "description", "amount": "net" } } }
  } }
```
