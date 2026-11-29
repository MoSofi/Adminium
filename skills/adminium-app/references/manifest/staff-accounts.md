<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Staff accounts; do not edit -->

# Manifest spec: Staff accounts

`staffAccounts` says the people an app keeps are its staff: one table holds a row per person, and
one of its columns is the account that person signs in with. With it, whoever holds the app's
`people:@:manage` grant (an HR role) can invite the app's ordinary staff and stop their access,
without being able to hand out any other role.

```json
"staffAccounts": {
  "table": "employees",
  "identity": "user_id",
  "address": "work_email",
  "start": { "table": "employment", "via": "employee_id", "column": "start_date" },
  "zone": { "via": "location_id", "table": "locations", "column": "time_zone" }
}
```

| Field | Required | Rule |
|---|---|---|
| `table` | yes | The table with one row per person. |
| `identity` | yes | A [staff column](https://docs.adminium.dev/reference/manifest/#whose-a-row-is) of `table` that is unique and nullable (a person has no account until they are invited), and that the table's `belongs` marks as who the row is about: `{ "column": "user_id", "identity": true }`. |
| `address` | no | A `text` column of `table`: the address an invitation is sent to. |
| `start` | no | `{ "table", "via", "column" }`: where the person's first day is kept. `column` is a `date` column of `table`, and `via` its link (`fk`) to the person's table. |
| `zone` | no | `{ "via", "table", "column" }`: where the person's time zone is kept. `via` is the person's link (`fk`) to `table`, and `column` a `text` column there holding a zone name (`Europe/Berlin`). Without it, or with an empty one, the company's zone is used. |

Two words on a [role](https://docs.adminium.dev/reference/manifest/#roles) go with it, and each needs the block:

- `"invitedByApp": "before-start"` or `"from-start"`: the role an invitation gives, before the
  person's first day (counted in their zone) or from it. One role must say `from-start`, and each
  value is on one role at most. The invitation takes no role from the person who sends it.
- `"followsFrom": { "table", "column", "while"? }`: the role is held by whoever a staff column of
  that table names, and by nobody else (a team's manager). `while` (`{ "column", "in" }` or
  `{ "column", "isNull" }`) counts only the rows where another column holds some values. A
  column that is a [copy](https://docs.adminium.dev/reference/manifest/#copies-that-follow) must say `"clearsWithLink": true`, so the role
  never goes on following somebody who left.

A role with either word is `screensOnly`, opens screens only (`table:@…`, `page:@…`,
`app:@:staff`) and never holds `people:@:manage`: a role somebody else hands out, or one that
follows the data, never carries more than that. Needs Adminium 0.3.80.

### personImport

`personImport` lets the app's HR bring in a file of people: one line per person, and the rows
that hang off them, written in one run. It needs `staffAccounts`.

```json
"personImport": {
  "root": "employees",
  "keys": ["staff_ref", "work_email"],
  "self": { "column": "manager_id", "header": "manager" },
  "parts": [
    { "table": "employment", "via": "employee_id" },
    { "table": "employment_terms", "via": "employee_id", "firstFrom": "valid_from" }
  ],
  "find": [{ "column": "location_id", "table": "locations", "by": "name" }],
  "findOrCreate": [
    { "column": "position_id", "table": "positions", "by": "name",
      "within": { "column": "department_id", "table": "departments", "by": "name" } }
  ]
}
```

| Field | Required | Rule |
|---|---|---|
| `root` | yes | The table `staffAccounts` names. A line of the file is one of its rows. |
| `keys` | yes | 1–4 unique `text` columns of `root` that tell people apart (a staff number, a work address). A line whose key is already there makes nobody twice. |
| `self` | yes | `{ "column", "header" }`: the root's nullable link to itself (a person's manager) and the header of the file's column that fills it. The cell holds one of the `keys`, never a name: two people can share a name. |
| `parts` | no | Up to 8 tables holding one row per person: `{ "table", "via", "firstFrom"? }`, where `via` links to `root`. Either `via` is unique, or the part is a dated series: `firstFrom` names its `date` column, unique together with `via`, and the import writes the person's first row, dated by the file or else by their first day (`staffAccounts.start`), never by the day of the import. |
| `find` | no | Up to 8 cells that name a row which must already be there: `{ "column", "table", "by", "in"? }`. `column` is a link to `table` on the root, or on the part `in` names; `by` is a unique `text` column of `table`. |
| `findOrCreate` | no | Up to 8 cells like `find` whose row is made when it is not there. `within` (a `find` of its own) names the row a new one hangs from (a position in its department). A table a new row is made in may have no column a name cannot fill. |

A file never names which account a row is (the `identity` column), and never writes the app's leave
tables: what a person has taken is not brought in from a file. A cell may not look a row
up in a table the import itself writes. Needs Adminium 0.3.80.
