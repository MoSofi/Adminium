<!-- produced from apps/docs/src/content/docs/guides/apps/quizzes.md § Who reaches a quiz: through the app's own rows; do not edit -->

# Quizzes, their goes and their grading: Who reaches a quiz: through the app's own rows

A forms add-on's rows are the whole install's. A quiz among them, and every answer to one, is reached
only through an app's rows that link to it, or by the Super Admin: the add-on's own reader and
manager roles, a plain grant on every table and an API key reach no quiz and no answer to one.

An app's role reaches them with a `host` reach on its grant of the add-on's tables
([`roles[].tables`](https://docs.adminium.dev/reference/manifest/#a-role-on-an-add-ons-tables)):

```json
"tables": [
  { "addOn": "forms", "table": "forms", "actions": ["read", "update"],
    "limit": { "rows": {
      "read":   { "reach": "own", "host": { "table": "assignments", "column": "form_id" } },
      "update": { "reach": "own", "host": { "table": "assignments", "column": "form_id" } } } } },
  { "addOn": "forms", "table": "answers", "actions": ["read"],
    "limit": { "rows": { "read": { "reach": "own", "host": { "table": "assignments", "column": "form_id", "via": "form_id" } } } } }
]
```

`host.table` is one of the app's tables, and `host.column` its link to the add-on's table, or (with
`via`) to the add-on table this one's `via` column links to. The reach is judged on the app's rows:
a teacher reaches the quizzes of the assignments of their own courses, and the answers to them.
Nothing else goes beside `host` in that reach.

A quiz just made is linked by no app row yet. Through the same `host` reach, a form that no row
of `host.table` links is reached by the person who made it (the column Forms stamps with its maker
on create): the teacher opens the quiz they made, writes its key and links it to their lesson. Give
the role `create` on the forms table for that. Nobody else reaches it that way, and the maker column
is the server's alone (a write's value is dropped, a file's line refused). Once a row links the
quiz, that row alone decides: linked to another teacher's course, it is that course's. Needs
Adminium 0.4.0-rc.18.
