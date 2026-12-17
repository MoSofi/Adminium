<!-- produced from apps/docs/src/content/docs/reference/manifest.md § What an app keeps, and for how long; do not edit -->

# Manifest spec: What an app keeps, and for how long

`recordClasses` groups the app's tables into classes, each kept for one period and then dealt
with one way: a person's documents kept two years from the day they left, then deleted. The owner
may change a class's period on the install; how it ends stays the app's.

```json
"recordClasses": [
  { "key": "personnel-file",
    "label": { "en-US": "Personnel file" },
    "tables": ["employee_documents", "employee_notes"],
    "person": { "employee_documents": "employee_id", "employee_notes": "employee_id" },
    "keep": { "n": 2, "unit": "years", "from": ["employee_id", "left_on"] },
    "then": "delete" },
  { "key": "payroll",
    "label": { "en-US": "Payroll" },
    "tables": ["pay_lines"],
    "person": { "pay_lines": "employee_id" },
    "keep": { "n": 10, "unit": "years", "from": ["paid_on"] },
    "then": "empty", "empties": ["note"], "law": "tax" }
]
```

| Field | Required | Rule |
|---|---|---|
| `key` | yes | kebab-case, at most 60 characters, once per app. |
| `label` | yes | A keyed label: the class's name on the owner's screens. |
| `what` | no | A keyed label: what the class holds, in a sentence. |
| `tables` | yes | 1–24 of the app's tables. A table is in one class at most. |
| `person` | no | For each of `tables`, the column linking a row to its person, so a hold on somebody keeps their rows. Left out: the class's rows belong to no person (below). |
| `keep` | yes | `{ "n", "unit", "from" }`: `n` (1–1200) `days`, `months` or `years` from `from`, a path of 1–4 steps read from a row: links (`fk`), and last a `date` or `timestamptz` column. A row whose date is empty is never due. |
| `then` | yes | `delete` (the row goes), `empty` (the `empties` columns are blanked and the row stays) or `bundle` (the class is one unit, judged from its first table, such as a leave year and what was counted in it, and removed whole). |
| `empties` | for `empty` | 1–64 columns to blank, each allowing no value on every table of the class. Only with `"then": "empty"`. |
| `law` | no | `tax`, `health`, `contract` or `safety`: the law keeps these rows, so an erasure leaves them until the period ends. See [Kept by law](https://docs.adminium.dev/reference/manifest/#kept-by-law). |

A `delete` or `empty` class is swept table by table, so `from` must lead to a date from each of its
tables. Needs Adminium 0.3.80.

### Rows that belong to no person

A class without `person` keeps rows that are nobody's: a class's recordings, removed on their day.
They are swept as any class's, and no hold keeps them, since a hold is placed on a person. Such a
class neither bundles (`then: "bundle"` is a person's year) nor names a `law`.

```json
{ "key": "recordings",
  "label": { "en-US": "Recorded live classes" },
  "tables": ["recordings"],
  "keep": { "n": 1, "unit": "days", "from": ["remove_on"] },
  "then": "delete" }
```

Needs Adminium 0.4.0-rc.17 (the word `recordClasses.noPerson`); an earlier Adminium refuses a class
with no `person`.
