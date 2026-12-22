<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Whose a row is — Special data; do not edit -->

# Manifest spec: Whose a row is — Special data

### Special data

**`special`**, on a table, is for what the law protects most: health, belief, a doctor's letter. Its rows
are opened one at a time through one logged door, and are in nothing that is made from rows. See
[Health questions and other special data](https://docs.adminium.dev/guides/apps/health-questions/). Needs Adminium 0.4.9.

```json
{ "ref": "health_consents",
  "special": { "subject": "person_id" },
  "belongs": [ ... ],
  "columns": [ ... ] }
```

| Field | Required | Rule |
|---|---|---|
| `subject` | yes | The column naming whose record a row is. The read log says it beside who opened the row. |
| `proof` | no | One file for one row of another table. See [below](https://docs.adminium.dev/reference/manifest/#a-proof-for-one-row). |

The mark brings the read log and named access with it, so a table carries neither beside it, nor
`private`. It is set and removed by an update of the app or the add-on alone.

A special table takes only `ref`, `label`, `labelPlural`, `columns`, `unique`, `indexes`, `module`,
`belongs`, `appGrants` and `special`, and its columns only the rules `addOnLink`, `personal`, `file` and
`staff`: nobody writes it by hand, so nothing is worked out in it. Every other word is refused on it, and
so is every other place in the manifest that names it: another table's link, copy, lookup, total, formula or
`belongs`, a page, a widget, a public entry, a rule, a document, a mail, a seed or a sample row.

- **`belongs`** names its people outright: a staff column, or a listing's staff column (`through` with
  `user`). Not `via`: whoever another table's row is given to later would read these rows too.
- **A role** may be given `read`, `read_pii` and `delete`, each only as its own rows:
  `"limits": { "health_consents": { "rows": { "read": { "reach": "own" } } } }`. The owner needs no role. A
  role an admin makes by hand with every row of the table reaches none. Read through a listing with `while`, the role may not itself
  set that column to a value that counts on a row that does not.
- **On an add-on's table**, `appGrants` gives an app's role `read` and no more; the role reaches the
  rows through the app's own (`host`), again as its own.

A list of a special table is asked for by its key and its `subject` alone, never by what a row says.

#### A proof for one row

```json
{ "ref": "proof_files",
  "special": {
    "subject": "person_id",
    "proof": {
      "file": "file", "for": "request_id", "person": ["payer_id", "person_id"],
      "open": { "column": "state", "in": ["open"] }, "from": "created_at", "days": 30 } },
  "columns": [
    { "ref": "id", "type": "id", "role": "pk" },
    { "ref": "request_id", "type": "fk", "references": "requests", "unique": true },
    { "ref": "person_id", "type": "fk", "references": "people" },
    { "ref": "file", "type": "text", "maxLength": 64, "nullable": true,
      "rules": { "file": { "accept": ["pdf", "jpeg", "png"], "maxBytes": 5242880,
        "upload": { "kinds": ["pdf", "jpg", "png"], "maxBytes": 5242880 } } } } ] }
```

| Field | Rule |
|---|---|
| `file` | The table's file column: one file, with an `upload` rule. |
| `for` | The table's link to the row the file is for. Unique: one file a row. |
| `person` | A column of that row naming who may give the file, or up to three: the first that is filled. Each links to the people who sign in, the same table as `subject`. |
| `open` | A choice column of that row, and the values while a file is taken and kept. Not every value of it. |
| `from`, `days` | A moment of that row, and for how many days from it (1–90) a file is taken. |

The person hands the file in through their own session (`client.proofs`). It is deleted, bytes first, the
moment the row holds another value or is gone.
