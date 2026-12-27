<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Documents; do not edit -->

# Manifest spec: Documents

`documents` lists document profiles the app ships for its own tables: which columns make a printed
invoice, receipt or statement, drawn by an add-on that renders documents. Up to 16.

```json
"documents": [{
  "kind": "receipt", "addOn": "invoices", "table": "sales",
  "name": { "en-US": "Till receipt" },
  "mapping": {
    "number": { "column": "number" },
    "customerName": { "via": "customer_id", "column": "name" },
    "lines": { "collection": { "table": "sale_lines", "via": "sale_id", "orderBy": "position",
                               "columns": { "description": "name", "qty": "qty", "amount": "amount" } } }
  }
}]
```

| Field | Required | Rule |
|---|---|---|
| `kind` | yes | kebab-case: the kind of document (`invoice`, `receipt`, `statement`). One of each kind per table. |
| `addOn` | yes | The add-on that draws it. The app requires or suggests it. |
| `table` | yes | The app's table a document is drawn for, one per row. |
| `name` | yes | A plain string or a keyed [label](https://docs.adminium.dev/reference/manifest/#conventions). |
| `mapping` | yes | From each of the add-on's slots (letters, digits and `_`, starting with a letter) to where its value comes from. See below. |
| `statement` | no | Makes the document a statement. See below. |
| `feature` | no | One of the app's [`addOns.features`](https://docs.adminium.dev/reference/manifest/#add-ons). |
| `module` | no | The [part](https://docs.adminium.dev/reference/manifest/#parts) of the app the document belongs to: it is not drawn while that part is off. Needs Adminium 0.3.28. |
| `requestValues` | no | 1–8 slots the app's own screen may fill when it asks for the document (a label sheet's `count`). Each must be a slot the entry does not map; when the add-on is attached, its outline must have the slot, with no default, holding a number or a text. See below. |
| `where` | no | `{ "column", "in": [...] }`: only rows whose column holds one of 1–16 values have this document (a `receipt` for `payments.kind` `taken`, not for money given back). Asked for another row, the render answers `409` `DOCUMENT_NOT_FOR_ROW`; an email that would carry it goes without it. |
| `options` | no | How it is drawn: `{ "locale"?, "paper"?, "formats"?, "prefix"?, "literals"? }`: its language tag, paper size, `html` and/or `pdf`, what a document number starts with (`INV-`, up to 20 characters) and up to 32 fixed texts by slot. The operator's to change afterwards. Needs Adminium 0.3.49. |
| `trigger` | no | `{ "event", "when"? }`: drawn by itself on `record.created` or `record.updated`, and with `when: { "column", "value"? }` (updates only) when that column changes, or changes to that value. Needs Adminium 0.3.49. |
| `deliver` | no | `{ "store"?, "emailSlot"? }`: a drawn document is kept, and emailed to the address a slot holds. The slot arrives empty, for the owner to choose. Needs Adminium 0.3.49. |

The slots are the add-on's words (`number`, `issuedAt`, `items`): a shape's own profiles, in the
add-on's manifest, show the ones it draws. Each slot reads one of:

| Source | Reads |
|---|---|
| `{ "column", "form"? }` | A column of the row. |
| `{ "via", "column", "form"? }` | A column of the row a foreign key `via` of this table points at: the client's name on an invoice. |
| `{ "collection": { "table", "via", "orderBy"?, "columns", "where"?, "unless"? } }` | A list of child rows, whose foreign key `via` points at this table, in `orderBy` order. `columns` maps the add-on's names for a line's values to the child's columns. `where` (`{ "column", "in": [1–16 values] }`) keeps only the rows whose column holds one of the values; a row whose `unless` column is true or set is left out (a voided line). |
| `{ "collection": { "nightly", "columns" } }` | The nights a [price by the night](https://docs.adminium.dev/reference/manifest/#prices-by-the-night) of the row is made of, one line each, worked out when the document is drawn. `nightly` names the priced column; `columns` maps a line's values to a night's own `date`, `rate`, `base`, `qty` and `tags`, or to `<rate via>.<column>`, a column of the row the rate comes from (`room_type_id.name`). |
| `{ "collection": { "addOn", "table", "match": { "table", "row" }, "orderBy"?, "columns", "takenOff"?, "where"?, "unless"? } }` | Rows an add-on keeps for this row, found by the pair each stores: this table's stored name in `match.table` and the row's key in `match.row` (what Offers & gift cards applied to an order). `addOn` is one the manifest names; `table` and the columns are the add-on's own names. With the add-on away the list is empty. Rows of what an add-on took off an order print one row for each offer, code or voucher, its amounts added, named in the document's language. `takenOff` lists the line values printed as taken off: an amount kept as `4.85` reads `−4.85`, so a reduction can sit among charges. |
| `{ "collections": [1–6 sources] }` | One list from several sources, in order, each a table source, a nightly source or an add-on's rows as above: a folio's nights, then its extras, its charges, and what was taken off. |

A line's value in a table source may also be a list of names one level below the line, printed one
after another (a dish's options, "Farro · Grilled chicken · Avocado"):
`{ "list": { "table", "via", "column", "orderBy"? } }`, where `column` is a `text` or `enum` column
of the rows whose `via` points at the line. Such a list never names a secret, personal, code or
withheld column. `"form": "grouped"` prints a [code](https://docs.adminium.dev/reference/manifest/#column-rules) column in groups of four
(`K7QX-M2PD`), as a person reads it out; only on a code column.

Some slots have a **default** in the add-on's outline, which fills the slot when nothing else
does: when it is not mapped, and when the column it is mapped to is empty on this row (a draft
with no issue date yet).

| Default | Fills the slot with |
|---|---|
| `now` | The moment the document is made; a date slot takes that day on the venue's clock. A document drawn again (after an edit, in another language) is the same document and keeps the day it was first made. |
| `connection` | The document's currency: what the record is paid in, as its payable says; else the row's own `currency` column; else what a payment for it was made in; else the connection's. A receipt takes that of the record it is for. Where none is known, the slot stays empty, amounts are plain numbers with two decimals (the renderer is handed `''` as the currency; one that throws on it is asked once more with `USD`), and staff are told why beside the document. A slot that is `required` stops the document instead, with that reason. |
| `sequence` | The number the document prints. |
| `setting` | Nothing on the server: it is one of the add-on's own settings, which the add-on reads itself. A required slot with this default still needs a mapping. |

A required slot that nothing fills makes the document fail, naming the slot ("unmapped or empty").

A **statement** is drawn for one row (a client) over a period. It lists the documents and the
payments that point at that row, with a running balance, so it names two sources rather than one
list:

```json
"statement": {
  "documents": { "table": "invoices", "via": "client_id", "date": "issued_on", "amount": "total",
                 "number": "number", "where": { "column": "status", "in": ["sent", "void"] } },
  "payments":  { "table": "payments", "via": "client_id", "date": "paid_on", "amount": "amount",
                 "unless": "voided" }
}
```
