---
title: A manifest, task by task
description: What to write, and in which file, to add a table, link two tables, add a page, a role, public access, sample data, settings and add-ons to an app of your own.
---

This page is for someone building an app in a project's `apps/<key>/` folder
([An app in your project](/projects/apps/)). Each section is one task: the part file it goes in, a
small example, and the mistakes the check most often refuses. The
[manifest spec](/reference/manifest/) has every field; each section links to its part of it.

The examples are one app, `repairs`. After every change, run:

```bash
npx @adminiumjs/adminium app check
```

`app.json` is the app itself. The other sections add files beside it.

```json title="manifest/app.json"
{
  "manifestVersion": 1,
  "key": "repairs", "name": "Repairs", "version": "0.1.0",
  "publisher": { "id": "local", "name": "Local" },
  "license": "UNLICENSED", "categories": ["operations"],
  "description": { "key": "repairs.description", "fallback": "Repairs, made with Adminium." },
  "compatibility": { "minAdminiumVersion": "0.3.27" },
  "frontends": [{ "side": "customer", "kind": "spa" }],
  "navGroups": [{ "key": "main", "label": { "en-US": "Repairs" }, "order": 1 }],
  "prefixed": true
}
```

`publisher` is `local` for an app made in your own project, `key` is the folder's name, and
`categories` is one or more of `commerce`, `hospitality`, `operations`, `crm`, `internal-tools`.

Two rules hold everywhere. Every object is strict: a field the spec does not list is an error. And
a table or page file is named after its `ref`: `tables/jobs.json` holds `"ref": "jobs"`.

## Add a table

One file per table, in `manifest/tables/`.

```json title="manifest/tables/customers.json"
{
  "ref": "customers",
  "label": { "en-US": "Customer" }, "labelPlural": { "en-US": "Customers" }, "keyField": "name",
  "columns": [
    { "ref": "id", "type": "int", "role": "pk" },
    { "ref": "name", "type": "text", "maxLength": 120, "default": "", "label": { "en-US": "Name" } },
    { "ref": "email", "type": "text", "maxLength": 200, "nullable": true },
    { "ref": "vip", "type": "bool", "default": false },
    { "ref": "created_at", "type": "timestamptz", "role": "created_at", "default": "now" }
  ]
}
```

- **Types.** `type` is one of `id`, `text`, `int`, `bigint`, `decimal`, `money`, `float`, `bool`,
  `enum`, `json`, `date`, `timestamptz`, `uuid`, `fk`, `blob`.
