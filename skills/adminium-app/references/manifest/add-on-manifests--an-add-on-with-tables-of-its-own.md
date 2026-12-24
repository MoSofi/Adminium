<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Add-on manifests — An add-on with tables of its own; do not edit -->

# Manifest spec: Add-on manifests — An add-on with tables of its own

### An add-on with tables of its own

| Field | Rule |
|---|---|
| `requiredSchema.prefixed` | `true`. Every table is created as `<key with _ for ->_<ref>`: `stock-kit` and `items` make `stock_kit_items`. A name that is taken is a problem on the check, never a rename. |
| `requiredSchema.tables[].indexes` | Up to six sets of one to five columns, each made as an index. A set equal to a unique set is refused. |
| `seeds` | `[{ "table", "rows" }]` or `[{ "table", "file" }]`: rows written once, at install, into a table that is empty. A value is a plain value, `{ "@t": { "en-US": "…", "de-DE": "…" } }` (written in the installing person's language) or `{ "@ref": "<label>" }` (the key of an earlier row that carries `"@label"`). Never for a ledger or a receipt table. The add-on's sample data may point at a labelled row written in `rows` (not one in a `file`) with the same `{ "@ref" }`: the row is found again by its one-of-a-kind column (`"unique": true`), else by its table's `keyField`. If the owner deleted it, the sample row that names it is left out. |
| `requiredSchema.tables[].appGrants` | The most an app's role may hold of the table. See [What an app's role may hold of an add-on's table](https://docs.adminium.dev/reference/manifest/#what-an-apps-role-may-hold-of-an-add-ons-table). |
| `requiredSchema.tables[].publicRead` | `{ "via", "columns" }`: an app's people may read the rows their own app row links, by `via` alone (the table's foreign key to another of the add-on's tables: a line's payee), and at most `columns` (1–32, never a secret). See [An add-on's rows, read through a person's own row](https://docs.adminium.dev/reference/manifest/#an-add-ons-rows-read-through-a-persons-own-row). Needs Adminium 0.4.1. |
| `addOn.settingsTable` | A table that holds exactly one row. It is made at install from the columns' defaults, so every required column has one. |
| `roles` | As an app's. A role grants the add-on's own tables (`table:@items:read`), its own pages (`page:@stock-kit-items:view`) and its settings (`addOn:<key>:settings`). Never `screensOnly`. |
| `sampleData` | As an app's, for its own tables. |
| `publicAccess` | Entries as an app's. One with no `key` is served through the `customer` key of an app that names the add-on, once that is allowed. One with `key` set to the add-on's link key is served through that key. |
| `publicKeys` | At most one key, under a name that is not `customer`, with no `requiresStaff`, `enabledBy` or `peak`. It opens one row by its link and only reads: every entry on it has `"methods": ["GET"]` and either claims by token (`"claim": { "by": "token", "column": "…" }`, on a column with `rules.code { "length": 16, "hiddenFromStaff": true }`) or is read with the row a link opened (`visibleWith`, `claimedBy`). A link that is the row's own (`"own": true`) may also change and remove its row; see [A shopper's own link](https://docs.adminium.dev/reference/manifest/#a-shoppers-own-link). |

A column may keep the name of a table (`"rules": { "tableRef": true }`): Adminium stores it so
that renaming the table it names keeps the rows pointing at it. Which row of that table is meant
stands in the column beside it, found by its name: `source_table` with `source_row`, `source_key` or
`source_record`, and `table_ref` with `row_key`. Mark such a column: from
Adminium 0.4.15, a row of the add-on that names a row which is surely gone is **set aside**. It is
never deleted; the table's name in it gets `~` and the add-on row's own key behind it
(`shop:orders~812`), and a text of that row that must be unique and begins with the table's name gets
the same ending. That happens when an app's tables are dropped, and when the database gives a new
row the number of a deleted one. When in doubt a row stays: one whose record brings its own key (in a
file, or typed), or came back by an undo or with a copy of the database, still names it. An add-on
shows a row set aside as one of a removed record.

From Adminium 0.3.43, an add-on whose `compatibility.minAdminiumVersion` is 0.3.43 or later names
only its own tables in a foreign key's `references`; an app binds it from the app's side (see
[Binding an add-on to the app's rows](https://docs.adminium.dev/reference/manifest/#binding-an-add-on-to-the-apps-rows)). An add-on with an
older floor keeps pointing at a table of the database it is put on, as it always did.

An add-on installed with plain table names before Adminium recorded its tables, then updated to a
version under its own prefix, would leave its rows behind in the plain tables: that update is
refused `409` `ADD_ON_BARE_TABLES`, naming the tables. Adminium never renames an add-on's tables
or moves its rows. An add-on whose tables were recorded keeps their names across such an update.

#### An add-on's entry on each app's key

An add-on's entry with no `key` rides the `customer` key of every app it is attached to. On a table
that keeps the rows of several apps, `appColumn` names the `text` column holding the key of the
app a row is for:

```json
"publicAccess": [
  { "table": "bases", "methods": ["GET"], "select": ["id", "name"], "appColumn": "app" },
  { "table": "designs", "methods": ["POST"], "writable": ["base_id", "name_text"],
    "select": ["id", "code"], "humanCheck": true, "appColumn": "app" }
]
```

Through an app's key the entry reads only the rows whose column holds that app's key, a create
writes that key there whatever the browser sends, and a change never moves it. The column is never
`writable` and never a `default`, and the entry names no `key` and signs nobody in: a key no app
made (the owner's own, the add-on's link key) serves nothing of it. Only an add-on says it. Needs
Adminium 0.3.43.

A table anyone may add to through an entry is never one anyone may read through another on the
same key: ready-made designs a shop offers live in a table of their own, apart from the designs
shoppers save.


#### The rows a signed-in customer holds (`heldBy`)

An add-on keeps some rows for a person by their address, never by a key of the app's table: a pack,
a gift card. `claimedBy` cannot reach those. `heldBy` is a read of exactly the rows held in the
address the session **proved by reading mail**:

```json
{ "table": "vouchers", "methods": ["GET"], "level": "verified",
  "heldBy": { "address": "holder_email" },
  "select": ["id", "public_name", "uses_left", "expires_on", "code_last4"] }
```

The entry is an add-on's, on the app's `customer` key, `GET` alone, at level `verified`, with a
`select`. Its column keeps an address in one spelling (`normalize: "email"`). A session that only
found the person, a row's own link, and no session at all are answered as an unknown ref. The address
is what chooses the rows, compared byte for byte on every engine, and is not shown unless the entry
selects it. `from` names a date column: a row dated for a later day is not listed before that day.
Needs 0.3.71.

**A row added for that address.** From 0.4.17 on, `heldBy` also stands on a create, in an entry of its
own with `POST` alone. Adminium writes the address the session proved into the column of every row the
entry adds. A browser can neither send the address nor choose it, so what an add-on does with the row
is done for that person: somebody joins a points programme, or swaps points for a voucher.

```json
{ "table": "requests", "methods": ["POST"], "level": "verified",
  "heldBy": { "address": "email" },
  "writable": ["kind", "reward_id", "client_key"],
  "writableValues": { "kind": ["join", "swap", "leave"] },
  "select": ["id", "kind"], "appColumn": "app", "clientKey": "client_key" }
```
