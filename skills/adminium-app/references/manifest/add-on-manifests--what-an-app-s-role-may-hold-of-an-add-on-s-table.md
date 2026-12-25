<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Add-on manifests — What an app's role may hold of an add-on's table; do not edit -->

# Manifest spec: Add-on manifests — What an app's role may hold of an add-on's table

### What an app's role may hold of an add-on's table

An app gives its roles a hold on an add-on's tables with [`roles[].tables`](https://docs.adminium.dev/reference/manifest/#a-role-on-an-add-ons-tables).
The table is the add-on's, so the add-on says how far that may go, on the table itself:

```json
{ "ref": "suppliers", "columns": [ … ],
  "appGrants": { "actions": ["read"], "readable": ["id", "name", "lead_days", "active"] } }
```

| Field | Rule |
|---|---|
| `actions` | The most an app's role is given here: `read`, `read_pii` (personal columns in clear, with `read`), `create`, `update`, `delete`, `history` (what happened to a row, with `read`, on a table whose [history is named](https://docs.adminium.dev/reference/manifest/#who-reads-a-rows-history)). `read_pii` and `delete` need `minAdminiumVersion` `0.3.47`, `history` `0.4.17`. |
| `readable` | The only columns an app's read shows. Absent: every column but those in `never`, and never a secret. |
| `writable` | The only columns an app's update may change. Required when `actions` has `update`. |
| `creatable` | The only columns a new row an app's role adds may be given. Required when `actions` has `create`. |
| `never` | Columns no app's grant reaches, whatever else is listed. Not the key: every read shows it. |

Once an add-on sets `appGrants` on one table, a table without it is given to no app's role. An
add-on that sets it on none is held only by its own shape: no hold on a ledger's receipt table,
read only on a table a ledger's code writes. A ledger's receipt table takes no `appGrants`. On a
table a ledger's code writes (a design's versions, which an order line's posting makes), `appGrants`
may allow `create` and `update` (needs `minAdminiumVersion` `0.3.47`): an app's role then adds rows
with the `creatable` columns, and changes only `writable` columns the ledger's code does not write:
what a posting copied stays as it was copied. `writable` may not name a column the ledger writes
(nor `receipt_id`, the link Adminium fills to the receipt of a posting's row), and `delete` is never
allowed there. A row an app's role adds is its own, not the ledger's record: `creatable` may name
the columns a posting fills on the rows the ledger adds (a proof version's `design_id` and
`values`), but never a column the ledger's code sets on rows it changes (`update.set`, a design's
`state`) nor `receipt_id`, which would let the role skip the posting (from 0.3.47; a grant an earlier
release wrote is cut to it when the add-on is next installed or updated). Without `appGrants` such a table stays read only for apps'
roles. Each column named must be one of the table's.

An app's entry is cut to it when it is written, and again whenever the add-on is installed,
updated, connected or switched back on. Whatever is cut is named: in the install check, and in the
reply as `narrowed` with `skipped: "ceiling"`, or `skipped: "not-offered"` for a table given to no
app. `skipped: "no-people"` is an entry held to the person's own rows of a table that does not say whose
its rows are. A grant on such a table always carries its column lists. The key is read with any read; a
link to another row only when `readable` lists it, as with every read limit.

**A release that widens `appGrants` asks first.** When an add-on's new version would let an app's
role hold more of its tables than the running version did (an action, a column, every column
where before it was some, or more rows, said as `(rows)`), the update's check lists each such grant (`roleTables`: the app, the
role, the table and what is new), and the update is refused with 422 `ROLE_TABLES_WIDER` until it
is sent with `"roleTables": true`. Both doors take it: `POST /add-ons/{key}/update` and the old
`POST /add-ons/{key}/upgrade`. An app's install or update that brings such a release along asks the
same, with the same `"roleTables": true`, for its own roles and for those of every other app the
add-on is connected to. A release that gives no role more is not asked about; one that narrows is
applied at once.

A manifest that uses `appGrants` sets `compatibility.minAdminiumVersion` to `0.3.28` or later.
