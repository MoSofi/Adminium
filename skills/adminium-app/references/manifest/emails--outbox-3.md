<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Emails — outbox; do not edit -->

# Manifest spec: Emails — outbox

```json
"publicAccess": [{ "table": "comments", "name": "answers", "methods": ["GET"], "level": "verified",
                   "select": ["id", "body", "author_id", "post_id", "written_at"], "holds": { "…": "…" } }],
"outbox": { "producers": [
  { "kind": "answered", "link": "comment_id", "onCreate": { "table": "comments" },
    "each": { "from": "post_id", "through": [{ "table": "follows", "from": "post_id", "to": "person_id" }] },
    "readsAs": "answers",
    "except": [{ "is": "author_id" },
               { "table": "hidden_people", "person": "person_id", "other": "hidden_id", "is": "author_id" }] },
  { "kind": "weekly", "link": "person_id",
    "every": { "table": "people", "day": "monday", "at": "08:00", "where": { "column": "weekly_mail", "eq": 1 } },
    "onlyWithRows": true }
] }
```

| Word | What it does |
|---|---|
| `readsAs` | The `name` of a public entry on the customer key. The message goes only if its reader may read the row it is about through that entry, asked **when the message goes**. The template then prints of that row only what the entry's `select` lists, and what the entry withholds from this reader is empty. |
| `except` | 1 to 4 lines naming who gets none. `{ "is" }`: whoever a column of the producing row names (its writer). `{ "table", "person", "other", "is" }`: everybody with a row of `table` whose `person` is them and whose `other` is what that column names (they hid the writer). Asked when the message is queued, and again when it goes if the message links that row. |
| `onlyWithRows` | `true`: not sent when every list of the reader's own rows in it (below) is empty. Say it on a mail by the clock (`every`): somebody whose membership ended may still be on file, and would get its fixed words alone. The manifest check warns where it is missing. |

A list of the reader's own rows is an `email.rows` block whose `from` names an entry:

```json
{ "block": "email.rows",
  "data": { "from": { "entry": "posts", "since": { "column": "posted_at", "days": 7 }, "orderBy": "score.desc", "limit": 10,
                      "except": [{ "is": "author_id" }] },
            "row": { "title": "{{row.title}}", "meta": "{{row.posted_at.date}}" } } }
```

The rows are the ones this reader would see on that entry's page now, with its filters, its claim, its parent and its
`holds`. `since` keeps the last 1 to 60 days, `orderBy` is a column (`score.desc` for downwards), `limit` at most 50.
`under: { "link", "via" }` keeps the rows whose `via` column names the row one of the outbox's links names (the answers
to one post). `except` leaves rows out by the same lines, about the reader. A row prints the columns the entry shows and
nothing else: no joins, no codes, no columns of a row it links to. A mail holds at most 2 such lists.

- **Which entries.** One with `GET` and `level: "verified"`, on the customer key, that asks who reads it (`claimedBy`,
  `visibleWith` or `holds`). An entry that needs more than a sign-in (`unlockBy`, `ofStaff`, `family`, `heldBy`) is refused.
- **Who reads.** The person whose own row holds the address, in the table the key signs people in by an emailed link. A
  message to staff, to an address of a setting or of the row, or to a guest with no row, is refused at install or not sent.
- **When it is not sent.** The row reads `skipped`, "They may no longer read this", once a membership has ended, the
  person was put out, or the row was hidden or removed; "Only a test membership opens this, and those get no news"
  (from 0.4.16) for somebody who joined in test mode, whose own rehearsal mails still go; `failed` when the entry is not there any more. When the database
  cannot be asked the message waits: it never goes unjudged.
- A mail with `readsAs` carries no `attach`, keeps no `was`, and lists only the reader's own rows.
- **Only the row it is about is judged, so only that row is printed.** A template that names another row, by another
  link or through this one (`{{comment.post.title}}`), is refused at install, and one that staff edited later prints
  nothing there. Take the rest from a list.
- The message rows themselves are data of your app. An entry that shows a person their messages must be judged the same way.

The words are `outbox.readsAs`, `outbox.except`, `outbox.onlyWithRows` and `emailTemplates.rowsAsReader`.

#### A row that is removed

`onDelete` writes a message when a row of `table` is removed: from the dashboard, by a bulk
removal (one message a row), from an app's own screen, or through a public entry that may delete.
`where` is judged on the row as it was. The row is gone when the message is written, so:

- the message's `link` (the outbox's link to that table) is **empty**, and nothing is read from the
  row again. What the template says of it comes from `was`: `{{was.starts_at.date}}`. The outbox's
  other links are filled from the removed row as on any message (the contact and the deal a visit
  named), so `{{contact.name}}` and `{{deal.name}}` read as usual;
- it goes to the outbox's recipient, found through those links, or to `recipient.column`, an
  address the removed row held. That address is read once, as the row goes, and kept in the
  message's own address column and nowhere else; the name beside it is not kept, so
  `{{recipient.first_name}}` is empty for such a message;
- it takes none of `hold`, `due`, `batchMinutes`, `holdSeconds`, `dropWhen`, `supersede`,
  `repeatBy`, `onSent` and `replyTo`: each reads the row again after the message is written. A
  reply goes to the outbox's own `settings.replyTo`, when it has one;
- each removal is its own message. A sample row, a row taken back by an undo of its creation, and
  a child row removed inside its parent's own save write none.

**A row is never held by its messages** (from Adminium 0.4.0-rc.19 for every table an outbox links;
before it only for a table an `onDelete` producer names, and others were refused with `409`). As a
row goes, every message that named it through any link of the app's outbox loses that link and stays in the log with what it kept, and one that had not
gone yet (queued, or held) is skipped with the reason `no-longer-needed`. A `skipReason` column
that is an enum therefore offers `no-longer-needed`. This holds for every removal made through
Adminium, also while the app is switched off; a row removed by SQL of your own is still refused by
the database while a message names it. Nothing is altered in the database for it, so an install
made before this word gets it with the update that adds the producer.

A table whose rows [expire](https://docs.adminium.dev/reference/manifest/#rows-that-expire) (an add-on's) is never held by its messages either,
with no producer to name it: every link of every outbox that points at it lets go the same way, on
its daily expiry and on every other removal made through Adminium (a staff delete, a shopper
deleting their own draft). A message already sent stays in the log as it was sent (its kind, its
address, when it went), naming no row; one not sent yet is skipped, never sent about a row that is
gone. Needs Adminium 0.3.43.

```json
{ "kind": "visit-cancelled", "link": "visit_id",
  "onDelete": { "table": "visits" },
  "was": ["starts_at", "place"] }
```

A producer may also say:
