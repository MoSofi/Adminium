<!-- produced from apps/docs/src/content/docs/reference/manifest.md § A row issued when another moves; do not edit -->

# Manifest spec: A row issued when another moves

`issues` makes one row of a table for each row of another that moves into some values: a
certificate when an enrolment completes. Adminium makes it, after the save, once per watched row
and never again, whoever made the first; never a person, and never a rule the owner could switch
off or delete.

```json
"issues": [
  { "key": "certificate",
    "when": { "table": "enrolments", "column": "certificate_due", "to": [1] },
    "where": [{ "column": "course_id.certificate_on", "in": [true] }],
    "make": "certificates",
    "link": "enrolment_id",
    "values": {
      "person_id": { "from": "person_id" },
      "course_id": { "from": "course_id" },
      "title": { "from": "course_id.title" },
      "issued_on": { "today": true },
      "expires_on": { "today": true, "months": "course_id.certificate_months" } } }
]
```

| Field | Required | Rule |
|---|---|---|
| `key` | yes | kebab-case, once per app. |
| `when` | yes | `{ "table", "column", "to" }`: the watched table, its column, and 1–8 values. Heard from every door that saves, a [total worked out after the save](https://docs.adminium.dev/reference/manifest/#formulas) (`announce`) included, and a row made already holding one. A column a total moves (a rollup, its balance, or a formula over one) is heard only as a formula over the total marked `"announce": true`: any other is refused, since nothing would ever be told of its move. An undo and a person's forgetting are never heard. |
| `where` | no | 1–4 `{ "column", "in" }`: more that must hold, a column of the watched row or `<link column>.<column>` of the row a link names, each a value among 1–8. Judged again when the row is made. |
| `make` | yes | The table a row is made in, another than the watched one. |
| `link` | yes, but with `per` | The made table's link (`fk`) to the watched table: it names the row each one is issued for. A watched row that one already names makes none. Adminium writes it. With `per`, it names the watched row that made the row first. |
| `per` | no | 1–4 columns of the made row, each given by `values`: one row per distinct value of them, in place of one per watched row. A member's course in a month (`["person_id", "course_id", "month"]`) is made by the first lesson completed and found again by the next. The made table keeps exactly these columns unique (a `unique` set), so two first rows at once make one. A key with an empty part makes none. Needs Adminium 0.4.1 (the word `issues.per`). |
| `values` | yes | Up to 16 columns of the made row: `{ "from": "<column>" }` or `{ "from": "<link column>.<column>" }`; `{ "today": true }`, the day on the business's calendar, in a date column; with `"months"`, so many whole months on (31 January and a month is 28 February), read from a whole-number column, and empty when that is empty (the column must allow no value); `{ "monthOf": "<column>" }`, the first day of the month a date or moment of the watched row falls in on the business's calendar, in a date column (Adminium 0.4.1, the word `issues.monthOf`). |

The made table's own rules do the rest, as on any save: its [code](https://docs.adminium.dev/reference/manifest/#column-rules) (`rules.code`), its
[stamps](https://docs.adminium.dev/reference/manifest/#stamps). The new row is announced as any is: the audit row, the app's emails on it (an
outbox producer `onCreate` of the made table), live screens and rules. A row its own table refuses
(a required column the values left empty) is logged and not tried again. A condition that needs
an OR (a course that needs a passed check, or none) is the app's own formula on the watched row,
which `when` then watches. Needs Adminium 0.4.0-rc.17 (the word `issues`).
