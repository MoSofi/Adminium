<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Documents; do not edit -->

# Manifest spec: Documents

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

Each source is `{ "table", "via", "date", "amount", "number"?, "where"?, "unless"? }`: a table whose
foreign key `via` points at the document's table, its date and amount columns, and optionally its
number. `where` is `{ "column", "in": [1–16 values] }`, only rows whose column holds one of them
(sent invoices, never drafts); a row whose `unless` column is set is left out (a voided payment).

The period is chosen when the statement is drawn, never as dates: `all` (the default), `year`
(from 1 January) or `12m` (the last twelve months). What came before the period is carried in as
the opening balance, and rows dated after today are left out. A statement is issued on the day it
is drawn, on the venue's clock: that fills its issue date (`issuedAt`) unless the profile maps a
column to it.

A profile is the app's. It is made with the real table names when the app is installed, changed in
place by an update so documents already issued keep pointing at it, and removed when the app is
uninstalled. A profile whose add-on is not installed is skipped, with a reason on the install
reply. An operator's own profile is never changed. A document of a kind the attached add-on does
not draw yet waits for the add-on's update; see [below](https://docs.adminium.dev/reference/manifest/#a-kind-the-add-on-does-not-draw-yet).

When a table is [built on an add-on's shape](https://docs.adminium.dev/reference/manifest/#tables-built-on-an-add-ons-shape), the shape's own
profiles are made for it at install. An app entry of the same kind on that table does not make a
second profile: its slots are added to the shape's mapping (the app's slot wins on the same name,
so an invoice can print the client's address from the app's own `clients` table), and its `name`
replaces the shape's.

The app's staff screens ask for a document by the app's own names:
`POST /api/v1/apps/<key>/documents/render` with `{ "kind", "ref", "pk", "period"?, "locale"?, "values"? }`,
where `ref` is the table's short ref and `pk` the row's key. `values` fills the slots the entry
lists in `requestValues`, by slot id, typed by the add-on's outline (`{ "count": 12 }`); a value for
any other slot, for one a value typed into the profile fills, or one its type cannot hold is `400`
`DOCUMENT_VALUE_REFUSED`, naming the slot, and nothing is drawn. A document drawn with values
lists the slots they filled under `requestValues` in its subject, is never emailed on its own
(`pending-review`, as a stranger's is), and a later draw of the same row takes nothing from it. The document is drawn now, or the one
already drawn is handed back while the row is unchanged, with `contentUrl` for its bytes and
`printUrl` for a copy to print. The caller must be signed in and able to read every table the
document reads, a statement's sources included. An app, kind, row or table they cannot reach is
the one `404`; an add-on that is detached, or a feature switched off, is `409` `FEATURE_OFF`; a
document that cannot be drawn (a required slot left empty) is `422` `DOCUMENT_NOT_DRAWN`.