- **The key.** One column has `"role": "pk"`. An `int` key numbers itself and takes no `default`.
- **Empty or filled.** A column is `NOT NULL` unless it says `"nullable": true`. A column with
  neither `nullable` nor a `default` makes the check warn that it "has no default and is not
  nullable": every new row must then give it a value, and a form that does not show the column
  cannot save. Give it one of the two, unless a [rule](#values-adminium-fills-in) fills it.
  When you mean the column to be required (a customer's name, a job's bike), leave it as it is:
  the warning is advice and the check still passes.
- **Money.** A price is `{ "ref": "price", "type": "money", "nullable": true }`. It is kept in the
  database's currency with that currency's decimals; a screen formats it with the venue's
  `currency`, never a symbol written into the code.
- **Defaults.** A `text` default needs `maxLength`. A `timestamptz` default is `"now"` and nothing
  else. An `enum` default is one of its values. `date`, `json`, `blob`, `id`, `uuid` and `fk` take
  none.
- **`maxLength`** is for `text` only, from 1 to 1000. Without it the column is unbounded text,
  which can take neither a default nor `"unique": true`.
- **Names for people.** `label` is one row ("Customer"), `labelPlural` the table, and it needs
  `label`. `keyField` is the column that names a row where another table links to it; it must be
  one of the table's columns.

`"prefixed": true` in `app.json` names every table `<key>_<ref>` in the database
(`repairs_customers`), so two apps never collide. The manifest always uses the short ref.

Reference: [Tables](/reference/manifest/#tables), [Columns](/reference/manifest/#columns),
[Defaults](/reference/manifest/#defaults), [Table names and `prefixed`](/reference/manifest/#table-names-and-prefixed).

## Link two tables

A link is an `fk` column whose `references` is the other table's `ref`.

```json title="manifest/tables/jobs.json"
{
  "ref": "jobs",
  "label": { "en-US": "Job" }, "labelPlural": { "en-US": "Jobs" }, "keyField": "title",
  "columns": [
    { "ref": "id", "type": "int", "role": "pk" },
    { "ref": "number", "type": "int", "rules": { "sequence": { "start": 1000 } } },
    { "ref": "title", "type": "text", "maxLength": 120, "default": "Untitled" },
    { "ref": "customer_id", "type": "fk", "references": "customers", "nullable": true },
    { "ref": "status", "type": "enum", "enum": ["open", "waiting", "done"], "default": "open",
      "rules": { "enumLabels": { "labels": { "open": "Open", "waiting": "Waiting for parts", "done": "Done" },
                                 "tones": { "done": "pos" } } } },
    { "ref": "priority", "type": "text", "maxLength": 40, "nullable": true,
      "rules": { "options": { "list": "priorities" } } },
    { "ref": "due_on", "type": "date", "nullable": true },
    { "ref": "done_at", "type": "timestamptz", "nullable": true,
      "rules": { "stamp": { "set": "now", "on": { "column": "status", "values": ["done"] } } } },
    { "ref": "created_at", "type": "timestamptz", "role": "created_at", "default": "now" }
  ]
}
```

- `references` is a table **ref** (`customers`), never the real name (`repairs_customers`) and
  never a column.
- A ref the manifest lacks links to a table the database already has under that name (a loyalty
  app on a shop's own `customers`). The check warns that the app then installs only on a database
  with that table, and the install refuses it anywhere else. When the warning names a table you
  meant to be the app's own, fix the spelling. Adminium's own `adminium_*` tables are never a
  target: the install refuses a link to one on every database.
- The target must have exactly one `pk` column; the link takes its type.
- An `fk` takes no `default`. Make it `nullable` unless every row must have one.
- Forms and lists show the linked row by its table's `keyField`, so give the target one.

A link that may name only some rows says so with `linkable`: a quote line names a price-list
line that is still offered.

```json
{ "ref": "price_id", "type": "fk", "references": "price_list", "nullable": true,
  "rules": { "linkable": { "where": [{ "column": "active", "eq": true }] } } }
```

The conditions read the row the link names. A new row, or a change that moves the link, is refused
when that row does not meet them, by whoever writes and on every door; a row already naming a line
retired since keeps it while its other columns change. Hiding retired lines on a screen is not
enough on its own: a direct call, an import or a rule could still name one.

To compare the named row with the row being written, say `same`: a site visit names only a
contact of the company of the visit's deal.

```json
{ "ref": "contact_id", "type": "fk", "references": "contacts", "nullable": true,
  "rules": { "linkable": { "same": [{ "column": "company_id", "as": "deal_id.company_id" }] } } }
```

A change that moves the visit to another deal is judged too.

Reference: [Columns](/reference/manifest/#columns), [Links to some rows](/reference/manifest/#links-to-some-rows), [A row that must match the row written](/reference/manifest/#a-row-that-must-match-the-row-written).

## A choice column

For a fixed set of values, use `enum`. The values are checked by the database. `rules.enumLabels`
gives each value the words people read, and optionally a badge tone (`neutral`, `accent`, `info`,
`pos`, `warn`, `danger`), as the `status` column of `jobs` does above.

For a list the operator may edit after the install, use a `text` column with `rules.options`, as
`priority` does above, and ship the list in `option-lists.json`:

```json title="manifest/option-lists.json"
{
  "priorities": {
    "label": { "en-US": "Priorities" },
    "values": [{ "value": "Low" }, { "value": "Normal" }, { "value": "Urgent", "tone": "danger" }]
  }
}
```

- An `enum` column must list `enum`, and its `default` must be one of the values.
- `{ "list": "priorities" }` must name a key of `option-lists.json`, or a built-in list such as
  `builtin:countries`. Short inline lists go in `"options": { "values": [{ "value": "…" }] }`.

Reference: [Column rules](/reference/manifest/#column-rules), [Option lists](/reference/manifest/#option-lists).

## A signature or photos on a row

A column that holds files a person uploads says so with `file`: one in a `text` column, a list in a
`json` column.

```json
{ "ref": "signature", "type": "text", "maxLength": 64, "nullable": true,
  "rules": { "file": { "accept": ["png"], "maxBytes": 524288 } } },
{ "ref": "photos", "type": "json", "nullable": true,
  "rules": { "file": { "accept": ["jpeg", "png", "webp"], "maxBytes": 8388608, "maxCount": 6 } } }
```

The column holds Adminium's own file ids. A screen uploads first, for the column, and then saves the
row naming the ids: the [kit's signature pad and photo field](/guides/apps/kit-parts/#a-signature-and-photos)
do the uploading. The server takes only the kinds and the size the rule says, keeps a picture
without the place it was taken, and lets a save name only a file its writer uploaded and no record
holds yet. A row that is signed once and never changed again (a sign-off) also leaves the columns
out of every role's `writable`.

Reference: [Files in a column](/reference/manifest/#files-in-a-column).

## A page a customer opens with a private link

`statusPages` gives a row a page that says how far it is, and `outbox.statusLinks` puts its link in
a mail or a text as `{{status_link}}`:

```json
"statusPages": [{
  "id": "repair", "table": "jobs", "title": { "en-US": "Your repair" },
  "steps": { "column": "state", "path": [
    { "in": ["working"], "label": { "en-US": "On the stand" } },
    { "in": ["ready"], "label": { "en-US": "Ready to collect" }, "at": "ready_at" }
  ] },
  "until": { "after": "collected_at" }
}]
```

To have an estimate or a cost plan answered line by line on the same page, add `answers`: see
[Ask for an answer](/guides/apps/status-pages/#ask-for-an-answer).

Guide: [A status page by private link](/guides/apps/status-pages/). Reference:
[Status pages](/reference/manifest/#status-pages).

## Open a screen without a signal

A person's own day, on their phone: name the routes, the tables they need there, and for how long.

```json
"frontends": [
  { "side": "staff", "kind": "spa", "entry": "index.html",
    "offline": { "routes": ["/my-tours"], "reads": ["departures", "guests"], "hours": 36, "rows": 500 } }
]
```

Guide: [Pages that open without a signal](/guides/apps/without-a-signal/). Reference:
[Pages that open without a signal](/reference/manifest/#pages-that-open-without-a-signal).

## A shared tablet people use with a PIN

An add-on's `pinDoors` puts a tablet at the door for people without an account: they touch their
name, type a PIN they chose themselves and press a button, which makes one row. Adminium serves the
page and keeps the PINs.

Guide: [A shared tablet with a PIN](/guides/add-ons/shared-tablet/). Reference:
[PIN doors](/reference/manifest/#pin-doors).

## Add a dashboard page

One file per page, in `manifest/pages/`. A page is a `template` over one of the app's tables.

```json title="manifest/pages/repairs-jobs.json"
{
  "ref": "repairs-jobs",
  "template": "page-crud",
  "title": { "key": "repairs.jobs", "fallback": "Jobs" },
  "nav": { "group": "main", "icon": "wrench", "order": 1 },
  "bindings": { "rows": "jobs" }
}
```

Eleven templates read one table, named by `"bindings": { "rows": "<table ref>" }`: `page-crud` (a
list with a form), `page-board` (cards in columns, by a status), `page-calendar` (rows by a date),
`page-scheduler` (a timeline), `page-directory` (people or places as cards), `page-master-detail`
(a list beside the open record), `page-queue-inbox` (a queue to work through), `page-log-viewer`
(a log), `page-files`, `page-chat` and `page-settings` (the table as one record: its row's form
with Save, for the app's settings; needs Adminium 0.3.80). `page-dashboard` reads several tables: it takes no
`bindings`, and its cards are in `config.layout`.

- **The ref is shared.** A page's `ref` is its address, `/p/<ref>`, and every app on the same
  database shares those addresses. Start it with the app key: `repairs-jobs`, not `jobs`.
- **`nav.group`** names a `key` of `navGroups` in `app.json`. A group that is not declared there
  is not refused: the page is listed first, with no heading.
- **`bindings`** names a table ref. A template or a table the manifest does not have is not
  refused by the check either: the page is created empty and the install report says why. So
  check the spelling of both.
- `title` is `{ "key", "fallback" }`, not a plain string. `icon` is a
  [Lucide](https://lucide.dev/icons/) name.
- **A board needs a status Adminium can read as a workflow.** `page-board` makes its columns from
  a choice column (`enum`) of two to six values, and at least two of the values must be words
  Adminium knows as steps of a workflow: `todo`, `backlog`, `open`, `new`, `draft`, `in_progress`,
  `doing`, `review`, `blocked`, `on_hold`, `done`, `completed`, `closed`, `cancelled`, `archived`,
  `active`, `paused`, `shipped`. A status of `received`, `baking`, `ready` gives no board. Use
  those words as the values and say your own in `rules.enumLabels`
  (`"in_progress": { "en-US": "Baking" }`), or name the board's columns yourself
  ([A board with its own columns](#a-board-with-its-own-columns)), or use `page-crud`.
- **A calendar needs a date.** `page-calendar` plots by the table's `date` or `timestamptz`
  columns, or by the ones `config.calendar` names.
- **A page whose table cannot back its template is created empty.** The check does not see it. The
  install reports it, and `adminium app try` fails on it, naming the page and the reason.
- **A role sees a page only with its grant.** Give each role `page:@<page ref>:view` for the pages
  its people should find in the sidebar ([Add a role](#add-a-role)).

Reference: [Pages](/reference/manifest/#pages), [navGroups](/reference/manifest/#navgroups).

## A board with its own columns

A board's page may say what its columns are, with `config.board`. There are two ways, and which
one is right depends on who must be able to change the list.

**The columns are rows of a table.** Use this when the people who run the business must be able
to add a column, rename one or put them in another order: the stages of a sales pipeline, the
steps of a workshop. Keep the list in a table of its own and link each card to a row of it:

```json title="manifest/tables/stages.json"
{ "ref": "stages", "columns": [
  { "ref": "id", "type": "int", "role": "pk" },
  { "ref": "name", "type": "text", "maxLength": 80 },
  { "ref": "position", "type": "int" }
] }
```

```json title="manifest/tables/deals.json (one column)"
{ "ref": "stage_id", "type": "fk", "references": "stages", "nullable": true }
```

```json title="manifest/pages.json"
{
  "ref": "sales-pipeline",
  "template": "page-board",
  "title": { "key": "sales.pipeline", "fallback": "Pipeline" },
  "nav": { "group": "main", "icon": "square-kanban", "order": 1 },
  "bindings": { "rows": "deals" },
  "config": { "board": {
    "column": "stage_id",
    "columnsFrom": { "table": "stages", "label": "name", "order": "position" },
    "title": "name",
    "totals": [{ "column": "amount", "fn": "sum" }]
  } }
}
```

The board has one column for each row of `stages`, in the order of `position`, a stage with no
deal too. Each header shows how many deals the stage holds and what they are worth, counted on
the server over the deals the person may read. A stage somebody adds is a column within about a
second, for everybody who has the board open, with no update of the app. Give the app a records page over `stages`, so its people
can keep the list, and give each role `table:@stages:read`.

**What the headings and the cards say.** A stage keeps its odds, and a deal has a company, an
owner, an amount and a day it should close. Say which columns those are, and the board draws them:

```json
"config": { "board": {
  "column": "stage_id",
  "columnsFrom": { "table": "stages", "label": "name", "order": "position", "badge": { "column": "odds", "as": "percent" } },
  "title": "name",
  "totals": [{ "column": "amount", "fn": "sum" }, { "column": "weighted_value", "fn": "sum" }],
  "only": { "state": "open" },
  "card": { "link": "company_id.name", "person": "owner_id", "amount": "amount",
            "secondAmount": { "column": "weighted_value", "label": "w" },
            "daysSince": { "column": "entered_stage_at", "warnFrom": 14, "alertFrom": 30, "label": "in stage" }, "date": "expected_close" },
  "toolbar": { "total": true, "person": "owner_id" },
  "note": { "text": "Columns come from Stages", "href": "/p/sales-stages" }
} }
```

`toolbar` (0.3.35) draws a line above the board: the server's count and totals of every deal the
person reads (`total`), and a filter by the deal's owner (`person`) that narrows the cards, the
columns' figures and the total alike. A card's `secondAmount` is a second money line (the weighted
value), and `daysSince.label` says what its days are ("12 days in stage").

Each heading then reads "Proposal 50%", its count, and the two totals. Each card shows the
company's name, the owner as a person, the amount, how many days the deal has been in its stage
(amber from 14, red from 30) and the day it should close. Keep the weighted value as a
[formula](/reference/manifest/#formulas) column of the deal, so the server can add it up. Every
figure and every name is the reader's own: a rep held to their own deals sees their own counts and
totals, and a company or a person they may not be shown is left blank. The rules are under
[Pages](/reference/manifest/#pages).

**The columns are the values of a choice column.** Use this when the list is fixed and the app's
rules hang on it: a deal that is open, won or lost, with [states](/reference/manifest/#states)
that say which moves are allowed. Name the column, and any `enum` will do, whatever its values:

```json
"config": { "board": { "column": "state" } }
```

A table may have both: a `stage_id` its team arranges as it likes, and a `state` the app's rules
read. Put the board on the stages and keep the rules on the state.

- **A drop is an ordinary save.** It writes the card's link (or its choice), so a role's limit and
  a state rule apply to it as to any save. A refused drop puts the card back and shows the reason.
- `title` and `totals` may be left out. A total is a number or money column of the cards' table,
  `sum` or `avg`, two at most.
- **A board of some of the rows.** A pipeline is the open deals, not every deal ever made. Add
  `"only": { "state": "open" }` to `board` and a won or lost deal is no card, and each header counts
  and totals the open deals only. `only` takes one to three columns of the cards' table, each with
  a value or a list of values (`"only": { "kind": ["new", "renewal"] }`): a choice, a yes/no, a
  link, text or a whole number, and not the column the board is arranged by. A link takes the key
  of the row it points at, as that table keeps it: `7` for a table keyed by a whole number, never
  `"7"`. Every role that opens the board must be able to read those columns, or its headers show
  no figures.
- **A card added on such a board is one of its cards.** It is given each value `only` names alone
  (`"state": "open"`). A board of the won deals, over deals that must start open, cannot take a
  new card: the add is refused, the board says why and keeps what was typed.
- It needs `"minAdminiumVersion": "0.3.28"`.

Reference: [Pages](/reference/manifest/#pages).

## Buttons on a record page

A table with [states](/reference/manifest/#states) may put its own buttons on the generated
record page, in the app's words, with `states.actions`:

```json title="manifest/tables/jobs.json"
"states": {
  "column": "status", "initial": "open",
  "moves": { "open": ["done"] },
  "actions": [
    { "id": "finish", "label": "Mark done", "move": { "to": "done" }, "tone": "primary",
      "confirm": "Mark this job done?", "set": { "done_at": { "now": true } } },
    { "id": "note", "label": "Add a note", "in": ["open", "done"],
      "child": { "table": "job_notes", "via": "job_id", "form": ["text"] } }
  ]
}
```

A button moves the row, writes columns, opens another page with the row, or adds a child row from
a small form. It is shown in the states it names, to a person whose role may make the change; one
the server would refuse says why. A list page takes up to two actions on the ticked rows the same
way (`config.bulk`). Both need `"minAdminiumVersion": "0.3.18"`. See
[Buttons on a record](/reference/manifest/#buttons-on-a-record) and
[Tab words, filters and bulk actions](/reference/manifest/#tab-words-filters-and-bulk-actions).

Checked most often: a move no listed move reaches; a column set that is the state column or one
Adminium fills; a locked table whose `lock.except` does not list a column the button writes.

## Add a role

`roles.json` is the array of roles the app brings. Each is installed as `<app key>-<role key>`
(`repairs-staff`).

```json title="manifest/roles.json"
[
  { "key": "staff", "name": "Repairs staff", "permissions": [
      "table:@customers:read", "table:@customers:create", "table:@customers:update",
      "table:@jobs:read", "table:@jobs:create", "table:@jobs:update",
      "table:@requests:read", "table:@requests:update", "page:@repairs-jobs:view" ] },
  { "key": "manager", "name": "Repairs manager", "cloneFrom": "staff", "permissions": ["table:@jobs:delete"] }
]
```

The `@` stands for "this app's": a manifest cannot know the real table names or page ids, so it
writes the short ref after `@` and the install fills in the rest.

| Grant | Actions |
|---|---|
| `table:@<table ref>:<action>` | `read`, `create`, `update`, `delete`, `export`, `import`, `read_pii`, `history` |
| `page:@<page ref>:<action>` | `view`, `edit` |
| `app:@:staff` | Open the app's staff screens. |

- **Pages are granted one by one.** A role without `page:@<page ref>:view` does not see that page
  in the sidebar, whatever it may do with the table.
- **Personal data is masked without `read_pii`.** A column that holds a person's name, phone,
  email or address reads as empty to a role that lacks `table:@<table ref>:read_pii` on the table
  the value lives in. A front desk that rings customers needs it. See
  [Personal data](/guides/apps/roles-and-staff-access/#personal-data).
- **A row's history can be kept back.** Whoever reads a row reads who changed it and when, unless
  its table says `history: "named"`: then only a role with `table:@<table ref>:history` does. See
  [Who reads a row's history](/reference/manifest/#who-reads-a-rows-history).
- A role may never grant a `system:` permission, a wildcard (`*`), or a table or page the app
  does not declare. `cloneFrom` names another role of the same app.
- These are refused when the app is installed, not by the manifest check, so run
  `npx @adminiumjs/adminium app try` after changing roles.
- `<app key>-<role key>` must fit in 40 characters.

Reference: [Roles](/reference/manifest/#roles),
[App roles and staff access](/guides/apps/roles-and-staff-access/).

## Let customers read or add

`access.json` holds `publicAccess`: the only things the customer side can reach. A table with no
entry here is out of its reach, whatever the screens try. The app needs a customer side for it:
`{ "side": "customer", "kind": "spa" }` in `frontends`, and its code in `customer/`.

```json title="manifest/access.json"
{
  "publicAccess": [
    { "table": "jobs", "methods": ["GET"], "select": ["number", "status"] },
    { "table": "requests", "methods": ["POST"], "select": ["id"],
      "writable": ["message"], "defaults": { "handled": false } }
  ]
}
```

`requests` is a table made for what customers send in:

```json title="manifest/tables/requests.json"
{
  "ref": "requests",
  "columns": [
    { "ref": "id", "type": "int", "role": "pk" },
    { "ref": "message", "type": "text", "maxLength": 500, "default": "" },
    { "ref": "handled", "type": "bool", "default": false },
    { "ref": "created_at", "type": "timestamptz", "role": "created_at", "default": "now" }
  ]
}
```

| Field | What it says |
|---|---|
| `table` | One of the app's table refs. |
| `methods` | `GET` to read, `POST` to add, `PATCH` to change. |
| `select` | The columns a reply carries. Leave it out and every column is sent, so list them. |
| `writable` | The columns a browser may set: every column the screen's form sends. An entry with `POST` or `PATCH` lists them. |
| `defaults` | Values the server writes whatever the browser sends. |

- **Add or read, not both.** A table anyone may add a row to may not also be one anyone may read:
  every row could be read by guessing ids. Put `GET` and `POST` on different tables, as here.
  Two entries on one table, one with `POST` and one with `GET`, are refused the same. To show a
  person their own row, see [Let a customer find their own row](#let-a-customer-find-their-own-row).
- `PATCH` is refused without a `claim`, a `claimedBy` or a `visibleWith`: nobody changes a row
  without proving it is theirs.
- `writable` never names a column Adminium fills (a `sequence`, a `code`, a `stamp`, a total).
- An entry that adds or changes rows and leaves a browser nothing to set is refused by the check:
  `{ "methods": ["POST"], "select": ["id"] }` with no `writable` is one. A column the form sends
  that `writable` does not name is refused when the form is sent.

**A person's own rows.** An entry with `claim` lets a person prove who they are, by details of
their row or by a link emailed to them, and so opens a session. An entry with
`claimedBy: { "table", "column" }` then reaches only that person's rows: their own jobs, not
everyone's. Read [Guests, their details and their own links](/guides/apps/identity-and-own-links/)
before writing either.

Reference: [Public access](/reference/manifest/#public-access),
[A person's own rows](/reference/manifest/#a-persons-own-rows).

## Let a customer find their own row

"Track my order", "my booking", "my ticket": a person who is not signed in sees **one row, their
own**, by typing two things they know about it. Never do this by letting everyone read the table:
anyone could then read every order, with the names and addresses in it, and the check refuses it.

**1. A code Adminium fills in.** Give the table a short code of its own, so there is something to
type that nobody can guess:

```json title="manifest/tables/orders.json (one column)"
{ "ref": "code", "type": "text", "maxLength": 12, "nullable": true,
  "rules": { "code": { "length": 6, "prefix": "CK-" } }, "label": { "en-US": "Order code" } }
```

**2. Two entries on the table.** Anyone may add an order and is shown its code. Reading is behind a
`claim`: the columns a person must both know.

```json title="manifest/access.json"
{
  "publicAccess": [
    { "table": "orders", "methods": ["POST"], "select": ["id", "code"],
      "writable": ["customer_name", "customer_email", "pickup_date"] },
    { "table": "orders", "methods": ["GET"], "select": ["code", "status", "pickup_date"],
      "claim": { "match": ["code", "customer_email"] } }
  ]
}
```

**3. The page.** Show the code when the order is placed. To track, claim first, then read the
claimed endpoint, whose name is the table's with `_claimed` after it:

```tsx
// `config` is the customer config: `useCustomer()` gives it as `loaded.value`, and the starter's
// screen takes it as its prop. Its `tables` are not on the client: `client.config()` has none.
const orders = config.tables['orders'] ?? 'orders';

// Placing the order: the reply carries what the entry's "select" shows.
const made = await client.create(orders, { customer_name, customer_email, pickup_date });
setCode(String(made['code']));

// Tracking it: both details must match one row. A wrong pair answers false, not an error.
const found = await client.claim({ code: typedCode, customer_email: typedEmail });
if (!found) return setProblem('No order matches that code and email address.');
const mine = (await client.list(`${orders}_claimed`, { limit: 1 })).data[0];
```

- `claim.match` names one to three columns, and the person must give every one. A code compares
  the way codes are kept (upper case, spaces and dashes left out), so `ck y28fap` finds `CK-Y28FAP`.
- The entry with the `claim` cannot declare `filterable`, `searchable` or `orderable`, so asking for the row
  by `where`, `q` or `order` is refused `400` `PUBLIC_QUERY_REFUSED`. The claim is how one row is
  asked for.
- Before the claim, and after its session ends (30 minutes), the claimed endpoint answers `404`.
- To let the person change their row (cancel it), add `PATCH` to the claimed entry with a narrow
  `writable`: see [A person's own rows](/guides/apps/public-access/#a-persons-own-rows).

## Sample data

Two files: `sample.json` names the data file, and the data file sits in the app's `seeds/` folder,
outside `manifest/`.

```json title="manifest/sample.json"
{ "sampleData": { "file": "seeds/sample.json" } }
```

```json title="seeds/sample.json"
{
  "format": "adminium.sample/1",
  "app": "repairs",
  "tables": [
    { "ref": "customers", "rows": [
      { "@label": "ada", "name": "Ada Byrne", "email": "ada@example.com" }
    ] },
    { "ref": "jobs", "rows": [
      { "title": "Replace the hinge", "customer_id": { "@ref": "ada" }, "status": "waiting",
        "due_on": { "@day": 2 }, "created_at": { "@ago": "PT3H" } }
    ] }
  ]
}
```

- `@label` names a row; `{ "@ref": "<label>" }` in a later row is that row's key. The labelled row
  must come first, so list parent tables before the tables that link to them.
- `{ "@ago": "PT3H" }` is a moment that long before the data is added, as an ISO 8601 duration.
- `{ "@day": 2 }` is a date that many days from today; with `"@time": "09:30"`, a time on it.
- `app` must be the app's key, and every table and column must be one the manifest declares.
- Leave out the columns Adminium fills (`number` here). Never write a key by hand.
- A row agrees with itself: one with a price does not also say its price is "on request" or "from
  a quote". Where a row has no price, leave the price empty and say so in its words.

Reference: [Sample data](/reference/manifest/#sample-data), [Sample data](/guides/apps/sample-data/).

## Settings the operator fills in

`settings.json` is the array of values the operator sets on the app's settings page. The app's
screens read them, with their defaults.

```json title="manifest/settings.json"
[
  { "key": "shop_name", "type": "string", "default": "My workshop",
    "label": { "key": "repairs.setting.shopName", "fallback": "Shop name" } },
  { "key": "days_to_repair", "type": "number", "default": 3, "min": 1, "max": 30, "unit": "days" },
  { "key": "open_saturdays", "type": "boolean", "default": false }
]
```

- `type` is `string`, `number`, `boolean`, `enum` (with its `enum` values), `file` or `json`.
  `key` is snake_case.
- A setting's `label` is `{ "key", "fallback" }`, unlike a column's.
- Every setting that is not `"secret": true` is sent to the customer side. Do not put bank details
  or keys here.

Reference: [Settings](/reference/manifest/#settings).

## Emails

`emails.json` holds `outbox` and `emailTemplates`. The app declares a table of its own as the
outbox, says what queues a row in it (a job created, a status changed to `done`), and ships the
templates those rows are sent with. Adminium sends them through the operator's own mail settings;
the app never talks to a mail server. The outbox table has columns Adminium writes itself, so
follow [An app's emails](/guides/apps/emails/) step by step rather than writing it from memory.

Reference: [Emails](/reference/manifest/#emails).

## Marketing or service mail

Each kind of mail the outbox sends is marketing (a newsletter, an offer) or service (a booking
confirmation, a receipt). Say which in `emails.json`, beside `kinds`:

```json title="manifest/emails.json (part)"
"kinds":   { "job-done": "repairs-job-done", "spring-offer": "repairs-spring-offer" },
"classes": { "job-done": "service",          "spring-offer": "marketing" }
```

- From `"minAdminiumVersion": "0.3.38"` every kind needs a class, and so does a rule's e-mail to an
  address of its record (`"class": "service"` on the step in `automations.json`). The check names
  each one that has none.
- A mail to staff (`to.kind` `staff` or `listed`) takes no class: it is never stopped.
- Marketing mail is not sent to an address on the do-not-email list. Mark a mail service only when
  the person needs it whatever they said about offers.

`automations.json` holds up to 64 rules; more than 24 also needs `0.3.38`, more than 32 `0.4.26`.

Reference: [Marketing or service](/reference/manifest/#marketing-or-service).

## The people the app keeps

`people.json` says which tables hold people (or companies), so e-mail to contacts and a person's
data (find, export, erase) can find them.

```json title="manifest/people.json"
[
  { "table": "customers", "kind": "people", "email": "email", "name": "name",
    "consent": { "column": "news_ok", "purpose": "newsletter" },
    "copies": [{ "table": "jobs", "column": "contact_name", "holds": "name", "via": "customer_id" }] }
]
```

- `email` must be the column the outbox writes to (`recipient.email`) when the outbox's
  `recipient.table` is this table.
- `consent` is a yes/no column. Leave it out if the app has none: the consent log holds it.
- List under `copies` every column on another table that holds the person's address, name or
  phone, so an erasure blanks it too. A copy table with no link back (a booking taken on the
  phone) is found by the address or the phone copy. Mark the person's own words on such a row
  (`"personal": true`) and they go with them.
- `optOutMark` is a moment column with a strict stamp, set where your screen shows "you can say no
  to our mail": the screen's save sends `"optOut": { "shown": true }` beside its values. Leave it
  out unless your screens show that line.
- A name kept in parts is named by a formula column that joins them; never by the address.
- Moving off an old "unsubscribed" column or a tick kept on orders? `carry` brings it over once on
  the update. Keep the old column declared for that release.
- A tick a customer gives on your public pages is `consent` on that `access.json` entry, with the
  sentence shown and its version ([A consent tick](/reference/manifest/#a-consent-tick)).

Reference: [People](/reference/manifest/#people).

## A table the law keeps

Rows the law makes the business keep (invoices, a patient's records) say so in their table file:

```json title="manifest/tables/invoices.json (part)"
"keep": { "law": "tax" }
```

`law` is `tax`, `health`, `contract`, `safety` or `working-time` (since `0.4.17`). An erasure leaves these rows as they are and
lists them, with the reason, under "What stays". Needs `0.3.38`.

Reference: [Kept by law](/reference/manifest/#kept-by-law).

## Build on an add-on

`add-ons.json` names the add-ons the app needs. Use one that exists rather than building the same
thing again: invoices and holiday calendars are add-ons.

```json title="manifest/add-ons.json"
{
  "suggests": [
    { "key": "holiday-calendars", "range": ">=1.0.6", "checked": true,
      "reason": { "en-US": "Marks public holidays on the calendar." } }
  ],
  "features": [
    { "id": "holidays", "label": { "en-US": "Public holidays" }, "requires": ["holiday-calendars"] }
  ]
}
```

- `requires` (same shape, without `checked`) is installed with the app, and the install is refused
  when it cannot be had. `suggests` is offered, ticked when `checked`.
- A `features` entry may only require an add-on the app requires or suggests. A page with
  `"feature": "holidays"` stays hidden until that add-on is there.
- `reason` and `label` are keyed by language and must include `en-US`. `range` is a semver range.

Reference: [Add-ons](/reference/manifest/#add-ons), [Build on an add-on](/guides/building-on-an-add-on/).

## Stock from the Inventory add-on

Stock is kept by the Inventory add-on (`inventory`). The app builds no stock table: a table of
its own links to an item and posts into the add-on's ledger. Three part files change.

```json title="manifest/tables/job_parts.json"
{
  "ref": "job_parts",
  "label": { "en-US": "Part used" }, "labelPlural": { "en-US": "Parts used" },
  "columns": [
    { "ref": "id", "type": "int", "role": "pk" },
    { "ref": "job_id", "type": "fk", "references": "jobs" },
    { "ref": "item_id", "type": "int", "nullable": true,
      "rules": { "addOnLink": { "addOn": "inventory", "table": "items" } } },
    { "ref": "qty", "type": "decimal", "scale": 3 }
  ],
  "postings": [
    { "id": "stock",
      "into": { "addOn": "inventory", "ledger": "stock", "action": "use-item" },
      "via": "job_id",
      "post": { "on": { "column": "status", "in": ["done"] } },
      "reverse": { "on": { "column": "status", "from": ["done"], "in": ["open", "waiting"] } },
      "map": { "item": "item_id", "quantity": "qty" } }
  ]
}
```

```json title="manifest/add-ons.json"
{ "requires": [{ "key": "inventory", "range": ">=1.0.8", "reason": { "en-US": "Parts come out of stock." } }] }
```

- `manifest/roles.json`: the role that picks a part gets
  `"tables": [{ "addOn": "inventory", "table": "items", "actions": ["read"] }]`.
- `manifest/app.json`: `minAdminiumVersion` is `0.3.18` or later.
- `via` is the link to the job; `status` in `post` and `reverse` is then the job's column.

**Check** refuses: an add-on in `into` that `add-ons.json` does not name; a `map` or `via` column
the table lacks; a rule with neither `post` nor `reserve`. With the add-on in sight it also
refuses an input the action has not, and a needed input left unmapped.

In Adminium Designer the tool `post_to_ledger` writes all of this. By hand, copy the action's
input names from the add-on's manifest:
[An add-on that keeps its own tables](/guides/building-on-an-add-on/#an-add-on-that-keeps-its-own-tables).

## Discounts, codes and gift cards from the Offers add-on

Offers, discount codes, vouchers and gift cards are kept by the Offers add-on (`offers`). The app
builds no code or card table: its own order gets a few columns and one rule, `adjust`, and Adminium
asks the add-on the price inside every save.

```json title="manifest/tables/orders.json (the part that is new)"
{
  "adjust": {
    "by": { "addOn": "offers" },
    "lines": [{ "table": "order_lines", "via": "order_id", "price": "amount",
                "discount": "discount", "what": [{ "column": "item_id", "as": "item" }] }],
    "order": { "discount": "discount" },
    "codes": { "table": "order_codes", "via": "order_id", "typed": "typed",
               "code": "code_id", "voucher": "voucher_id", "removed": "removed_at" },
    "uses": "uses"
  },
  "postings": [
    { "id": "uses", "into": { "addOn": "offers", "ledger": "value", "action": "redeem" },
      "post": { "on": { "to": ["paid"] } },
      "reverse": { "on": { "to": ["cancelled"], "from": ["paid"] } }, "map": {} }
  ]
}
```

- The order needs `subtotal`, `discount` and `net`; each line an `amount` and a `discount`; and
  `order_codes` is a table of the app: the link to the order, `typed`, and two links into
  `offers.codes` and `offers.vouchers`. Adminium writes every `discount` and both links.
- `manifest/add-ons.json` requires `offers`; `manifest/app.json`: `minAdminiumVersion` is `0.3.19`
  or later.
- A payment a gift card makes, and a line that sells a card or a voucher, are a `postings` rule
  each on the app's own payments and lines.

Nothing says `builtOn`: the four shapes (`discountable@1`, `card-payment@1`, `card-sale@1`,
`voucher-sale@1`) are added to tables the app already has. In Adminium Designer the tool
`build_on_shape` writes all of it, given the app's table for each part. By hand:
[Discounts, codes and gift cards on an order](/guides/building-on-an-add-on/#discounts-codes-and-gift-cards-on-an-order).

## Values Adminium fills in

A column's `rules` ask Adminium to keep something true of it. In `jobs` above, `number` is the
next number in a series and `done_at` is written when the status becomes `done`.

| Rule | What it does |
|---|---|
| `options` | The allowed values, from an option list or written inline. |
| `enumLabels` | Words and badge tones for an enum's values. |
| `required` | A value is required on every write. |
| `requiredWhen` | Required only while another column holds one of some values. |
| `validation` | A format (`email`, `url`, `phone`), a `min`/`max`, a `minLength`/`maxLength`. |
| `normalize` | How text is kept: `trim`, `email` (trimmed, lower case) or `code`. |
| `copy` | Takes a value from the linked row (`via` a foreign key, `from` its column). |
| `default` | Fills an empty column on create from the connection's currency or a setting. |
| `sequence` | The next number in a running series; `gapless` for one with no gaps. |
| `format` | Text written from a gapless number: a prefix and padded digits (`INV-0042`). |
| `code` | A short random code, unique in the column. |
| `formula` | A number worked out from the row's other columns. |
| `rollup` | A total or a count over child rows, kept up to date. |
| `stamp` | A value written when something happens: the moment, who did it, a deadline. |
| `lookup` | A foreign key filled from a code a person types into another column. |
| `band` | A foreign key filled with the band a number falls in: a quantity's price break, a weight's delivery band. |
| `perNight` | A price worked out night by night. |
| `notAfter`, `notBefore` | A date kept on one side of today, or of another date. |
| `linkable` | A foreign key that names only a row meeting some conditions (a price still offered), or holding what the row written holds (a contact of the deal's company). |
| `file` | Files a person uploads for the column: their kinds, their size, how many. |
| `venueLocal` | A time given with no zone is read in the venue's time zone. |
| `personal`, `secret` | Whether the column is personal data, or a secret no reply carries. |
| `retryKey` | The column a staff create keeps its retry key in. |

- One rule decides a column's value. `copy`, `default`, `sequence`, `format`, `code`, `formula`,
  `rollup`, `stamp`, `lookup`, `band` and `perNight` cannot be combined, except a `copy` with a
  `default` behind it.
- A column Adminium fills cannot be `writable` in `access.json`, and a primary key takes neither
  `sequence` nor `code`.
- Every name a rule uses must be a column or table of the manifest, of the right type.

Some of these have a guide of their own:

- [Prices by quantity, sheets and weight](/guides/apps/quantity-prices/): `band`, `copy` and a
  `formula` that rounds up (from 0.3.43).
- [Ready-by dates in working days](/guides/apps/working-days/): a `stamp` that counts working days,
  with the shop's week, cut-off and closures (from 0.3.43).
- [Pictures on public pages](/guides/apps/public-pictures/) and
  [Models, fonts and SVG pieces](/guides/apps/public-assets/): a `file` column every visitor's
  browser loads.
- [Guests' uploads](/guides/apps/guest-uploads/): a `file` column a customer uploads into from the
  app's public pages (from 0.3.43).
- [Filters, search and sort on public lists](/guides/apps/shopper-lists/): what a shopper may
  filter, search, sort and count on a list anyone reads, and filter through another list (from
  0.3.68), and what a signed-in member may on theirs (from 0.4.14).
- [Customer reviews](/guides/apps/reviews/): a `review` word on the table of the rows customers review,
  kept by an add-on, with totals Adminium keeps (from 0.3.68).
- [Quizzes](/guides/apps/quizzes/): a `quiz` word on an attempts table, a key Adminium keeps, goes
  started, timed, scored and revealed by the quiz door, and grading by a listing that says who grades
  (from 0.4.0-rc.16).

Reference: [Column rules](/reference/manifest/#column-rules).

## Things a manifest cannot do

- **No server code.** An app package is a manifest, sample data and browser screens. Nothing in it
  runs on the server. A project's hooks and actions stay in the project and are not packed.
- **No card is charged by the app.** `payments` in `capabilities` is a label on the app's card
  and does nothing else. A table the app's `payments.payables` names is paid on Adminium's own pay
  page, once someone who manages payments switches the app on (see
  [`payments`](/reference/manifest/#payments)); everything else is recorded as a row staff enter.
- **Not an empty app.** A manifest needs at least one table, one page and one `frontends` entry.
  An app with no screens of its own still declares one, of kind `none`:

```json
"frontends": [{ "side": "staff", "kind": "none" }]
```

Reference: [Frontends](/reference/manifest/#frontends), [Validation](/reference/manifest/#validation).
