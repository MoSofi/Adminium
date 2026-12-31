<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Documents — The one original of an issued row; do not edit -->

# Manifest spec: Documents — The one original of an issued row

### The one original of an issued row

A document is drawn from its row each time the row has changed. For an issued invoice an add-on can
say otherwise (the provider's `originals()`, `document-render@1`): when the row is issued, its document
is made once as **the original**, and that file is handed out from then on, also after a payment, a new
address or in another language.

- It says what the records said at that moment. Whichever way the row was issued (a screen, an app's own
  page, the data API, a rule, an import), Adminium keeps what the document is made of in the same save
  and makes it right after; no trigger is needed. A customer renamed a minute later keeps the old name
  on it.
- Whether a row has an original is decided then, once, by the add-on's settings as they stand at that
  moment. Switching originals on or off, or changing the day they start from, changes nothing for a row
  that was issued before: it opens and prints as it did, and never gets an original afterwards. That goes
  for rows issued before an update of Adminium or of the add-on, while the add-on was off, and for rows
  written by SQL of your own. For an invoice that needs one after all, cancel it and issue another.
- While it is being made, asking for it answers `409` `DOCUMENT_BEING_MADE`, and on the public door
  `PUBLIC_DOCUMENT_BEING_MADE`: ask again in a few seconds. An email about the row waits for it up to
  five minutes, then goes and says that the document will follow behind the link.

- Which rows: those of a table [built on a shape](https://docs.adminium.dev/reference/manifest/#tables-built-on-an-add-ons-shape) with `books`, or of a table
  the app itself says it of ([`books.invoices`](https://docs.adminium.dev/reference/manifest/#an-apps-own-invoices)), in the state that is called sent there (or void, for a cancellation) and with a number. A document that reads
  a table with a [`withhold`](https://docs.adminium.dev/reference/manifest/#withheld-columns) rule has no original, and neither has one drawn with `values`.
- It is drawn whole and in the language the app's outbox writes to the customer in. The office
  may open it as any document.
- On a customer's page, by a guest's link and in an app's email it is handed to nobody but the one the row
  was **issued to**, and your app says who that is: `issuedTo` on one of the table's documents names the
  column that holds the customer, or their address.

  ```json
  { "kind": "invoice", "issuedTo": { "column": "client_id" }, … }
  { "kind": "invoice", "issuedTo": { "via": "order_id", "column": "email" }, … }
  ```

  The column is a foreign key to one of your app's [`people`](https://docs.adminium.dev/reference/manifest/#people), or a text column with
  `"semantic": "email"`; with `via` it stands on the row a foreign key of the document's row points at.
  All documents of a table name the same one. Without `issuedTo` it is the `claimedBy` column of the
  public entries that hand out the table's documents, when each of them has the same one: an app whose
  customers sign in and see their own invoices needs nothing more. An app that names nobody, on a table
  whose rows are issued and have a document, is refused at its install and its update. One whose
  `minAdminiumVersion` is below 0.4.29 is not: it installs as before, and nobody but the office opens
  the originals of such a table.
- Nothing else on the row counts: not another address (a gift, a colleague), not a name, not who else is
  linked. What the column held when the row was issued is compared with what it holds when somebody asks:

  | `issuedTo` names | an account opens it | a link opens it | an email carries it |
  |---|---|---|---|
  | a person | that person's own | when it goes to that person's address | to that person, or to their address |
  | an address | when it has proved that address, by the emailed code or sign-in link | when it goes to that address | to that address |
