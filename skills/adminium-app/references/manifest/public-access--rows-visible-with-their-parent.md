<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Public access — Rows visible with their parent; do not edit -->

# Manifest spec: Public access — Rows visible with their parent

### Rows visible with their parent

An invoice's lines and payments are not the person's own rows by a column of their own: they are
the invoice's. `visibleWith` reaches them through the entry that reaches the invoice, so a draft's
lines stay as hidden as the draft.

```json
{ "table": "invoices", "methods": ["GET", "PATCH"], "level": "verified",
  "claimedBy": { "table": "clients", "column": "client_id" },
  "filters": [{ "column": "status", "op": "in", "value": ["sent", "void"] }],
  "select": ["number", "total", "balance", "client_paid_at"],
  "writable": ["client_paid_at"], "writableWhen": { "client_paid_at": [null] },
  "documents": ["invoice"] },
{ "table": "invoice_lines", "methods": ["GET"], "level": "verified",
  "visibleWith": { "table": "invoices", "via": "document_id" },
  "select": ["description", "qty", "rate", "amount"] },
{ "table": "payments", "methods": ["GET"], "level": "verified",
  "visibleWith": { "table": "invoices", "via": "document_id" },
  "select": ["number", "amount", "paid_on"], "documents": ["receipt"] }
```

| Field | Rule |
|---|---|
| `table` | The parent's table. Exactly one other entry on the same key reads it with `GET`: that entry is the parent. |
| `via` | This table's foreign key to the parent, or the parent's foreign key to this table. |
| `entry` | The parent's `name`, when more than one entry on the key reads `table` (a catalogue anyone reads beside the courses a person holds). Needs Adminium 0.4.0-rc.19. |
| `holds` | `true`: the parent's own `holds` is asked too. See [below](https://docs.adminium.dev/reference/manifest/#rows-seen-only-with-a-parent-open-to-holders). Needs Adminium 0.4.14. |

A row is reached only where the parent entry reaches the row it belongs to, with the parent's
filters and claim. An entry may be at most two steps from the entry its person claims (a
project's versions, through the project), and the chain must lead to a claimed person. An entry
with `visibleWith` takes no `claim` or `claimedBy`. It may `PATCH` the rows it reaches, naming
what it may write in `writable`, but not when a parent on its way up is on its own table: one
statement cannot change such a row on every database. On a key whose identity signs in by an
emailed link, it says `level: "verified"` like every other entry.

Where `via` is the parent's foreign key (a proposal naming its terms), that column is the link the
child's rows are read by. No entry on the key that creates or changes the parent's rows may write
it, choose its values or fill it by default (`writable`, `writableValues`, `defaults`): a browser
that could would re-point its own row at another person's child and read it. An entry that only
reads writes nothing, so it does not count.

#### Rows seen only with a parent open to holders

A parent's filters and claim always count for its children. Its `holds` counts only where the child
says so, with `"holds": true` (from 0.4.14):

```json
{ "table": "posts", "name": "feed", "methods": ["GET"], "level": "verified",
  "select": ["id", "space_id", "title"],
  "filters": [{ "column": "hidden", "op": "eq", "value": false }],
  "holds": { "membership": { "table": "memberships", "cover": {
    "table": "plan_spaces", "plan": "plan_id", "column": "space_id", "row": "space_id" } } } },
{ "table": "comments", "methods": ["GET"], "level": "verified",
  "select": ["id", "post_id", "body"], "filterable": ["post_id"], "count": true,
  "visibleWith": { "table": "posts", "via": "post_id", "entry": "feed", "holds": true } }
```

A comment is then seen only where this person could read its post now: in a list, a count, a filter,
a search, one row by its key, and a change. Somebody who holds nothing gets `403 PUBLIC_NOT_HOLDING`.
A create under a post they may not read is refused as one under a post that does not exist. The child
may have a `holds` of its own as well: then both are asked.

The parent must have `holds`, the child is read at level `verified`, and it is one step: the parent
has no `visibleWith`, and no entry is seen with the child. Without the word, a child of a claimed
parent stays readable after a membership ended (the decision about somebody's own post), and a parent
that has only `holds` is refused. On a large table, index the child's link with its order:
`"indexes": [["post_id", "created_at"]]`.

#### Children of a list anyone reads

The chain may also end on a list anyone reads: an entry with no `claim`, `claimedBy`, `level`,
`holds` or `unlockBy`, such as a course list filtered to published courses. Its children are then
read by anyone too, with no session, and only where the list's own filters keep the parent row:
a published course's modules and lesson titles are read on the course page, and a draft course's
are not, nor are they once the course goes back to draft.

```json
{ "table": "courses", "methods": ["GET"], "select": ["id", "title"],
  "filters": [{ "column": "state", "op": "eq", "value": "published" }] },
{ "table": "modules", "methods": ["GET"], "select": ["id", "course_id", "title"],
  "visibleWith": { "table": "courses", "via": "course_id" } },
{ "table": "lessons", "methods": ["GET"], "select": ["id", "module_id", "title"],
  "visibleWith": { "table": "modules", "via": "module_id" } },
{ "table": "lessons", "methods": ["GET"], "select": ["id", "title", "body"],
  "filters": [{ "column": "preview", "op": "eq", "value": true }],
  "visibleWith": { "table": "modules", "via": "module_id" } }
```

Such a child only reads (`GET`), takes no `level`, serves no `files` or `documents`, and shows no
personal data, as any entry anyone may call. Its endpoint is named as a list anyone reads (the
table's name, then `_2`… for another on the same table). Needs Adminium 0.4.0-rc.17 (the word
`publicAccess.visibleWith.open`).
