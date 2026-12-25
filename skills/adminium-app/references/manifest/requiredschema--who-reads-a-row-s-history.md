<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — Who reads a row's history; do not edit -->

# Manifest spec: requiredSchema — Who reads a row's history

### Who reads a row's history

Whoever reads a row may also ask what happened to it: when it was changed, how and by whom. On some
tables that is more than they should know. A colleague reads on the rota that somebody works on
Friday, and not that the shift was moved last night. `history: "named"` keeps it to the roles that
name it:

```json
{ "ref": "shifts", "columns": [ … ], "history": "named" }
```

```json
{ "key": "planner", "name": "Planner", "permissions": ["table:@shifts:read", "table:@shifts:history"] }
```

- **What it holds.** The row's own history (`GET …/{record}/history`), the
  [removed rows](https://docs.adminium.dev/reference/manifest/#removed-rows) of the table and theirs, its entries in the audit log, the name of
  who changed a field while somebody else was filling it in, and the row that set a rule off in the
  workflow logs. No export, report or assistant tool reads a row's history, so none tells it.
- **Who reads it.** A role with `table:@<ref>:history` beside its `read`, and the Super Admin. No
  wildcard gives it: an Admin who may do everything on every table reads the rows, not their
  history, until the role is given it under **People → Roles & permissions** ("See who changed a
  record, where a table keeps that back").
- **Whose rows.** The rows that very role reads. A role limited to some rows (`limits.<ref>.rows.read`)
  reads the history of those and no other, whatever a second role lets the person read: whoever
  leads one place and works at another reads both rotas, and the history of the first alone. The
  audit log cannot be cut to some rows, so it shows the table only to somebody whose `history`
  reaches all of it.
- **A rule** set off by a change of the table tells of that change to whoever its writer says: in a
  mail, a notice, a web request. So whoever saves such a rule, switches it on, copies it or tries it
  holds `history` on every row of the table (`403`, `reason: "history"`), and is asked again at each
  run: once they have lost it, the run is cancelled and says so, and somebody who holds it takes the
  rule over by saving it. A rule the app ships speaks for the app, until somebody changes it.
- **How it is refused.** `403`, in the same words for a row that was changed and one that never was.
- **An add-on's table** takes the word too. An app's role asks for it with
  `"actions": ["read", "history"]`, where the add-on's
  [`appGrants`](https://docs.adminium.dev/reference/manifest/#what-an-apps-role-may-hold-of-an-add-ons-table) lists `history`.

A right to a history everybody reads is refused at the check, and so is `history` without `read`.
A screen that is open hears that a row it shows has new values, as reading the row again would tell
it; never who wrote them. The word stays on a table that outlives its app. To keep only a column's
earlier values out of the history, and not that something was changed, use the column's
[`history: "audit"`](https://docs.adminium.dev/reference/manifest/#columns). Needs Adminium 0.4.17.
