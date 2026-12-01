<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — Retired columns; do not edit -->

# Manifest spec: requiredSchema — Retired columns

### Retired columns

An update never drops a column: one a new version leaves out stays in the table with what it
holds, and keeps requiring a value where it did, so every new row would be refused once the app
stops sending it. `retired`, on a table of an app, names such a column, and says what it becomes.
A closed list of values that grows into a table of its own (a shop's six crafts, now the shop's
own categories) is the usual case:

```json
{
  "ref": "products",
  "columns": [
    { "ref": "id", "type": "int", "role": "pk" },
    { "ref": "category_id", "type": "fk", "references": "categories", "nullable": true }
  ],
  "retired": [
    {
      "column": "category",
      "link": {
        "to": "category_id",
        "by": "slug",
        "rows": [
          { "slug": "coasters", "name": { "@t": { "en-US": "Coasters", "de-DE": "Untersetzer" } }, "position": 1 },
          { "slug": "signs", "name": { "@t": { "en-US": "Signs", "de-DE": "Schilder" } }, "position": 2 }
        ]
      }
    }
  ]
}
```

| Field | Required | Rule |
|---|---|---|
| `column` | yes | The column as the table keeps it. Not one of the table's `columns`, and retired once. |
| `link.to` | with `link` | A nullable link (`fk`) of this table: what the old value becomes. At most one retired column fills it. |
| `link.by` | with `link` | The column of the table `to` points at that an old value is compared with: its key, or a `unique` column. |
| `link.rows` | no | 1–200 rows written into that table while it is empty. A value is a plain value or `{ "@t": { "en-US": "…", … } }` (US English among the languages), as in [`seeds`](https://docs.adminium.dev/reference/manifest/#seeds-and-widgets); each row carries its `by` value as a plain text or number, no two the same. |

The update that first retires a column, and only that one (a later version that changes the entry does not run it again):

1. **Makes the column optional**, where it requires a value and has no default: Postgres drops NOT
   NULL, MySQL modifies the column with its own type, SQLite rebuilds the table. The values it
   holds stay as they were.
2. **Writes `link.rows`** into the linked table while that table is still empty, as seeds are
   written: checked as a new row with the table's own defaults and rules, each `@t` text in the
   language of the person who runs the update. A table that already holds a row is left as it
   is, and the app's own `seeds` for that table, written later in the same update, find it filled
   and are not written.
3. **Links each row** whose `to` is empty to the row whose `by` holds its old value (the same
   value, else the same once trimmed and in one case, where that finds one row). A row whose value
   names none is left unlinked, never refused; a link already set is never moved. The links are
   written straight into the table, not saved: no stamp moves, no rule is told. Copies,
   formulas and totals the same version adds that read through the link are worked out after.

It is a step of the update (`retired-columns`, after the tables and before the columns Adminium
works out), before the new version is recorded: a failure stops the update there, and updating
again finishes it. Run again, it writes and links nothing twice. A version that still declares the
entry does not run it again. A fresh install never runs it: what a new install starts with is the
app's [`seeds`](https://docs.adminium.dev/reference/manifest/#seeds-and-widgets). The person who runs the update is told in the server log
what was made optional, written, linked and left unlinked.

An add-on's table may not retire a column: an add-on's update does not run the step. A table
built on an add-on's shape, or a private table, takes no `link.rows`. Needs the Adminium release
that reads `retired`: an older one refuses the manifest as unknown.
