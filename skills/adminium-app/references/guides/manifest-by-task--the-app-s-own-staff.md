<!-- produced from apps/docs/src/content/docs/guides/apps/manifest-by-task.md § The app's own staff; do not edit -->

# A manifest, task by task: The app's own staff

An HR app keeps a row per person, and each person signs in with an account of their own.
`staff-accounts.json` names that table and its account column, so whoever holds the app's
`people:@:manage` grant can invite people and stop their access:

```json title="manifest/staff-accounts.json"
{ "table": "employees", "identity": "user_id", "address": "work_email",
  "start": { "table": "employment", "via": "employee_id", "column": "start_date" } }
```

- `user_id` is a staff column, unique and nullable, and the table's `belongs` marks it
  `"identity": true`.
- In `roles.json`, one role says `"invitedByApp": "from-start"` (the role a person holds once they
  have started), and another may say `"before-start"`. A role a person holds because a column names
  them (a manager) says `"followsFrom": { "table": "employees", "column": "manager_user_id" }`.
  These roles open screens only.
- `person-import.json` lets HR bring people in from a file, with their manager named by a key such
  as a staff number, never by a name.

Needs `0.3.80`. Reference: [Staff accounts](https://docs.adminium.dev/reference/manifest/#staff-accounts).
