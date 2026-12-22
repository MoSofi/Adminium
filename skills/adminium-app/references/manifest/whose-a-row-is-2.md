<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Whose a row is; do not edit -->

# Manifest spec: Whose a row is

`reach` is `own`, `team` or `all`; `unowned: true` adds the rows nobody belongs to (a row linked to a
colleague who has no account yet is that colleague's, not nobody's, from Adminium 0.4.10); `while`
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

A rep reads every note of the deals they reach, and changes the ones `author_id` names them in.
The column must be a staff column (`rules.staff`).

`notBy`, on an update or a delete reach, takes out the rows a staff column names the person in: of
the row itself, or `<link>.<staff column>` of the row one of its foreign keys names. A sales
manager changes her team's targets and never her own, and any starter's goal but her own:

```json
"limits": {
  "targets":       { "rows": { "read": { "reach": "team" }, "update": { "reach": "team", "notBy": "rep_id" } } },
  "starter_goals": { "rows": { "update": { "reach": "all", "notBy": "starter_id.user_id" } } } }
```

It judges the person alone, never the people they lead, and `all` takes it in place of a `while`.
It holds on every door the reach holds on (a change on a page, a bulk edit, a file brought in, a
record's button): a row it leaves out is a row that is not there to them (`404`, and a file's line
is not matched). It also judges the row as a write leaves it: a target made for herself, or a
colleague's moved onto her, is refused (`403` `COLUMN_FORBIDDEN`, reason `not-by`, naming the
column). A record page does not show her the buttons of a row whose own staff column names her,
where every reach of hers says so. Never on a read, a private table, or a grant on an add-on's
table. Needs Adminium 0.3.35 (`rows.notBy`).

**`via`** beside `by` judges a row of a table that hangs off a parent (its `belongs` has
`{ "via": "<link>" }`) by a staff column of THAT parent, and by nothing else: `by` then names a
column of the row the link points at. A sales manager reaches the visits of the deals somebody
she leads owns, and not a visit on another team's deal, even where her rep helps on that deal or
the visit itself names her rep:

```json
"limits": {
  "deals":       { "rows": { "read": { "reach": "team", "by": "owner_id" }, "update": { "reach": "team", "by": "owner_id" } } },
  "site_visits": { "rows": { "read": { "reach": "team", "via": "deal_id", "by": "owner_id" },
                             "update": { "reach": "team", "via": "deal_id", "by": "owner_id" } } } }
```

`reach` is `own` (the parent names the person) or `team` (the person, or somebody they lead);
`unowned` is not taken. `via` must be one of the table's own `belongs` links and `by` a staff
column (`rules.staff`) of the table it points at. It holds on every door a reach holds on: the
list and the record (another team's visit is a row that is not there, `404`), a change, a new
row (hung only under a parent whose `by` names them or somebody they lead, else `403` reason
`parent-not-theirs`, whoever the new row names), a dashboard figure (worked out again as soon as
the parent changes hands), a file out, the live frames (a bare "this table changed", never a
row) and the role editor's count. It is opt-in: a reach without `via` reads the table's every
way as before (a helper listed on the deal, the visit's own rep). Needs Adminium 0.3.35
(`rows.via`).

**`notThrough`**, on an update or a delete reach, names a listing the reach does not count: a
`through` way whose `table` is that listing makes no row the person's for this reach, on the
table itself or on a row it hangs off (`via`, up to two links up). Every other way counts as
before: a staff column, another listing, the rows nobody owns. A helper listed on a deal
(`deal_members`) reads the deal, its quotes, their lines and its visits, and comments on them,
and changes none of them; whoever covers for the deal's owner (`covers`), and the owner, change
them as they always did:

```json
"limits": {
  "deals":       { "rows": { "read": { "reach": "own" }, "update": { "reach": "own", "notThrough": "deal_members" } } },
  "quotes":      { "rows": { "read": { "reach": "own" }, "update": { "reach": "own", "notThrough": "deal_members" } } },
  "quote_lines": { "rows": { "read": { "reach": "own" }, "delete": { "reach": "own", "notThrough": "deal_members" } } },
  "follow_ups":  { "rows": { "read": { "reach": "own" }, "update": { "reach": "own", "by": "owner_id", "notThrough": "deal_members" } } } }
```

It is one listing's ref, or a list of one to four. Each must be the `table` of a `through` way of
this table, or of a table it hangs off by `via` (two links at most); it is refused on a read (a
person listed on a row still reads it), beside `via` (that reach counts no listing already), with
`reach: all`, on a private table, and on a grant on an add-on's table. It holds on every door an
update or a delete reach holds on (a change on a page, a child row saved with it, a bulk edit, a
file brought in, a record's button, a document): a row it leaves out is a row that is not there to
them (`404`). A new row hung under a parent (a quote of the deal, a follow-up or a visit on it) is
judged by the parent without the listing too, `403` reason `parent-not-theirs`: where every reach
of the writer on the new row's table leaves a listing out, a staff column of the new row that
names the writer does not make it theirs while it is hung under a parent. A row hung under no
parent is theirs by its own column as before, and a row of theirs made before is changed and
removed as before. The role editor keeps it through a save and says it in words ("but not as
someone listed in Deal members"). Needs Adminium 0.3.36 (`rows.notThrough`).

**`listedWhile`** keeps a listing, and counts only its rows that also hold a value: `in` some
values, or `isNull` (empty, or not). A teacher listed on a course reads its goes and marks, and
changes them only where the listing says they grade:

```json
"limits": {
  "grades": { "rows": { "read": { "reach": "own" },
                        "update": { "reach": "own", "listedWhile": { "table": "course_staff", "column": "grades", "in": [true] } } } } }
```

It is one listing, or a list of one to four, each named once. Each `table` is the `table` of a
`through` way of this table, or of a table it hangs off by `via`, as for `notThrough`; its `column`
is a column of the listing, and each value fits it. The way's own `while` holds as well. It is
refused beside `via` and with `reach: all`, and on a private table. It holds on every door the
reach holds on: a row it leaves out is not there to the person for that action (`404`), and a new
row hung under a parent is judged by the parent with the listing narrowed too (`403`, reason
`parent-not-theirs`). The role editor keeps it through a save and says it in words. Needs Adminium
0.4.0-rc.16 (`rows.listedWhile`). See [Quizzes](https://docs.adminium.dev/guides/apps/quizzes/#grading-a-listing-that-says-who-grades).
