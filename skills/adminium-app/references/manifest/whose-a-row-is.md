<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Whose a row is; do not edit -->

# Manifest spec: Whose a row is

A role can be held to some rows of a table (see [Whose a row is](https://docs.adminium.dev/guides/apps/whose-a-row-is/)).
Five words say how. They need Adminium 0.3.28.

**A staff column** holds a staff member's id. It is a text column, and the only kind of column
a person is read from:

```json
{ "ref": "owner_id", "type": "text", "maxLength": 36, "nullable": true, "rules": { "staff": true } }
```

**`belongs`**, on a table, lists the ways a person belongs to one of its rows. Any one is enough:

```json
"belongs": [
  { "column": "owner_id", "set": "team" },
  { "through": { "table": "deal_members", "link": "deal_id", "user": "user_id" } },
  { "through": { "table": "covers", "link": "owner_id", "on": "owner_id", "user": "cover_id", "from": "starts_on", "to": "ends_on" } },
  { "through": { "table": "class_members", "link": "person_id", "via": "class_id", "while": { "column": "left_on", "isNull": true } } },
  { "via": "company_id" }
]
```

| Way | Fields |
|---|---|
| a column | `column`: a staff column of this table. `set` says whom a writer limited on the table may put there: `self` (the default: only themselves), `team` (somebody in a team they lead) or `anyone`. With `person`, `column` is instead a link to a row of the app, and `person` names the staff column on that row (a ticket's `assignee_id` to an agent's `user_id`). |
| a listing | `through`: `table` lists people against rows; `link` is the listing's column that equals this row's key, or this row's `on` column when it is not the key; `user` is the listing's staff column (or, with `person`, a link to a row that holds one). `from` and `to` are date columns of the listing: the listing counts from the first to the second, by the business's day, and either may be empty. `while` makes a listing row count only while another column of it holds one of some values (`{ "column": "kind", "in": ["helper"] }`) or is empty, or not (`{ "column": "ended_on", "isNull": true }`, for a nullable column): a member row whose end is set lists nobody, from that moment, on every read. Not the `user` or the `link` column. `while` needs Adminium 0.3.28. In place of `user`, `via`: a link of the listing, and the people of the row it points at are this row's people while the listing counts (a person is a teacher's while they hold a place in a class of the teacher's, or an active enrolment on a course of theirs). The row it points at is judged by its own ways; a listing's link takes none of the two links below, and a path crosses one at most. A rule's step to "the people listed" does not read such a listing. Needs Adminium 0.4.0-rc.19. `near` counts the listing around the day of a moment it holds: `{ "column": "starts_at", "daysBefore": 1, "daysAfter": 0 }` is from the day before a class to the end of its day, by the business's calendar (0 to 31 days either side; a `timestamptz` column). Needs Adminium 0.4.9. |
| a parent | `via`: a link of this table. Whoever reaches the row it points at reaches this one. |

**A stand-in.** A column way with `person` holds a writer who is limited on the table to themselves, so the
front desk that runs a class's location could not put another teacher on it. `standIn` lets them, and only them:

```json
"belongs": [
  { "through": { "table": "location_staff", "link": "location_id", "on": "location_id", "user": "user_id" } },
  { "column": "teacher_id", "person": "user_id",
    "standIn": { "roles": ["manager", "desk"], "place": "location_id",
                 "among": { "table": "teacher_locations", "link": "teacher_id", "place": "location_id" } } }
]
```

The writer holds one of `roles`, and is listed at the row's `place` by a `through` way on that column (with `on` and
`user` alone), both where the row stands and where the save leaves it. The person they name is listed by `among` at
that place: `link` holds what the column holds, `place` the place. They need no account. Anybody else is refused with
`COLUMN_FORBIDDEN` (403): `details.reason` is `staff-column`, or `not-there` for a person not listed there. A teacher
still neither gives a class away nor takes one, whatever role they hold at another location. The audit log keeps who
put whom. Needs Adminium 0.4.9.

A row is reached through at most two links (`via` of a table that is itself reached `via`
another). The listing a way goes through cannot itself be reached through the table it lists
for. Each staff column a way names, and each link a `via` follows, should be first in one of the
table's [`indexes`](https://docs.adminium.dev/reference/manifest/#tables): a limited list is as fast as an unlimited one with the index, and
several times slower without it.

**`private`**, on a table, with a `belongs` of plain staff columns only (no `via`, `through` or
`person`): its rows are read by their own people and by nothing else. No other table's rows are
reached through a private table but by those same people (below), nothing is copied out of it,
no total of its rows is kept elsewhere, and it is not exported, imported, reported on a schedule,
drawn into a document, read by a rule or handed to an owner's code. An update of the app is the
only thing that sets or removes the mark.

For what the law protects most, see [Special data](https://docs.adminium.dev/reference/manifest/#special-data).

**A row hung on a private row, reached by its own people.** Another table may say its rows are
reached through a link to a private table, with `person` naming one of that private table's own
`belongs` columns: exactly the people who already read the private row. A step of a coaching
area is the rep's and the manager's of that area:

```json
{ "ref": "coaching_steps", "belongs": [{ "column": "area_id", "person": "rep_id" }, { "column": "area_id", "person": "manager_id" }], "columns": [ ... ] }
```

Any other staff column of the private row as `person` is refused, as are a `through` listing or a
`via` through it. Such a way is never widened by a team: a `team` reach of the steps reaches,
through the private row, only the rows whose private row names the reader, never one that names
somebody they lead (another manager's one-to-one with her rep stays out). A writer held to some
rows may set the link only to a private row that names them; with several such ways on one link,
any one that names them is enough. Needs Adminium 0.3.35.

**`rows`**, in a role's [`limits`](https://docs.adminium.dev/reference/manifest/#roles) for a table, says which rows its read, update and
delete reach, each on its own:

```json
"limits": { "deals": { "rows": { "read": { "reach": "team", "unowned": true }, "update": { "reach": "own" } } } }
```

`reach` is `own`, `team` or `all`; `unowned: true` adds the rows nobody belongs to (a row linked to a
colleague who has no account yet is that colleague's, not nobody's); `while`
(`{ "column", "in": [...] }`) holds the reach to rows whose column has one of those values now,
and `all` is written only with a `while`. An action left out reaches every row. The table must
declare `belongs`. A manifest is refused when a role holds a limit on a table of which another
table keeps a stored total (a [`rollup`](https://docs.adminium.dev/reference/manifest/#column-rules)), unless that table is reached `via` the
very link the total adds up by.

`by` narrows a reach of `own` or `team` to the rows a staff column of the table names the person
in (with `team`, somebody they lead). It is for a table reached through a parent, where everybody
on the parent reads every row and each changes only their own:

```json
"limits": { "notes": { "rows": {
  "read":   { "reach": "own" },
  "update": { "reach": "own", "by": "author_id" } } } }
```
