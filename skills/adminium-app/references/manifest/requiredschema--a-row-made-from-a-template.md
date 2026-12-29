<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — A row made from a template; do not edit -->

# Manifest spec: requiredSchema — A row made from a template

### A row made from a template

`fromTemplate` gives a new row the rows its template has, in the same save, whichever way the row is
made: by a person, by a rule, by an import or by the public API. A trip made from a plan gets the
plan's days, parts and rooms as its own:

```json
{
  "ref": "trips",
  "fromTemplate": [
    { "column": "plan_id", "tasks": "plan_days", "children": "trip_days", "copy": ["day", "title"] },
    { "column": "plan_id", "tasks": "plan_rooms", "children": "trip_rooms", "copy": ["kind", "price"] }
  ]
}
```

A row with one list gives that object alone, without the brackets. Two to four are a list.

| Field | Rule |
|---|---|
| `column` | This table's link to the template (an `fk`). A new row that leaves it empty gets nothing of that list. |
| `tasks` | The table of the template's rows. It has exactly one link to the template. |
| `children` | The table of the new row's rows. It has exactly one link to this table. With several lists, each fills a table of its own. |
| `copy` | 1–16 columns both tables have. No key and no link between the tables. With several lists, no column that holds a file: a file belongs to one row, so read the template's own through the link. |

- **All or nothing.** The rows are written with the new row in one save. If a list is refused, or one
  row of it, nothing is written, and the refusal names what was wrong.
- **As any row of their table.** Each copied row is judged as a person's own would be: its rules, its
  totals and its links. An empty value is copied as empty.
- **How many.** At most 100 rows a list, and 200 together. A longer template makes no row.
- **Only once.** A later change of the template changes no row made from it, and a change of the row's
  `column` copies nothing.
