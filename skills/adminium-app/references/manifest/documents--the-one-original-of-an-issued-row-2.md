<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Documents — The one original of an issued row; do not edit -->

# Manifest spec: Documents — The one original of an issued row

A link that is kept without an address opens it as long as it has the code the row was issued with. An
  address typed in by the office on an account proves nothing, and an app whose customers sign in without
  a code or a link cannot prove one.
- Where the entry opens the kind [only in some states](https://docs.adminium.dev/reference/manifest/#a-document-only-in-some-states) of the row, both
  must hold: it was issued to them, and the row stands so or once did. An email carries it in any state.
- They keep it after a payment, after a change of the person's own details, and after an update of the app
  that changes the entry's filters, as long as the page shows them the row. **When the column was empty, or
  holds anything else by now, the original stays with the office**: asking answers `404` as for any document
  that is not theirs, no copy is drawn either, as one number would then name two people, an email that was
  to carry it fails and says why, and the owners get a notice. If the row went to somebody else, cancel the
  invoice and issue another. If it is the same person and only the address was corrected, open the original
  yourself, on the record in Adminium, and send that file to the customer.
  The owners get the same notice when somebody asks by the row's own link and that link goes to another
  address, or to none.
- A person's [data](https://docs.adminium.dev/guides/email/privacy/) holds the originals issued to them, whoever else is on the
  row and whoever it names by now.
- The cancellation names the person the invoice was issued to, whoever the row names by then, and is
  theirs; so does a copy the office draws. When the invoice itself was never made, because a detail was
  missing, the cancellation waits until the row is given back to them.
- Its number belongs to its row for good, also once the row was deleted: another row of the table that
  comes with the same number is refused with the words `DOCUMENT_NOT_DRAWN` carries. An add-on may say
  which number it prints (`number` in its answer); the document then has that one everywhere. Taking
  out the app's sample data frees the numbers of the sample's documents.
- `"copy": true` on the render call draws the row as it stands today beside the original, for the office
  and for the person the original belongs to. Without an original it changes nothing.
- An answer carries `original` (`{ "format", "profile", "madeAt" }`, or `null`) and `copy`.
- **The XML as a file** (needs 0.4.33). An add-on whose kind says `"data": ["xml"]` can hand over an e-invoice's
  XML beside the PDF of an original. It is kept with it, as long and as safely. An answer then says
  `"hasXml": true`, and `?format=xml` on the document's `content` address gives the file, always as a
  download: `/api/v1/documents/<id>/content?format=xml` for the office,
  `client.documents.contentUrl(id, 'xml')` on a customer's page. Adminium shows a button for it on the record. An
  email that carries the document carries the PDF and the XML, or the one of them the add-on chose for
  this customer. A copy has no XML, and neither has a document that is no original. An original made before
  Adminium 0.4.33 has none either, and gets none later: it stays the file that went out.
- A PDF or a page an add-on draws may have 25 MB, an XML 10 MB. A document has at most 5,000 lines, which
  come to a few megabytes as a PDF and to about six as an XML. For a larger file nothing is kept, and the
  document fails with `TOO_LARGE`.
- When the add-on holds it back (the customer has no address, say), nothing is handed out: the call
  answers `422` `DOCUMENT_NOT_DRAWN` in the caller's language with the `reasons`, the email that was to
  carry it fails with the same words, and the owners get a notice when nobody of the staff was asking.
  `POST /api/v1/apps/<key>/documents/check` with `{ "kind", "ref", "pk" }` asks for those `reasons`
  beforehand, also on a draft, and draws nothing. The row stays issued. Once the missing detail is filled
  in, the original is made within the hour, or as soon as somebody asks: only what was empty when the
  row was issued is taken from the records as they are then. What was filled stays as it was; if that
  was wrong, cancel the invoice and issue another. An add-on can say what belongs together (`together` in
  `originals()`: street, postcode and town): when the customer has moved since, the town of the new address
  is not added to the old street, and the invoice stays held back. An address that was only taken apart, from
  one field into street, postcode and town, is still the same one.
- There is one per row and number, whatever else of the row changes, its day too.
- When [an older backup of Adminium's own database was put back](https://docs.adminium.dev/self-hosting/archive/#invoices-sent-after-the-backup-was-made),
  a row issued since has no original any more. It is drawn as an ordinary document. The add-on is asked
  whether there should be one (`original.missing` on `check()`), with `notBefore`, the latest day before
  which the row was not issued: taken from a `created_at` column and from a `stamp` of `now` on the move
  to the sent state. If there should be, the document carries `originalMissing`, the add-on's words in
  every language, and the owners get a notice, at most one a day for each app. A table with neither
  column is asked nothing.
- It is kept until the end of the eighth year after the year it was made. Deleting the row, erasing the
  customer, uninstalling the app and `retention.documentsDays` leave it until then.

To cancel an issued invoice, move its row to the void state; declare the cancellation as an entry of its
own with a `where` on that state. The original of the invoice stays what it was.

**A credit note on a part of an invoice** (needs 0.4.33) is a row of its own, in the table built on the part the shape's
`books` names in `credits`. An add-on that makes originals of such rows says `{ "kind": "credit-note", "when": "credited" }`
in `originals()`. The row is issued as soon as it has its number:

- The original has the number of its own row. Two rows never share one: a credit note that says the number of a
  cancellation, or of another record's document, is held with that reason.
- Whom it names, and whom it belongs to, is whom **the invoice's original** was issued to, not whom the invoice's row
  names today. Its own mapping need not read them. Where the invoice has no original, only the mapping says whom the credit
  note is for: map the customer's details for it as well, by the same names as for the invoice.
- The invoice's original is made first. While that one is held, for an address that is missing for example, the credit
  note waits too, and says so.
- The add-on is told of the invoice's original in `original.others`, so the credit note can name its number.
- `of` (above) lists the invoice's lines, and the other credit notes on it.
- Map the customer's name on the credit note too. Where the invoice has no original and the credit note maps nobody,
  Adminium prints whom the invoice names now. A customer who asks for it is not given that: such a credit note is not drawn
  for them, and the refusal says which detail to map.

```json
{ "kind": "credit-note", "addOn": "invoices", "table": "credit_notes", "name": "Credit note",
  "mapping": {
    "clientName": { "via": "invoice_id", "column": "customer_name" },
    "lines": { "collection": { "table": "invoice_lines", "via": "invoice_id", "of": "invoice_id", "orderBy": "position",
                               "columns": { "description": "description", "amount": "net" } } }
  } }
```
