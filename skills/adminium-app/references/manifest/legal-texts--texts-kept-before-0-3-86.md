<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Legal texts — Texts kept before 0.3.86; do not edit -->

# Manifest spec: Legal texts — Texts kept before 0.3.86

### Texts kept before 0.3.86

An app that kept its legal texts itself names where in `import`, and the install or update that
brings it copies them into Adminium once. Two sources are read:

```json
"import": { "settings": { "table": "settings",
                          "columns": { "terms": "terms", "privacy": "privacy", "withdrawal_info": "withdrawal_info" } },
            "identity": { "table": "settings", "name": "shop_name", "email": "shop_email" } }
```

```json
"import": { "versions": { "table": "legal_versions", "number": "number", "publishedAt": "published_at",
                          "publishedBy": "published_by",
                          "columns": { "terms": "terms", "withdrawal_info": "withdrawal_info" } } }
```

| Field | Rule |
|---|---|
| `settings` | `{ "table", "columns" }`: columns of the settings row, by kind (`text` columns, each a kind of `kinds`). They become version 1. |
| `versions` | `{ "table", "number", "publishedAt", "publishedBy"?, "columns" }`: a table of numbered versions. `number` is an `int` or `bigint` column, `publishedAt` a `timestamptz` or `date` one, `publishedBy` a `text` or `enum` one. Each version is copied with its own number, date and publisher, so the record of what an old order was shown stays what it was. |
| `identity` | The same shape as `legal.identity`: the business named by columns the earlier version kept, copied into Admin while Admin names none. |

The copy runs once per install (Adminium remembers it), skips empty texts and can run again without
making anything twice. It never stops an install or an update: a failure is logged, shown in Admin
and tried again on the next update. If the owner already published texts in Admin, the earlier
texts become drafts instead, and only for kinds the owner has no draft of.

The copy runs after the update writes the starting rows (`seeds`) of the tables it brings, so a
table of versions that arrives with the same update is read with its rows. A copy that found
nothing (the table empty, the settings texts blank) runs again on the next update while the
install has no version in Adminium. From Adminium 0.3.87: before, the copy ran before the starting
rows and a copy that found nothing was never tried again.
