---
title: Manifest spec
description: The manifest.json every app and add-on package carries — identity, tables, column rules, formulas, states, bookings, pages, frontends, roles, settings, add-ons, documents, emails, public access and sample data, field by field.
---

A **manifest** is the `manifest.json` at the root of an app or add-on package. It tells Adminium
what the package is, which tables it needs in the operator's database, and what it adds on top of
them: pages in the sidebar, roles, settings, frontends, the add-ons it needs, documents, emails,
public endpoints and sample data. Adminium validates it before anything is installed, and builds
the install plan from it.

In a [project folder](/projects/apps/) the same manifest may be written as a `manifest/` folder of
part files, one per table, per page and per block. Adminium composes them into this one document,
so everything below applies unchanged; only where each field is written differs.

This page describes version 1 of the format, which is what Adminium 0.3 reads. For what an operator
sees when they install a package, see [Installing apps](/self-hosting/installing-apps/) and
[Installing add-ons](/self-hosting/installing-add-ons/).

There are two kinds of manifest:

- An **app** (`"kind": "app"`) is a whole product: its own tables, its own pages and its own
  staff and customer screens, served at `/apps/<key>/<side>/`. Most of this page is about apps.
- An **add-on** (`"kind": "add-on"`) extends an app or the dashboard with code that runs inside
  Adminium. It shares the identity and table blocks and adds an `addOn` block. See
  [Add-on manifests](#add-on-manifests).

## A small app manifest

```json
{
  "manifestVersion": 1,
  "kind": "app",
  "key": "visits",
  "name": "Visits",
  "version": "1.0.0",
  "publisher": { "id": "adminium", "name": "Adminium" },
  "license": "MIT",
  "description": { "key": "mft.visits.desc", "fallback": "Book and track client visits." },
  "categories": ["operations"],
  "compatibility": { "minAdminiumVersion": "0.3.27" },
  "requiredSchema": {
    "prefixed": true,
    "tables": [
      {
        "ref": "visits",
        "label": { "en-US": "Visit", "de-DE": "Besuch" },
        "labelPlural": { "en-US": "Visits", "de-DE": "Besuche" },
        "keyField": "client",
        "columns": [
          { "ref": "id", "type": "int", "role": "pk" },
          { "ref": "client", "type": "text", "maxLength": 80 },
          { "ref": "starts_at", "type": "timestamptz" },
          { "ref": "status", "type": "enum", "enum": ["booked", "done", "cancelled"], "default": "booked" }
        ]
      }
    ]
  },
  "pages": [
    {
      "ref": "visits-calendar",
      "template": "page-calendar",
      "title": { "key": "mft.visits.page.calendar", "fallback": "Calendar" },
      "nav": { "group": "records", "icon": "calendar-days", "order": 1 },
      "bindings": { "rows": "visits" }
    }
  ],
  "frontends": [{ "side": "staff", "kind": "spa", "entry": "index.html" }]
}
```

## Conventions

Several shapes recur throughout the format.

| Shape | Rule |
|---|---|
| **i18n message** | `{ "key": "...", "fallback": "..." }`. `key` is a catalogue key (1–120 characters); `fallback` is the English text shown when the key is not in the catalogue (1–400 characters). Both are required and nothing else is allowed. |
| **Label** | Either a plain string (1–256 characters), or an object keyed by BCP 47 tag, such as `{ "en-US": "Category", "de-DE": "Kategorie" }`. A keyed label must include `en-US`, which every reader falls back to. Each value is 1–120 characters. |
| **snake_case ref** | `^[a-z][a-z0-9_]*$`. Used for table refs, column refs and setting keys. |
| **kebab-case key** | `^[a-z][a-z0-9-]*$`. Used for page refs, role keys, nav group keys and option list names. |
| **Version** | Strict semver: `major.minor.patch`, with an optional pre-release and build part (`1.2.0`, `0.3.0-rc.4`). |

Every object in a manifest is **strict**: a field this page does not list is an error, not
something Adminium ignores. See [Validation](#validation).

## Identity

| Field | Required | Rule |
|---|---|---|
| `manifestVersion` | yes | Always `1`. |
| `kind` | no | `"app"` or `"add-on"`. A manifest with no `kind` is read as an app. |
| `key` | yes | `^[a-z][a-z0-9-]{1,79}$`, so 2–80 characters. Apps and add-ons share one key namespace. `apps`, `add-on`, `add-ons`, `dashboard`, `demo`, `index` and `search` are reserved. |
| `name` | yes | Display name, 1–80 characters. |
| `version` | yes | Strict semver. |
| `publisher` | yes | `{ id, name, url? }`. `id` matches `^[a-z][a-z0-9-]{1,39}$`, `name` is 1–80 characters, `url` is an optional URL of up to 200 characters. |
| `license` | yes | An SPDX identifier for the package's own code, 1–80 characters. It is informational. |
| `description` | yes | An i18n message, shown on the app's card. |
| `categories` | yes | At least one. For an app: `commerce`, `hospitality`, `operations`, `crm`, `internal-tools`. Add-ons have their own list; see [Add-on manifests](#add-on-manifests). |
| `capabilities` | no | What the package uses; see [Capabilities](#capabilities). |
| `provenance` | no | A self-made app's only: where and when the file was saved. See [`provenance`](#provenance). Needs Adminium 0.3.49. |
| `icon` | no | A self-made app's only: a Lucide icon name in kebab case (`coffee`, `shopping-bag`), at most 60 characters. See [`icon`](#icon). Needs Adminium 0.3.49. |
| `remix` | no | The site template an app was made from: its credit. See [`remix`](#remix). Needs Adminium 0.3.95. |

:::caution[Two publishers only]
Adminium accepts `"publisher": { "id": "adminium", … }`, and for an app, `"id": "local"`: an app
made on the install it runs on, which installs from a file and never from a catalogue. See
[An app in your project](/projects/apps/#an-app-you-made-yourself). A manifest from any other
publisher is refused at validation, and an add-on can never be `local`.
:::

## Compatibility

```json
"compatibility": {
  "minAdminiumVersion": "0.3.27",
  "engines": ["postgres", "mysql", "sqlite"],
  "requires": ["realtime"]
}
```

| Field | Required | Rule |
|---|---|---|
| `minAdminiumVersion` | yes | The oldest Adminium the package runs on. An install on an older server is refused. |
| `maxAdminiumVersion` | no | An exclusive upper bound. It must be greater than `minAdminiumVersion`. The installer does not enforce it in this release. |
| `engines` | no | The databases the package's tables work on: `postgres`, `mysql`, `sqlite`. At least one when present. Informational in this release. |
| `requires` | no | Capabilities the package cannot run without, from the same list as `capabilities`. Informational in this release. |
| `updatesFrom` | no | The installed versions this release can update in place, as a semver range (`>=0.2.0`, `^0.2.0`, `>=0.2.0 <1.0.0`, `^1.0.0 \|\| >=2.0.0`), up to 120 characters. Absent means any older version. |

Use `updatesFrom` when a release changes its tables in a way an update cannot carry. An install
outside the range is not offered the update, and an update or upload of it is refused with a
message telling the operator to uninstall the old version first. That is better than an update
that fails half-way.

Versions are compared as semver orders them: a release candidate comes before its release, and
`rc.5` before `rc.6`. So `"minAdminiumVersion": "0.4.0-rc.5"` is met by `0.4.0-rc.5`, `0.4.0-rc.6`
and `0.4.0`, and refused by `0.4.0-rc.4` (from Adminium 0.4.0-rc.5; an older server ignores the
tail and reads it as `0.4.0`). A range's upper bound that is a release (`<0.4.0`, `^0.3.0`) keeps
out that release's candidates too.

When a package starts using a field that an older Adminium does not know, raise
`minAdminiumVersion` to the release that reads it. An older server then tells the operator to
upgrade instead of reporting the manifest as invalid.

## Capabilities

`capabilities` (and `compatibility.requires`) take values from one closed list:

| Value | Meaning |
|---|---|
| `hosted-only` | Only runs on a hosted Adminium. Cannot be combined with `offline-required`. |
| `offline-required` | Must keep working with no network. Cannot be combined with `hosted-only`. |
| `receipt-printer` | Prints receipts. |
| `barcode-scanner` | Reads barcodes. |
| `payments` | Takes payments. |
| `file-storage` | Stores files. |
| `email-delivery` | Sends email. |
| `realtime` | Uses live updates. |
| `outbound-http` | An add-on's server code calls a third-party API. Needs `addOn.network.allow`. |
| `oauth-connect` | Adminium runs an OAuth 2.0 flow for an add-on. Needed by `addOn.connect.kind: "oauth2"`. |

The storefront shows an app's capabilities on its card.

## requiredSchema

`requiredSchema` lists the tables the package needs. Apps must declare it; for add-ons it is
optional. At install Adminium compares it with the operator's database and shows a plan: which
tables it will create, which existing tables it will reuse, and what it needs from the operator
first. Nothing is created until the operator confirms.

```json
"requiredSchema": {
  "prefixed": true,
  "tables": [ … ]
}
```

| Field | Required | Rule |
|---|---|---|
| `tables` | yes | At least one table. Table refs must be unique. |
| `prefixed` | no | `true`, or leave it out. Apps only. |

### Table names and `prefixed`

Without `prefixed`, each table is created under its `ref` exactly (`visits`).

With `"prefixed": true`, Adminium names each table `<key>_<ref>`, with any `-` in the key written
as `_`: the `visits` table of an app keyed `visits` becomes `visits_visits`, and the `tickets`
table of `pos` becomes `pos_tickets`. The full name must fit in 63 characters. The app reads the
real names at runtime from its `surface-config.json` (a `tables` map from each ref to its real
name), so its code never hard-codes the prefix. Pages, rules, roles and public endpoints in the
manifest always use the short refs; Adminium maps them. The staff side's config also carries
`sharedTables`: each of the app's tables another installed app uses too (a menu shared with the
till), with those apps' keys, so a screen can say that a change there reaches the other app.

Prefixing is opt-in because an app built before it existed hard-codes its table names. New apps
should use it. No table may end up in Adminium's own `adminium_` namespace.

### What the plan does with each table

Every table in `requiredSchema` falls into one of four cases:

| Case | When | Default action |
|---|---|---|
| New | Nothing with that name exists. | Create it. |
| This app's own | An earlier install of the same app recorded it. | Reuse it. |
| Shared | Another installed app recorded it under the same [`shape`](#tables). | Share it. |
| Taken | It exists and no install records it as this app's. | The operator chooses before installing. |

For a taken table the operator can **reuse** it (offered only when the table has no required
column that the app would never fill), **rename the existing table** out of the way (to
`<name>_old` unless they choose a name), or give the whole app **a different prefix**, which
applies to every table at once and is meaningful for a prefixed app.

A reused or shared table may need changes first. The plan offers only changes that cannot lose
data: adding a missing column (created nullable), widening a type (a longer `varchar`, `varchar` to
`text`, `int` to `bigint`), making an integer key number itself, adding enum values, and giving a
column declared `fk` the foreign key it lacks (a column first made a plain `int`: the check names
rows that point at nothing, `LINK_ORPHANS`, and nothing changes until they are put right). A missing
`id`, `fk` or `blob` column cannot be added to an existing table, and a column whose type cannot
hold the app's values is refused by name.

A column an update adds starts empty on the rows already there, or holds the manifest's fixed
`default`, except a column Adminium works out: a [`copy`](#copies-that-follow) of the linked row, a
[`formula`](#formulas), a [`rollup`](#totals-and-balances) and its `balance`. The update works
each of those out for every row already there, as the next save of the row would: a quote's copy
of its deal's state, a line's amount, a deal's total. So does a column the new version derives
another way than the one before (a changed formula), and every derived column that reads one of
them, each after what it reads (the total after the line amounts it adds up). It reads the rule as
it stands on the connection (the operator's own, where they keep one); a copy that only fills a
blank (`mode` `default`) fills only the rows still blank. It runs in one transaction of the
database, before the new version is recorded: a failure stops the update (`APP_UPDATE_INCOMPLETE`,
stage `derived-columns`), the running version stays, and updating again finishes it. Applying an
app from its project folder fills them the same way. Needs Adminium 0.3.35.

A total may go by a column the same update adds (`where`, `capUnless`) if that column has a fixed
`default` or is one Adminium works out: then every row already there has a value in it. Needs
Adminium 0.4.25. Where rows there would have none, they could drop out of the total unseen, so the
check refuses the update with `TOTAL_ON_EMPTY`, before anything is changed.

Such a column is never empty from then on, as on a table made with it: a save that would leave it
empty is refused `422` with `required`, on the column itself or, where Adminium works it out, on the
empty columns it is worked out from (for a `copy`, the link it is read through). If a row already there leaves Adminium nothing to work out, the
update stops at `derived-columns` and says which column. A copy that follows (`follow`) a column that
may be empty, and a formula over a total, do not count as worked out here.

A foreign key's target must be one of the package's own tables or a table that already exists in
the database.

### Tables

| Field | Required | Rule |
|---|---|---|
| `ref` | yes | snake_case. The table's short name. |
| `columns` | yes | At least one. Column refs must be unique within the table. |
| `label` | no | A [label](#conventions) for one row ("Category"): form titles, buttons, empty states, link fields. Without it Adminium names the table from its real name. |
| `labelPlural` | no | A label for the table ("Categories"). Needs `label`. |
| `keyField` | no | The column that names a row wherever another table links to it (a category's `name`, an order's `number`). Must be one of the table's columns. A key field that is no name a person reads (an e-mail address, a phone number, a personal or secret column, the last digits of a card, anything of four characters or fewer) names nothing: the link is named by the column Adminium would pick without it. |
| `shape` | no | `<name>@<version>`, such as `menu@1`. Two apps that declare the same shape on a table can use one table between them. See [Shared tables](#shared-tables). |
| `builtOn` | no | `<add-on key>/<shape name>@<version>`, such as `invoices/invoice@1`: the table is built on a shape an add-on defines. Needs `part`. See [Tables built on an add-on's shape](#tables-built-on-an-add-ons-shape). A table has `shape` or `builtOn`, not both. |
| `part` | with `builtOn` | snake_case: which part of the shape the table is (`document`, `lines`, `payments`). Only a table with `builtOn` has one. |
| `capacity` | no | A limit on how much of a pool the table's rows may take (a time slot, a ticket type, a room type's nights), or a list of up to three; see [Capacity](#capacity). |
| `booking` | no | Rows that book a person's time, never overlapping; see [Booking](#booking). A table has `capacity` or `booking`, not both. |
| `connectedAccounts` | no | Each row may connect its own outside account (a team member's calendar) through the add-ons it names: `{ "from", "address"?, "name"?, "active"? }`. `from` lists add-ons the app requires or suggests, `address` is the column a connect link is sent to, `name` the column naming the person, and `active` a bool whose row, switched off, has its connection ended. A role's `accounts:@:connect`, `send-link` and `disconnect` grants name who may act. Needs Adminium 0.3.71. |
| `occupies` | no | Rows that take a resource for a time (a room for an hour, a van for a day), never overlapping; see [A resource and a time](#a-resource-and-a-time). A table has one of `capacity`, `booking` and `occupies`. Needs Adminium 0.3.28. |
| `timetable` | no | Dated rows Adminium makes from a weekly timetable and keeps in step with it (the classes of a studio); see [A weekly timetable](#a-weekly-timetable). |
| `fromTemplate` | no | A new row made from a template gets the template's own rows (a trip its days, parts and rooms), one list or up to four; see [A row made from a template](#a-row-made-from-a-template). An app's only. Needs Adminium 0.3.80; several lists need 0.4.29. |
| `book` | no | Places in a class (a course, a tour), booked by what a person holds: a membership, a pack, a price of its own, or nothing; see [A place booked by what a person holds](#a-place-booked-by-what-a-person-holds). Needs Adminium 0.4.9. |
| `access` | no | `"named"`: only a role that names the table reaches it, never one that may use every table. See [Whose a row is](#whose-a-row-is). On an add-on's table needs Adminium 0.4.17. |
| `states` | no | The states a row moves through, what is locked in each, and the child tables tied to them; see [States](#states). |
| `unique` | no | 1–8 sets of 2–4 columns no two rows may hold the same values in together; see [Columns unique together](#columns-unique-together). |
| `module` | no | The [part](#parts) of the app the table belongs to. Needs Adminium 0.3.28. |
| `removal` | no | `{ "reason"?: true \| "required", "history"?: true }`: a removal of a row takes a reason, and the removed row stays readable through a row it linked to; see [Removed rows](#removed-rows). Needs Adminium 0.3.35. |
| `history` | no | `"named"`: when, how and by whom a row was changed is told only to a role that holds `history` on the table; see [Who reads a row's history](#who-reads-a-rows-history). Absent, whoever reads a row reads its history. Needs Adminium 0.4.17. |
| `keep` | no | `{ "law": "tax" \| "health" \| "contract" \| "safety" \| "working-time" }`: the law makes the business keep the table's rows; see [Kept by law](#kept-by-law). Needs Adminium 0.3.38. |
| `holders` | no | An add-on's own table only: who holds a row that is worth something (a pack, a gift card), and when it stops being worth anything, so that "delete my details" and an erasure know what to keep and for how long. See [Rows a person holds](/guides/add-ons-with-tables/#rows-a-person-holds). Needs Adminium 0.3.71. |
| `exclude` | no | `true`: the table is left out of Adminium. No list, form or link shows it, and no page may be bound to it. Installed as the table's exclude mark, which the operator may change. Needs Adminium 0.3.49. |
| `existingCustomers` | no | `true`, on a table listed in [`people`](#people): the source let existing customers get marketing mail. An install never switches it on; it says so, for someone who sends campaigns to tick. Needs Adminium 0.3.49. |
| `switchedOff` | no | `{ "postings"?: [1–6 posting ids], "adjust"?: true }`: the table's [postings](#postings) and its [price rule](#a-price-an-add-on-lowers), installed but kept switched off. Each posting must be one of the table's own, and `adjust` needs the table's `adjust`. Needs Adminium 0.3.49. |
| `name` | no | A self-made app's only: the table's real name, when it is not the ref (`Order Lines`). See [A table's real name and schema](#a-tables-real-name-and-schema). Needs Adminium 0.3.49. |
| `schema` | no | A self-made app's only: the Postgres schema the table is in (`sales`). Needs Adminium 0.3.49. |
| `retired` | no | An app's only: 1–8 columns the app no longer declares and the table still keeps, each `{ "column", "link"? }`. The update that retires one makes it optional and, with `link`, turns its values into links; see [Retired columns](#retired-columns). |

`label`, `labelPlural`, `keyField` and every column `label` are installed as the operator's own
labels would be. The operator can rename anything; a name they changed is theirs, and a later
version of the app does not overwrite it.

### Columns

```json
{ "ref": "status", "type": "enum", "enum": ["open", "paid", "void"], "default": "open",
  "label": { "en-US": "Status", "de-DE": "Status" } }
```

| Field | Required | Rule |
|---|---|---|
| `ref` | yes | snake_case; in a self-made app, the column's own name may be kept (`orderDate`, `Order Total`): see [Columns under their own names](#columns-under-their-own-names). |
| `type` | yes | One of the [column types](#column-types). |
| `nullable` | no | `true` makes the column nullable. **Columns are `NOT NULL` unless you say otherwise.** A primary key is never nullable. |
| `role` | no | `pk` (primary key), `created_at` or `updated_at`. A `timestamptz` or `date` column whose role is `created_at` is filled with the moment its row is made, and one whose role is `updated_at` with the moment of every change too, whatever the column is called, through every door: the desk, a guest's create, a change through a link. In a table that gives a role, another column whose name alone would say the same moment (an `updated_at` beside a `changed_on` with the role) is left as written. A table with no roles is stamped by its columns' names (`created_at`, `updated_at`). A column whose own rules fill it (`default`, `stamp`, `formula`, `copy`) keeps them. Read by Adminium 0.3.43 and later; an older release stamps by name only. |
| `semantic` | no | A hint for widgets: `name`, `money`, `image`, `email`, `avatar`, `geo-lat`, `geo-lng`. `money` (like a `money` column, or `"scale": "currency"`) makes the column money wherever Adminium draws it, whatever it is called: a board's totals and card, a chart's **Show data** table, a list. Read by Adminium 0.3.28 and later; an older release takes it as a hint only. |
| `enum` | for `enum` | The allowed values, at least one. |
| `references` | for `fk` | The `ref` of the table this foreign key points at. That table must declare exactly one `pk` column; the foreign key takes its type. A name the manifest does not declare is a table the database already has (a shop's own `customers`, with a one-column primary key): the app then installs only on a database with that table, the check warns about it, and anywhere else the install is refused (`UNRESOLVED_REFERENCE`). Adminium's own `adminium_*` tables can never be linked to (`RESERVED_TABLE`). |
| `maxLength` | no | `text` only: creates `varchar(n)` instead of unbounded text. 1–1000. Leave it out for long text (notes, a description): text with no `maxLength` has no limit. |
| `scale` | no | `decimal` and `money` only: the places kept after the point. See [Decimal places](#decimal-places). |
| `precision` | no | `decimal` and `money` only: the digits kept in all, 1–65, beside `scale` (`decimal(10,2)` is `"precision": 10, "scale": 2`). At least the places after the point (4 when `scale` gives none). Without it a decimal is made with 19. Needs Adminium 0.3.49. |
| `hidden` | no | `true` keeps the column off forms and lists; `false` shows it again. A page that names the column in its `columns` or its designed form shows it, and a form asks for one a new row cannot do without. It is no limit on who may read the column: for that, see `secret` and a role's `limits`. Pages made before Adminium 0.4.25 list it until the app's next update. Installed as the column's hidden mark, which the operator may change. Needs Adminium 0.3.49. |
| `yesNo` | no | `true`, on an `int` column: it holds a yes or a no (a `smallint` flag), and is read, written and shown as one on every engine. A `bool` column is one already. Needs Adminium 0.3.49. |
| `relation` | no | On an `fk` column: `{ "label"?, "remove"?: true, "constraint"?: false }`, at least one of them. `label` (1–120 characters) is the link's own name. `remove` keeps the foreign key in the database but Adminium does not show the link. `"constraint": false` makes no foreign key: Adminium shows and follows the link itself, as for a link a person adds in Admin. Needs Adminium 0.3.49. |
| `default` | no | The value the database fills when an insert leaves the column out. See [Defaults](#defaults). |
| `unique` | no | `true`: no two rows may hold the same value. Empty values do not count, so many rows may leave it empty. Not on the primary key, a `json` or a `blob` column; a `text` column needs `maxLength`, because MySQL cannot index unbounded text. |
| `index` | no | `true`: a plain index on a foreign key a [limit](#capacity) or a [total](#totals-and-balances) counts by, so the count reads the rows it needs and not the whole table. Only on such a foreign key, and never on one that is `unique` already. From Adminium 0.4.17 on, a total's foreign key gets its index without being told, so it is needed only for a limit or for an older Adminium. |
| `label` | no | A [label](#conventions) for the column: a form field, a list heading. |
| `rules` | no | Rules Adminium keeps on the column; see [Column rules](#column-rules). |

A `NOT NULL` column with no default refuses every insert that leaves it out, which includes every
record added from a form that does not show it. Give such columns a `default`, or make them
`nullable`.

`unique` becomes a unique constraint named `uq_<table>_<column>`, where `<table>` is the real
table name (`uq_clinic_patients_email`). It is made when Adminium creates the table, and by an
update that adds the column or finds it without one (on SQLite, a unique index of the same name).
Before adding it to a column that already has rows, the update's check makes sure no two rows hold
the same value, and names the column if they do; nothing changes until they differ. A code column
and a number without gaps are unique the same way, a number counted per parent row together with
its parent. On MySQL a unique text column holds at most 768 characters (`maxLength`): MySQL
indexes no longer key, so a longer one is refused on the check, at install and on update.

#### Columns unique together

A table's `unique` lists sets of columns that are unique together: one waitlist entry per show per
address, one check-in per ticket per day.

```json
{ "ref": "check_ins", "columns": [ … ],
  "unique": [["ticket_id", "day"]] }
```

Each set names 2–4 of the table's columns, each once; a table has up to 8 sets, and no set twice.
A row with any of the set's columns empty never collides. The columns must be ones an index can
hold: not `json` or `blob`, and a `text` column with `maxLength` (a `code` column counts). A set
that a number counted per parent already keeps unique (a `gapless` sequence with a `scope`, and
its scope) is refused as said twice, and so is a set on a table [built on an add-on's
shape](#tables-built-on-an-add-ons-shape), whose own writes could break it.

A set becomes a unique constraint when Adminium creates the table (a unique index on SQLite), and
an update that adds a set to a table that already has rows first checks that no two rows repeat
it: the check names the table and columns (`UNIQUE_DUPLICATES`), and nothing changes until they
differ. A write that would repeat a set is refused `409` `UNIQUE_VIOLATION`, with
`details.columns` naming the set. A plain [`index`](#columns) is added the same way, at install or
by an update.

#### Column types

| Type | Created as |
|---|---|
| `id` | A string key (`varchar(36)`, text on SQLite). With `role: "pk"`, Adminium makes it: every create that sends no key gets a new uuid, on every engine. |
| `int`, `bigint` | Integer. With `role: "pk"`, the key numbers itself (an identity or auto-increment column); an explicit value is still accepted. |
| `text` | `text`, or `varchar(maxLength)`. A column with a `code` rule is exactly as wide as its codes. |
| `decimal`, `money` | Decimal. |
| `float` | Floating point. |
| `bool` | Boolean. |
| `enum` | A `varchar(32)` (or `varchar(64)` when a value is longer than 32 characters) with a check that limits it to the `enum` values. |
| `json` | JSON. |
| `date` | Date. |
| `time` | A time of day: `time` on Postgres and MySQL, text on SQLite. Needs Adminium 0.3.49. |
| `timestamptz` | Timestamp with time zone. |
| `uuid` | UUID (text on SQLite, `char(36)` on MySQL). With `role: "pk"`, every create that sends no key gets a new uuid. |
| `fk` | A foreign key, typed like its target's primary key. |
| `blob` | Binary. |

#### Defaults

A default must mean the same thing on Postgres, MySQL and SQLite, so only these are accepted:

- `timestamptz`: only the string `"now"`.
- `text`: a string, and the column needs `maxLength` (MySQL gives unbounded text no default). The
  default must fit in it.
- `enum`: one of its values.
- `int`, `bigint`: a whole number. `decimal`, `money`, `float`: a number.
- `bool`: `true` or `false`.
- `json`, `blob`, `date`, `id`, `uuid`, `fk` and primary keys take no default.

A value that comes from somewhere else when the row is made (the connection's currency, a
setting) is not a database default: use the [`default` rule](#column-rules).

`"now"` is filled by Adminium on every create, through every door, so what the create works out can
read it (a visit's [hours](#hours-between-two-moments) are there from the start). On MySQL the
database is given no default for it at all: an app's `timestamptz` is a `DATETIME` there, kept on
the Adminium server's clock, and the database — whose sessions Adminium keeps in UTC — could only
fill UTC's. A row written to that table outside Adminium, leaving the column out, gets nothing: it
stays empty, or is refused when the column may not be empty. Adminium also fills a MySQL `DATETIME`
whose database default is `CURRENT_TIMESTAMP` (a table made before, or one of your own) on its own
creates, with the server's own time: before, the database filled it with UTC's time, so on a server
not in UTC a row Adminium makes now differs from one another program stamps. On Postgres and SQLite
the database's own default is kept as well.

#### Decimal places

`scale` says how many places a `decimal` or `money` column keeps after the point:

| Value | Places |
|---|---|
| `0`–`4` | That many. |
| `"currency"` | The decimals of the row's own currency: 0 for JPY, 2 for EUR, 3 for KWD. The currency is read from the table's own column named `currency` when the table has one and the row fills it, else from the connection's currency, else 2 places. A value that is not a currency code Adminium knows counts as 2 places. |

```json
{ "ref": "total", "type": "decimal", "scale": "currency", "nullable": true }
```

Every value a write sends to the column is rounded to its scale, half away from zero, without ever
passing through a floating-point number. [Rollup](#totals-and-balances) totals and
[formulas](#formulas) round to it too. With `"currency"`, a document keeps the places of the
currency it was written in, even after the connection's currency changes. A decimal with no
`scale` is made with four places.

### Column rules

`rules` asks Adminium to keep rules on a column. They are written at install as the operator's own
column rules would be. An operator's existing rule on the same column wins, and a rule they later
change or delete is theirs from then on.

| Rule | Shape | What it does |
|---|---|---|
| `options` | `{ "list": "<name>" }` or `{ "values": [{ "value", "label"?, "tone"? }] }` | The allowed values. `list` names one of the app's [option lists](#option-lists), or a built-in list: `builtin:countries`, `builtin:us-states`, `builtin:gender`. Inline `values` take 1–500 entries. An inline value's `label` is a [label](#conventions): a keyed one follows the reader's language in the form's choices, the filters, the list and dashboard cards, falling back to `en-US`. An app's option list keeps its `en-US` words. |
| `enumLabels` | `{ "labels": { "<value>": label }, "tones"?: { "<value>": "<tone>" } }` | Display labels (and badge tones) for an enum's values. Each label is a [label](#conventions): a keyed one follows the reader's language on pages (the list, the record and the form), and on dashboard cards, falling back to `en-US`. A page that sets its own labels or tones for the column keeps them. |
| `required` | `true` | The server requires a value on every write. |
| `requiredWhen` | `{ "column", "in" }` | The server requires a value only while another column of the same row holds one of the values in `in` (1–32): an away event names who is away, an event in the office names nobody. See [Required for some values](#required-for-some-values). |
| `validation` | `{ "format"?, "min"?, "max"?, "minLength"?, "maxLength"?, "not"? }` | `format` is `email`, `url` (at most 2,048 characters) or `phone`. `not` refuses a range of numbers in the app's own words. See [Refusing a range of numbers](#refusing-a-range-of-numbers). |
| `copy` | `{ "via", "from", "mode"?, "follow"? }` | Copies a value from a linked row. `via` is a foreign-key column of this table, `from` a column of the table it points at. With `mode: "default"` (the default) the copy fills only a value the write leaves out; with `"always"` it always wins when it copies (a create, and a change of the link). It is no lock: a change of the copied column alone, by a role that may update the table, is kept until the link next moves; keep such a column from writers by not granting them the update. With `"follow": true` it keeps in step when that row changes later; see [Copies that follow](#copies-that-follow). `via` may itself be a copied column (a ticket's show, copied from its type): that copy runs first, in the same write. A column kept from readers is copied only into one kept the same way: a `secret` into a `secret`, a `personal` column into a `personal` one (or a `secret`), and a shared link's code never. The same holds for a stamp that copies a column of its row, and for a formula's inputs. |
| `default` | `{ "from" }` | A value filled on a create that leaves the column empty, read when the row is made. See [Values from elsewhere](#values-from-elsewhere). |
| `sequence` | `{ "start"?, "gapless"?, "startSetting"?, "scope"? }` | The next number in a running series. Without `gapless`, the column's own counter; `start` is at least 1. With `"gapless": true`, a number with no gaps and none repeated. See [Numbers without gaps](#numbers-without-gaps). |
| `format` | `{ "from", "prefix"?, "prefixSetting"?, "pad"? }` | A `text` column written from a running number of the same row, gapless or not: the prefix, then the digits padded with zeros (`INV-0042`). See [Numbers without gaps](#numbers-without-gaps). |
| `code` | `{ "length", "prefix"?, "renew"?, "hiddenFromStaff"?, "givenByLedger"? }` | A short random code, unique in the column. `renew` makes a new one when the row changes hands; see [Codes that renew](#codes-that-renew). `length` is 4–16; `prefix` is upper case, up to 6 characters plus an optional `-` (`MR-`). A create that leaves it out or empty gets one, a sample row or an import too; a code they bring is kept, but a sample's code for a shared link's `column` is always made anew. A code is no secret by its rule alone: a name that reads like one (`share_token`) keeps it one, unless `secret: false` says otherwise or it is the column a shared link opens a row by, on a table the install made, which staff who read the table see. The public sees a code only where an entry's `select` names it, and a shared link's never. The audit log and the automation logs say `[code]` in its place, and the assistant never reads it. `hiddenFromStaff: true`: a code no desk hands out (an online order's own link) is left out of every staff read, for every role and Super Admin too: rows, exports, live updates and the history. The link still opens its row, and the app's emails still carry it to the row's holder. Such a code is kept as a shared link's code is, whether or not an entry claims by it yet: no column copies it (a `copy`, a stamp's copy, a formula), no total keeps it as the newest child row's value (`rollup.latest`), no `codeLast4` keeps its last four, no posting copies it into a ledger (its `map`, from the row or its parent), and no public entry shows, filters or orders by it. The manifest check refuses each one, and so does the server when somebody saves such a rule on the schema or makes such an API endpoint (`ENDPOINT_SHARE_CODE_READ`). A rule never carries it: a rule's step or e-mail template that names it (`{{record.x}}`, `{{x}}`, `{{was.x}}`, a linked row's `{{link.x}}`) is refused by the validator and when a rule is saved, the column named. `givenByLedger: true`, on a table of an add-on: a row the add-on's own [ledger](#ledgers) adds may bring its code (an older gift card, under the code its holder has always had). It is kept when it is the prefix, then 4 to 16 capital letters and digits, fits the column and no other row has it, and refused otherwise; with none given Adminium makes one. No person's save gains anything by it, and a change never writes a code. |
| `formula` | an expression | A number worked out from the row's other columns on every write. See [Formulas](#formulas). |
| `normalize` | `"trim"`, `"email"` or `"code"` | How a `text` value is kept: `trim` without spaces at either end, `email` trimmed and in lower case, `code` compared as a code (upper case, spaces and dashes left out) when a person types one; see [Typed codes](#typed-codes). On a [`join`](#joined-text) column the joined text is kept that way. |
| `lookup` | `{ "from", "table", "column", "where"?, "scope"? }` | A foreign key filled from a code a person types into another column: a discount code, a presale code. See [Typed codes](#typed-codes). |
| `band` | `{ "table", "min", "max"?, "value", "scope"?, "over"? }` | A foreign key filled with the band a number of the row falls in: a line's quantity among its product's price breaks, an order's weight among the delivery bands. See [Bands](#bands). |
| `addOnLink` | `{ "addOn", "table" }` | A link to a row of a table an add-on keeps: an order line's stock item, a payment's gift card. No foreign key is made, so the app installs whether or not the add-on is there. The add-on is one the manifest names under [`addOns`](#add-ons). While it is not installed, or not connected to this app, the link is inert: a value sent for it is refused (`POSTING_REFUSED`, reason `add-on-unavailable`, or `add-on-off` where an add-on that lowers prices is switched off for the app; with the column) and the rows keep what they named. While it is there, a value must be the key of a row of that table, or the column is refused `not-found`. An empty link is always taken, and an import keeps whatever it names. A `lookup` on the same column may name the same table as `{ "addOn", "table" }`: a typed code then fills the link. A [`default`](#values-from-elsewhere) may fill it from a column of the app's settings row that carries the same `addOnLink` (same add-on, same table, same type), and from nowhere else: `"default": { "from": { "table": "settings", "column": "supplies_place_id" } }`. Such a default never refuses a save: it is left empty while the add-on is not there for the app, and when the row the setting names is gone. It needs `minAdminiumVersion` 0.3.19 or later. |
| `plainText` | `true` or `{ "digits"?, "max"? }` | On a `text` column shown to people who did not write it: a name, the message on a card, a note to the kitchen. Letters, spaces and sentence punctuation only: no web address, no email address, no `@` handle, no path. `true` is a name (no digits, up to 80 characters); an object is a note with up to `digits` digits and `max` characters. It is the column's own rule, so it holds every way of writing the row: a staff save, an import, a guest's entry (which may be stricter still). Refused as `plain-text` on the column. |
| `mentions` | `true` or `{ "about": link }` | On a `text` column people write to each other in (a note, a comment). Its box offers the people who sign in as the writer types `@`, and the text keeps each one named as `@[Name](usr_…)`. A save that names somebody who does not sign in here is refused by the column, with nothing written. After the save each person **newly** named is told who mentioned them and on which record, never what was written; one who cannot open that record gets a notice that names the table only (never the record) and has no link. The record is named only to somebody who can open it, by a column their role shows, and only when the writer can read it too. A mention in a row saved under another record's form tells the people a new row names; a change to such a row tells nobody. A text that already names somebody who has since left can still be edited. `about` is a link of the table: a mention in a comment is about the deal the comment is on, and that is the record the notice names and opens. Not on a [private](#whose-a-row-is) table. Needs `minAdminiumVersion` `0.3.28`. |
| `place` | `true` | On a `json` column: a position on the map, kept as `{ "lat", "lng", "by" }` where `by` is `"town"` or `"exact"`. Every write is read and made alike; a value that is not a position is refused by the column. See [A place and an area](#a-place-and-an-area). Needs Adminium 0.3.28. |
| `area` | `true` | On a `json` column: an area on the map, kept as a GeoJSON `Polygon` or `MultiPolygon`. See [A place and an area](#a-place-and-an-area). Needs Adminium 0.3.28. |
| `customerKey` | `{ "of": "<address column>" }` | On a `text` column of 64 characters that may be empty: a keyed hash of the address in `of`, made by Adminium whenever that address is written and by nobody else (a value sent for it is dropped; a guest's entry may not list it). The same address gives the same key however it is spelled, and another key in another database. It says "the same customer" to whatever counts per customer, without keeping who. An empty address has no key. |
| `secondFactor` | `{ "user": "<staff column>" }` | On a `bool` column with a default, of a table whose `user` column holds a staff member (`rules.staff`): whether that person has a second factor set up, yes or no, kept by Adminium — when the row is made or names another person, and on every row naming them when they set one up or take it off. Never its kind, when it was set, or a recovery state. It is read as any column is, under the reader's grant (the owner and the head who read the staff table). Nobody writes it, an import included: a value that would change it is refused (`422 ADMINIUM_DECIDES`); the value it already holds, sent back by a form, is dropped. A row naming nobody says no. Needs Adminium 0.4.4 (the word `column.secondFactor`). |
| `ledgerOnly` | `true` | On a column of an add-on's table that one of its ledgers writes: only the ledger's own code writes it. See [Ledgers](#ledgers). Needs Adminium 0.4.33. |
| `codeLast4` | `{ "of": "<code column>" }` | On a `text` column that may be empty: the last four characters of the code in `of` (a column with `code`), cut by Adminium whenever that code is made — on a new row, when a collision makes it again, when a change of hands renews it. No writer's value is kept. It is what a list and a receipt show of a gift card; a code another column keeps the last four of is a **money code**, never shown in a list or a form. Never of a shared link's code, nor of a code no staff member reads (`hiddenFromStaff`). From Adminium 0.3.19. |
| `perNight` | `{ "from", "to", "rate", "adjust"? }` | A price worked out night by night: a stay's room total. See [Prices by the night](#prices-by-the-night). |
| `notAfter` | `"today"` or `{ "column", "via"?, "when"?, "strict"?, "days"? }` | A `date` column is never later than today, in the venue's time zone; or the column is never later than another column, read as `notBefore` reads it (a credit's nights end by its stay's `depart`; warm below stale). `days`, on a date: the other date moved by so many days (1–36600), so an end is at most so many days after a start (`"ends_on": { "notAfter": { "column": "starts_on", "days": 365 } }`: a cover lasts a year at most; an empty end stays allowed). A later value is refused (`out-of-range`). |
| `notBefore` | `"now"` or `{ "column", "via"?, "when"?, "strict"?, "days"? }` | The column is never earlier than another column of the same kind: of the same row, or, with `via`, of the row its foreign key `via` points at. A `date` or `timestamptz` against a date (a payment never before its invoice's `issued_on`), a number (`int`, `bigint`, `decimal`, `money`, `float`) against a number, a time of day kept as `text` (`HH:MM`, at least 5 characters) against another (`work_from` before `work_to`, compared as times: `9:30` is before `17:00`). `when`: 1–8 [conditions](#conditions-a-move-waits-for) on the row as the write leaves it; the bound holds only while they are met. `strict`: the two may not be the same — `true`, or 1–8 conditions it is out under (a guest who left early is credited from the day after the arrival, one who never came from the arrival itself). `"now"`, on a `timestamptz`: a new row's moment is not in the past, to the minute (a visit is never booked to start before now); judged on a create only, never on one that brings history (an import, sample data), so a later change may correct a visit that happened. A bound on a column that is no date, `days` and `"now"` need Adminium 0.3.35. |
| `linkable` | `{ "where"?, "same"? }` | On a foreign key: it names only a row of the table it points at that meets 1–8 conditions (`where`, the shape a move's [`linked`](#conditions-a-move-waits-for) takes) — a price-list line still offered — and, with `same`, whose columns hold what this row holds (a visit's contact works for the company of the visit's deal). Judged when a new row names one and when a change moves the link, for every writer. See [Links to some rows](#links-to-some-rows). Needs Adminium 0.3.28. |
| `file` | `{ "accept", "maxBytes", "maxCount"? }` | Files a signed-in person uploads for the column: one in a `text` column, a list of up to `maxCount` (1–20) in a `json` column. It holds Adminium's own file ids, never a link. `accept` names the kinds the column takes, judged by the file's bytes; `maxBytes` (1 KiB–25 MiB) the size of each. A picture loses what a camera writes beside it as it is uploaded. A write may name only a file its writer uploaded and no record holds yet. See [Files in a column](#files-in-a-column). Needs Adminium 0.3.28. |
| `changes` | `[{ "to"?, "from"?, "while"?, "by"?, "notBy"? }]` | When, and by whom, the column may change: to some values only from others, only while another column holds a value, only by the person a staff column of the row (or of a linked row) names, never by the people others name. Judged by the server on every way a row is written but history. See [Who may change a column](#who-may-change-a-column). Needs Adminium 0.3.35. |
| `retryKey` | `true` | The column a staff create keeps its retry key in, as a 43-letter hash, on a table no public entry creates rows of: a desk's payment sent again after a lost reply answers the payment the first one made (see the REST API's `clientKey`). A `text` column, `unique`, nullable, at least 43 long; one a table. |
| `legalVersion` | `true` or `{ "acceptedAt"?, "assumed"? }` | The legal texts a row (an order, a booking) was placed under, from Adminium 0.3.86: a nullable `text` column (at least 30 long), one a table, decided by no other rule. The customer's page writes the version number of the texts it showed (`version` of `GET /public/legal`); Adminium keeps that version's id, and only the install's newest version or the one it replaced less than two hours ago (anything else is `409 LEGAL_VERSION_MOVED`, with the newest number). A customer's create that sends none takes the newest, marked in `assumed`; a staff, rule or import create that names none takes the newest, unstamped. Staff, rules and imports never change it (`409 LEGAL_VERSION_FIXED`); from 0.3.89 a customer's own change may name a newer version, taken as on a create and stamped again, and an older one is `409 LEGAL_VERSION_FIXED`. `acceptedAt` (a nullable `timestamptz`) is stamped with the moment of a customer's write, `assumed` (a nullable `bool`) when no version was sent; both are Adminium's, and no public entry may write them. Every entry that adds the table's rows names `writable`, with this column in it. Send the version only where the install's own config says it takes one (`legal.legalVersion` in `surface-config.json` and `/public/config`): one customer build serves every install of the app. A mail reads the texts as `{{order.legal.terms}}` (see [emailTemplates](#emailtemplates)). |
| `history` | `"audit"` | The column's earlier values are kept for the audit log only, which the install's owner reads (a removed message's text). A row's history (`GET …/{record}/history`), a [removed row's](#removed-rows) history and row, a rule's `{{was.<column>}}` and the row a removal's live frame carries leave the column out, for every reader, the owner included; the audit page keeps it. The value a row holds now is read as any other column is. A rule or a template of the manifest that reads `{{was.<column>}}` of such a column is refused. Not on the key. Needs Adminium 0.3.35. |
| `rollup` | `{ "from", "via", "sum" or "count", "times"?, "percentBy"?, "unlessSet"?, "where"?, "within"?, "balance"?, "cap"? }` | A total over child rows, kept up to date as they change. `from` is the child table, `via` its foreign key back to this table, `sum` the column to add up, or `"count": true` to count the rows instead; see [Totals that count and climb](#totals-that-count-and-climb). `times` multiplies each row (a quantity); a child row with a value in `unlessSet` is left out (a voided line). `within: { "column", "from", "to" }` (Adminium 0.4.1, the word `rollup.within`) keeps only the child rows whose date (or moment) `column` falls between two of this row's own columns, both ends counted — a member's courses of one month, between its first and last day; one kind on both sides; counted again when a child's date moves into or out of the range and when `from` or `to` moves; an empty bound or date counts nothing; never with `balance` or `cap`. See [Totals and balances](#totals-and-balances) for `percentBy`, `where`, `balance` and `cap`. |
| `stamp` | `{ "set", "on", "clearOnBack"?, "strict"?, "notEarlier"? }` | A value Adminium writes when something happens: the moment, who did it, or a deadline. See [Stamps](#stamps). |
| `venueLocal` | `true` | A wall time given with no zone is read in the venue's time zone. |
| `personal` | `true` or `false` | Whether the column is personal data, overriding the guess Adminium makes from the column's name. |
| `secret` | `true` or `false` | Whether the column is a secret no response carries, to anyone, overriding the guess Adminium makes from the column's name (`api_token`, `password_hash`). An entry in [public access](#public-access) that names no `select` leaves a `secret` column out, and a `code` column too. `false` is written only on a table the app's install made: on a table it reuses, a rule that would show a secret or take a personal column's mask off is skipped, the check step says so, and only an operator can show the column, in Admin, as Super Admin. A `secret` the operator set in Admin wins over the app's. On a column of an add-on's shape, only `true`. |

Tones are the dashboard's badge colours: `neutral`, `accent`, `info`, `pos`, `warn` and `danger`.

`copy`, `default`, `sequence`, `format`, `code`, `rollup`, `formula`, `stamp`, `lookup` and
`perNight` are values **Adminium decides**: they are filled on the server, so a browser never
picks a price, a number, a code or a time. So are a rollup's `balance` column, a booking's
late-cancellation [`flag`](#booking) and a [late move's](#late-moves) flag. None of them can be listed as `writable` in [public access](#public-access), and
a primary key cannot take `sequence` or `code`.

One rule decides a column. The one pair allowed is a `copy` with a `default` behind it: the copy
comes first, and the default fills the column when the copy comes back empty (a client's own tax
rate, else the business's). A stamped column takes none of the others.

The [outbox's](#outbox) own columns that Adminium writes (`status`, `sentAt`, `error`,
`skipReason`, `approvedBy`, `effectAt` and `effectError`) take none of these rules, nor `options`,
`validation`, `required`, `requiredWhen`, `notAfter` or `notBefore`: a stamp of who approved a
message would race Adminium for the column, and a rule that refuses a value would refuse what
Adminium writes, so every message the desk makes would be refused, or stuck. Its `to` and
`language`, which Adminium writes when it looks the address up, take none that decide a value, nor
`options`, `required` or `requiredWhen` (a desk leaves `to` empty to have it looked up); a
`validation` of the address a person types is fine. Nor may another column's rule read one of them
where the read could refuse Adminium's write: a note `requiredWhen` the status is `sent`, a `formula`
worked out from `effectAt`, a `notBefore` bound on `sentAt`. The install names the column, and a
Admin save refuses the same rules on an installed outbox's columns.

Every name a rule uses is checked against the manifest: `copy.via` must be a foreign key of the
table, `rollup.via` must point back at this table, and so on. `normalize` is for `text` columns
only.

The rules are kept on every door a row is written through: a form, a bulk edit, an import, an
automation, the public API and an outbox's `onSent` change. `normalize`, `formula` and the
rounding to a `scale` apply on each of them. History keeps what it brings: an import and sample
data are not [stamped](#stamps), not [capped](#totals-and-balances), and not held to a date's
`notAfter` or `notBefore` — today, another date, now (they are held to [`linkable`](#links-to-some-rows)); an undo puts a row back exactly as it was, with no rule at all.
What is no history is judged on an import and on sample data too: a number against a number, a
time of day against another, and an end at most `days` after a start (a file cannot bring in warm
above stale, or a cover of two years). A value refused by `notAfter` or `notBefore` answers `422`
`VALIDATION_FAILED`, the field's code `out-of-range`, on the column and, when the other column is of
the same row, on that one too, so a form shows the pair. A bound is judged when the column is
written, and when the other column, its `via` link or a column its conditions read changes (warm
changed alone is judged against the stale the row holds). A bound on another record's number (`via`:
a refund never above what its payment has left) is looked at before the save, so it doesn't hold for
two saves at the same moment, which both see the number as it was: where that must never happen, use a
`unique` column or a [state](#states). `required` and
`requiredWhen` hold on an import and on sample data too; a value they refuse answers `422`
`VALIDATION_FAILED`, the field's code `required`. On every table, with a rule or without one, text
holding the character U+0000 (anywhere in a JSON value too) is refused the same way, the field's
code `invalid-character`: Postgres cannot store it, and MySQL and SQLite would keep what Postgres
refuses. A number, `bool` or `json` column refuses what is none (`not money`, `12,50`, `maybe`, broken
JSON) with the field's code `invalid`. A number copied with a character nobody sees (a no-break or
thin space, a byte-order mark: what a cell of a sheet often brings along) is refused as
`invalid-character`. SQLite itself would keep such a text; Adminium refuses it there in the columns
your file declares, on the tables an install made, and not in a table of the owner's that your app
only uses. A number is spelled in plain decimals there (`12`, `-0.5`, `1e3`): `0x10` is none (PostgreSQL reads it as 16).

The public API answers a refused value with its one `400` `PUBLIC_WRITE_REFUSED`. When the value
was refused for itself, in a column the entry lets the caller write, `params` names the column and
why: `{ "column": "name", "reason": "too-long" }`, the reason `too-long`, `format`,
`invalid-character`, or on a create `required`. A batch adds the row's `index`. Anything else
names no column: a value already taken or pointing at a row that is not there, a value outside
`options` or a link its [`linkable`](#links-to-some-rows) leaves out, a date out of bounds, and a column only a change leaves empty, since whether it may be
empty can turn on what the stored row holds.

#### Required for some values

`requiredWhen` asks for a column only while another column of the same row holds one of some
values:

```json
{ "ref": "person_id", "type": "fk", "references": "people", "nullable": true,
  "rules": { "requiredWhen": { "column": "kind", "in": ["away", "sick"] } } }
```

The row is judged as the write leaves it, whenever the write changes either column: a create or an
update that leaves `person_id` empty while `kind` is `away` or `sick` is refused, and so is moving
an event whose `person_id` is empty to `away`. A write that changes neither column is not judged —
a column sent back as it is stored, as the record form sends every field, is no change — so a row
stored before the rule can still be edited. Empty means no value, or only spaces. On a create that
leaves `kind` out, `kind` is its database default: a trip that is away unless it says otherwise
asks for a person. The record form marks the field required as soon as the other column holds one
of the values, and asks nothing of an edit that changes neither.

- **As the database compares.** A `bool` column's yes is a yes in any spelling (`true`, `on`, `y`,
  `1`, ` TRUE`), and it is stored as the answer it names on every engine; a word that is no yes and
  no no is refused. On MySQL a plain text column is compared as MySQL compares it, so `AWAY ` is
  `away` there, and asks for a person; Postgres and SQLite keep `Away` apart from `away`.
- **Two writers at once.** An update that moves `kind` to `away` over a person it did not send, or
  empties `person_id` over a `kind` it did not send, asks the database, in the same statement, that
  what it read is still so. Two people changing one event at the same moment cannot together leave
  it away with nobody named: the second is refused as the first would have been.

`column` is another column of the same table, and every value in `in` must fit it (a value of an
enum, a number for a number column, `true` or `false` for a `bool`). The rule's own column must be
`nullable`: one that is never empty is simply `required`. A column cannot take both `required` and
`requiredWhen`, and a column Adminium fills (`copy`, `default`, `sequence`, `format`, `code`,
`rollup`, `formula`) takes no `requiredWhen`, because nobody is asked for it. One exception is a
`copy` that only fills what a write leaves out (`mode: "default"`, without `follow`): the copy runs
first, and the column is asked for only when there was nothing to copy either (an order sent by
email needs an address: its supplier's, or one typed on the order). The other is a `stamp`: it fills
a person's own save, and never a write that brings history. A line of a brought file is judged as it
was sent, before any stamp: a deal brought in as won with no `closed_at` (`closed_at` stamped when
`state` becomes won or lost, and `requiredWhen` `state` is won or lost) is named in the import's
preview, `closed_at` `required`, and not brought in, never dated by the day of the import; one that
brings its date keeps it. Sample data is never stamped, so a sample's won deal carries its date too.
A stamp beside `requiredWhen` needs Adminium 0.3.35.

```json
{ "ref": "subtotal", "type": "money", "default": 0,
  "rules": { "rollup": { "from": "ticket_items", "via": "ticket_id", "sum": "unit_price",
                         "times": "qty", "unlessSet": "voided_at" } } }
```

#### Refusing a range of numbers

`validation.not` refuses the numbers from `from` to `to`, both counted, and says why in the app's own
words:

```json
{ "ref": "tax_rate", "type": "int", "default": 0,
  "rules": { "validation": { "min": 0, "not": { "from": 1, "to": 99, "say": {
    "en-US": "Write 7 % as 700.",
    "de-DE": "7 % wird als 700 geschrieben." } } } } }
```

Here a rate is kept in hundredths of a percent, and 1 to 99 is a rate somebody wrote as a percent. 0
is still a rate. `say` holds 1 to 300 characters a language and always `en-US`; the record form shows
the reader's language, or another of the same first part (`de-AT` reads `de-DE`), or US English.

It is judged on a new row, and on a change where the value changes. A value the row holds already is
no change when it is sent back, as the record form sends every field, so a row stored before the rule
can still be edited. `min` and `max` are judged whenever the value is sent. A form, the data address
and a public entry are refused alike: `422` with `refused-range` and `words`, or
`PUBLIC_WRITE_REFUSED` with `params.reason` and `params.words` for a guest. An import leaves the row
out, and its preview and report name the column and `refused-range`. Only a number column takes it, and its fixed `default` may not lie in the range. Needs Adminium 0.4.25.

#### Links to some rows

`linkable` says that a foreign key names only a row meeting some conditions: a quote line names a
price-list line that is still offered, so a rep cannot price a quote from a retired line the list
no longer gives.

```json
{ "ref": "price_id", "type": "fk", "references": "price_list", "nullable": true,
  "rules": { "linkable": { "where": [{ "column": "active", "eq": true }] } } },
{ "ref": "list_rate", "type": "decimal", "scale": "currency", "nullable": true,
  "rules": { "copy": { "via": "price_id", "from": "list_rate", "mode": "always" } } }
```

`where` is 1–8 conditions on the row the link names, in the shape a move's
[`linked`](#conditions-a-move-waits-for) takes: `{ "column", <one test> }`, the test `eq` or `in`
(values that fit the column), `isNull`, or `gt`, `gte`, `lt` or `lte` on a number column. Every
condition must hold. The rule's column is a foreign key, and each condition names a column of the
table it points at that is not a `secret`.

- **When it is judged.** On a new row that names a row, and on a change that moves the link to
  another row. A change that leaves the link as the row holds it, or sends it back as it stands (as
  the record form sends every field), is no move: a line naming a price retired since keeps it while
  its quantity changes. An empty link names nothing, and is taken.
- **Who it holds.** Everybody, an admin and the owner too: it is the data's own rule, not a
  permission. It holds on every door a row is written through: a form, a bulk edit, a record's
  action, an automation, the public API, an import (a new line, and a matched line that moves the
  link) and sample data. An undo puts a row back as it was. A row a rule or an
  [effect](#effects) moves keeps the link it holds.
- **The refusal.** `422` `VALIDATION_FAILED`, the field's code `not-allowed` (the code a value
  outside `options` gets), naming nothing of the row the link named. Through the public API it is
  `PUBLIC_WRITE_REFUSED` with no column. A key that names no row at all is the foreign key's to
  refuse, as it always was; and somebody who does not [reach](#whose-a-row-is) the named row is
  refused as for a row that is not there, before this rule is asked, so the rule never tells them
  whether a row out of their reach meets it.
- **Read as it stands.** The named row is read when the write is judged. A line retired at the same
  moment as a quote names it may still be named, as if the quote had come first.
- **A rule that can no longer be read.** When the link's relation is gone, or a column a condition
  reads is no longer on the table, no row can be shown to meet the rule: every new link is refused,
  and rows that already hold one keep it. Put the column back, or change the rule in Admin.

##### A row that must match the row written

`same` compares the named row with the row being written instead of with a fixed value: a site
visit names only a contact who works for the company of the visit's deal.

```json
{ "ref": "contact_id", "type": "fk", "references": "contacts", "nullable": true,
  "rules": { "linkable": { "same": [{ "column": "company_id", "as": "deal_id.company_id" }] } } }
```

`same` is 1–4 pairs. `column` is a column of the row the link names (here a contact's
`company_id`); `as` is a column of the row being written, or one link further, `<link
column>.<column>`: the column of the row a foreign key of it names (here the visit's deal's
`company_id`). Each pair must hold: both sides hold the same value. Two number columns are compared
as numbers, so `120.00` and `120.0000` are one amount; text stays text. An empty side holds nothing,
so a deal with no company yet matches no contact; an empty link is still taken. `where` and
`same` may be given together, and a rule gives at least one of them. Needs Adminium 0.3.28
(`linkable.same`).

- **When it is judged.** As `where` is, and also when a change moves the column `as` reads on the
  row (a visit moved to another deal), the contact staying: the visit would no longer be the
  deal's company's. The far row is read as it stands when the write is judged: a deal moved to
  another company, or a contact who changes company, keeps the visits that name them.
- **What the refusal says.** The same `422` `not-allowed` on the link's field, naming nothing of
  either row. The far row of `as` is read through the write's own handle; a writer who names a
  deal out of their reach is refused for that deal before this rule is asked, whichever contact
  the visit names.
- The validator refuses a column the linked table does not have, a secret on either side, a hop
  through a column that is not a foreign key, the link compared with itself, and two columns that
  can never hold one value (a number and a text). Admin checks that each column and link is
  there.

An operator may set the same rule on a column in Admin; Admin refuses one whose column is not a
foreign key, or whose conditions name a column the linked table does not have. The screens are
still the app's to filter: a picker that offers only active lines is kinder than a refusal.

#### Who may change a column

`changes` holds a column's changes to 1–8 guards. A quote's approval becomes approved or refused
only from asked, and never by the person who asked for it nor by the deal's owner; an enquiry's
deal is set only while the enquiry is claimed, and only by the person who claimed it:

```json
{ "ref": "approval", "type": "enum", "enum": ["none", "asked", "approved", "refused"],
  "rules": { "changes": [
    { "to": ["approved", "refused"], "from": ["asked"], "notBy": ["asked_by_id", "deal_id.owner_id"] } ] } }

{ "ref": "deal_id", "type": "fk", "references": "deals", "nullable": true,
  "rules": { "changes": [
    { "while": { "column": "state", "in": ["claimed"] }, "by": "claimed_by_id" } ] } }
```

| Key | What it says |
|---|---|
| `to` | 1–32 values of the column: the guard holds a change to one of them. Without it, every change of the column (a new row's value is a change from nothing). |
| `from` | 1–32 values the row holds before the change. A new row holds none, so it is never made with a value the guard holds. |
| `while` | `{ "column", "in" }` or `{ "column", "isNull" }`: another column of the row holds one of the values (or is empty, or not), before the change and as the change leaves it. Never a secret. |
| `by` | The only person who makes the change: the one a staff column of the row names (`claimed_by_id`), or `<link>.<staff column>`, the staff column of the row one of its foreign keys names (`deal_id.owner_id`), as the row stands before the change (a new row: as made). |
| `notBy` | 1–4 people who never make the change, named as `by` names one, before the change and as it leaves the row: naming somebody else in the same write changes nothing. |

A guard says at least one of `from`, `while`, `by` and `notBy`, and every guard that holds a change
must be met. A value sent back as the row holds it is no change and is not judged.

- **On every door.** The server judges it where it writes the row: a change on a page, a record's
  button (a `set` or a move is saved as a change), a bulk edit, a file brought in, the public API,
  a rule's step. History is not judged: an undo puts back what was, and an app's sample and seed
  rows say what happened then. A Super Admin is held to it like anybody.
- **Who is judged.** `by` and `notBy` judge the signed-in person who writes; an API key or a
  visitor is somebody no column names (never the `by`, never a `notBy`). A write Adminium makes by
  itself (a rule's step, a move when a moment passes) has nobody to judge: it is held to `from`
  and `while` only. A person read through a link the database no longer has holds `by` for nobody
  and `notBy` for everybody.
- **The refusal.** `403` `COLUMN_FORBIDDEN`, with the column and the reason: `change-from`,
  `change-while`, `change-by` or `change-not-by`; a file's line is refused by the same code, naming
  the column. What an update was judged on in the stored row is asked again by its statement: a
  row changed meanwhile is not written.
- **On the record page.** A button whose change a guard leaves to others is not shown to the person
  the row names in a `notBy` staff column of its own, and is shown only to the person a `by` names
  there (`stateActions[].notBy`, `.by`); one read through a link is left to the save. That is
  presentation only: the save refuses the change whatever a page shows.
- The validator refuses a value the column cannot hold, a change from the very values it goes to,
  a `while` on the column itself or on a column the table has not, a person who is not a staff
  column (`rules.staff`) of the row or of the table a foreign key of it names, a person named
  twice or both `by` and `notBy`, and a guard on a column Adminium decides (`copy`, `sequence`,
  `code`, `rollup`, `stamp`, `formula`, `format`, `lookup`, `perNight`), which no writer changes.
  Admin checks that each column and link is there. An app may add it to a column of a part of an
  add-on's [shape](#tables-built-on-an-add-ons-shape).

#### Files in a column

`file` makes a column hold files a signed-in person uploads for it: a crew's sign-off keeps the
customer's signature and the job's photos.

```json
{ "ref": "signature", "type": "text", "maxLength": 64, "nullable": true,
  "rules": { "file": { "accept": ["png"], "maxBytes": 524288 } } },
{ "ref": "photos", "type": "json", "nullable": true,
  "rules": { "file": { "accept": ["jpeg", "png", "webp"], "maxBytes": 8388608, "maxCount": 6 } } }
```

A `text` column holds one file's id (`file_…`, 31 characters, so a `maxLength` is at least 31); a
`json` column holds a list of ids, of at most `maxCount`, read back as a list on every database.
`accept` takes `png`, `jpeg`, `webp`, `gif`, `pdf`, `office`, `zip`, `csv`, `text`, `markdown`,
`json`, `mp4`, `webm`, `mp3`, `wav` and `ogg`; never `heic`, a picture whose camera notes cannot be
taken out of it. From Adminium 0.3.43 it also takes a shop's assets (`file.assetKinds`): `svg`,
kept only as Adminium writes it again from its own tree without anything that could run, and
`glb`, `stl`, `3mf` and `woff2`, each read whole as it is uploaded and refused when it is not what
it says. See [Models, fonts and SVG pieces on public pages](/guides/apps/public-assets/).

`accept` also takes `tiff` (Adminium 0.3.43): a TIFF is kept and handed back only as a download,
never drawn on a page. `maxBytes` may say up to 100 MiB (104857600) from Adminium 0.3.43, 25 MiB
before.

From Adminium 0.4.0-rc.16 `accept` also takes `m4a`, a phone's recording (`file.mediaKinds`), and
`vtt`, a film's captions (WebVTT, known by its first word), and an MP4 is known by every brand a
web encoder writes. A column whose `accept` names only `mp4`, `webm`, `mp3`, `m4a`, `wav` and
`ogg` may say a `maxBytes` up to 2 GiB (2147483648) from Adminium 0.4.11 (`file.mediaLarge`: the
releases before took such a manifest and could not finish its install); every other column stays at
100 MiB. The install's `files.allowedTypes` takes `m4a` and `vtt` by default, and an owner's saved
list takes them where it took `mp3` and `text`. See [Media](#media). The install's own `files.maxBytes` still holds every upload, and the owner may set it
lower. A column may also say what a guest may upload into it (`upload`, below).

- **The upload.** `POST /api/v1/files?connectionId=…&table=…&column=…&filename=…`, the body the file
  itself, from a person who may create or change rows of the table. The column's kinds and size
  narrow the server's own (`files.allowedTypes`, `files.maxBytes`), never widen them: a file of
  another kind is refused `415`, a larger one `413`. A PNG, JPEG, WebP or GIF is kept without what a
  camera writes beside it: the place it was taken, the device, comments, XMP. A picture that cannot be
  read as one is refused `415`. The reply's `data.id` is what the column holds; for an SVG it also
  carries `removed`, what was taken out of the drawing, by name (`<script>`, `onload`, `inkscape:*`
  for all of an editor's notes), empty when nothing was (Adminium 0.3.43). Until a record names
  it, the file is its uploader's alone: nobody else reads it, and the uploader may throw it away
  (`DELETE /api/v1/files/{id}`). One no record names is thrown away after `files.unattachedHours`.
- **The write.** A create or a change may name, beside what the column already held, only a file
  **its writer uploaded and no record holds yet** (or one uploaded for this very record and in none of
  its other columns), of this database, of a kind the column takes, no larger than it allows, and, a
  picture, one cleaned as it was uploaded for a file column. A file named twice in one row is refused,
  and so is a list longer than `maxCount`. Only a person names a new file, through a form, a bulk edit
  or a record's button: an import, a rule, project code, sample data and the public API name none (they
  may keep or empty what the column holds), but for a picture column's sample pictures (below). An undo puts back what was. A refusal is `422`
  `VALIDATION_FAILED`, the field's code `file-not-here`, `file-type`, `file-too-large` or
  `too-many-files`; whose a file is, whether it exists and which record holds it are all said alike, as
  `file-not-here`.
- **A picture column.** A `text` column with `"semantic": "image"` and a `file` rule whose `accept`
  names only `png`, `jpeg`, `webp` and `gif` holds one picture: a public entry may show it to every
  visitor ([`pictures`](#pictures)), and a sample row may give it one of the bundle's pictures,
  `{ "@asset": "<label>" }`, which the sample adds as that row's own file. An image column whose file
  rule takes any other kind is refused. An image column with no `file` rule holds links, as before.
  A column of one product asset (a `file` rule with no `maxCount` whose `accept` names only `svg`,
  `glb`, `stl`, `3mf` or `woff2`) likewise takes one of the bundle's SVGs or models of a kind it accepts.
  A sample ships no fonts: a column that takes only `woff2` is left empty by a sample row.

  ```json
  { "ref": "photo", "type": "text", "nullable": true, "semantic": "image",
    "rules": { "file": { "accept": ["png", "jpeg", "webp", "gif"], "maxBytes": 5242880 } } }
  ```
- **The record holds it.** Once named, the file is read with its record, by whoever reads the record
  and reaches its row, through every column their role shows. It is changed only through the record:
  taking it off, renaming it, throwing it away or hanging it on another record by the file routes is
  refused `409` `FILE_HELD`, for its uploader and the owner alike. A change that names another file
  throws the old one away; removing the record throws away its files (an undo brings them back).
- **What a manifest cannot do with one.** A public entry neither writes nor defaults a file column, a
  sample row leaves it empty, and a file column takes no `default`, no `unique` and no rule that
  decides its value (`personal`, `required` and `requiredWhen` are fine). The kit's
  [signature pad and photo field](/guides/apps/kit-parts/#a-signature-and-photos) upload for such a
  column from an app's own screen.

#### Totals and balances

A rollup can also filter its child rows, keep a balance beside the total, and refuse a change
that would take the balance below zero: what a visit's fee, its payments and its write-offs need.

| Field | Rule |
|---|---|
| `where` | `{ "column", "eq" }`: only child rows whose column equals the value are added up (`voided` is `false`). The value must fit the column, and the column must not be nullable: a row left empty would drop out of the total unseen. |
| `balance` | `{ "column", "of", "minus"? }`: a second column of this row, kept as `of − minus… − total` (`balance = fee − waived − paid`). `minus` lists up to 4 columns. Every column named is a number column of this table, and the balance is a column of its own, with no rules of its own. |
| `cap` | `true`: a child write that would take the balance below zero is refused. It needs a `balance` on the same rollup, or a balance elsewhere on the row whose `minus` lists this total (a write-off is capped by the balance it lowers). A refund of an online payment is asked against it before any money is sent, and is not sent when it does not fit. A cap that hears of a refund only afterwards (it counts the dated `events`, or refund rows by their `state`) cannot be asked: that refund is sent, and shown to a person if it went past. Count the `refunded` column, or refund rows from the moment they are made. Money that has moved all the same (a refund made at the payment service, a lost dispute) is written down, below zero if need be, and shown under Payments for a person to look at (Adminium 0.4.25). |
| `capUnless` | `{ "column" }`, with `cap`: a yes/no column of the same row that lifts the cap while it is on (a stock level a shop sells from whether or not the count is right). The column is never empty. A balance guarded by two capped totals is lifted only when both name the same column. |
| `percentBy` | The child's percentage column, beside `sum`: a tax added up **by rate** (needs 0.4.33). The rows are put together by their percentage, each one's sum times it is rounded once, half away from zero, to this column's places, and those are added up. Three lines of 33.33 at 19 % come to 19.00, where the lines' own taxes come to 18.99. A row whose percentage or `sum` is empty adds nothing; `where` and `unlessSet` leave rows out as always. The column is `money` or `decimal`. No `times`, `balance` or `cap`. |
| `latest` | `{ "of", "by", "row"? }`, in place of `sum` and `count`: the column holds the value of `of` in the newest child row, the one whose `by` (a date, a time or a number) is the greatest (a deal's amount is the total of its last sent quote: `{ "from": "quotes", "via": "deal_id", "latest": { "of": "total", "by": "sent_at", "row": "quote_id" } }`). A row whose `by` is empty is left out; of two rows with the same `by`, the one with the greater key is taken; `where` and `unlessSet` leave rows out as they do of a total. The column is nullable (it is empty while no row qualifies) and of the type of `of`. `row` names a nullable column of this table that Adminium fills with the key of the row it took: a plain column of the key's type, not a link (a link would stop that row being deleted), with no rules of its own. No `times`, `balance` or `cap`. `of` is never a shared link's code, nor a code no staff member reads (`hiddenFromStaff`): the parent would show it. Kept in the statement that writes the child row, like a total, and it climbs like one: a line added to the quote that counts moves the deal. Needs Adminium 0.3.28. |

```json
{ "ref": "paid", "type": "money", "default": 0,
  "rules": { "rollup": { "from": "payments", "via": "visit_id", "sum": "amount",
                         "where": { "column": "voided", "eq": false },
                         "balance": { "column": "balance", "of": "fee", "minus": ["waived"] },
                         "cap": true } } }
```

`of` may be another total of the row, so money given back is capped by money taken: two totals
over the same payments, `taken` (`where` `kind` `taken`) and `given_back` (`where` `kind`
`given_back`, `balance: { "column": "refundable", "of": "taken" }`, `cap: true`). A refund past what
was taken is refused, and so is lowering a payment taken below what already went back.

A capped write is refused with `BALANCE_EXCEEDED` and the balance it would have gone below. So is a
change to the parent that lowers `of` under what is already paid. Only a write that takes the
balance below zero, or further below it, is refused: a row already negative from older data can
still be edited or voided. Two payments at once are judged one after the other, so they cannot
both pass.

A write that touches several rows of a table feeding a capped total is refused with
`BALANCE_ONE_AT_A_TIME`, because it cannot be judged row by row. Imports and sample data are
settled but not capped: they record what already happened.

A total or a balance a writer sends is dropped, not refused, so a form that sends the whole row
still saves.

**Each link a total goes over has an index** (Adminium 0.4.17). Adminium makes it with the table at
the install. A table that is there already gets it in the background, soon after an install or an
update and otherwise at night, and nobody waits for it: PostgreSQL builds it without stopping saves,
and SQLite only makes it for tables of up to 300,000 rows. MySQL makes one for every foreign key by
itself. Adminium never adds an index to a table it did not make. The totals over a link without one
are added up one row at a time, which is slow when many rows are saved at once; the server's log and
the app check (`adminium app check`) name such links.

#### Totals that count and climb

A total may count its child rows instead of adding a column up: how many tickets an order holds,
how many lines a kitchen ticket has.

```json
{ "ref": "ticket_count", "type": "int", "default": 0,
  "rules": { "rollup": { "from": "tickets", "via": "order_id", "count": true,
                         "unlessSet": "refunded_at" } } }
```

A rollup names `sum` or `"count": true`, never both. A count is kept in an `int` or `bigint`
column, and takes no `times`, `balance` or `cap`; `where` and `unlessSet` leave rows out as they do
for a sum.

A total may also add up another table's totals: an option's price into its line, the line into
its order, the order into the customer's lifetime total. Such totals **climb**, at most three
tables high, and never in a circle (a table adding up its own rows, or two tables adding up each
other). A write that moves a total at the bottom settles every total above it in the same
transaction: each level adds up what the level below has just written, then works out its
formulas and balances. Every door that moves a total does this: a create, a change, a delete, a
create with child rows, a bulk edit, an import, an undo, a parent form and sample data. Two
writers take the rows in one order (the highest parent first), so they never wait on each other
crosswise; a line moved to another order while a write was reading it is refused `409`
`WRITE_CONFLICT` with `details.retry: true`, and the same write a moment later goes through.

Sums are exact on every engine, SQLite included: a total is added up from each row's decimal text,
never through a floating-point number.

A capped balance whose `of` is a [formula](#formulas) (a total of subtotal and tax) is judged
against the cap one row at a time; a bulk edit or an import settles it afterwards, without the
cap. So `validateManifest` [warns](#validation) when the formula reads a column that stays
writable while the capped rows can exist: lock those columns with the table's
[states](#states) (and the lines they add up with `lock: true`) in every state a capped row can be
written in or reached from.

#### Formulas

A `formula` works a number out from the other columns of the same row: a line's amount, a
document's tax and total.

```json
{ "ref": "amount", "type": "decimal", "scale": "currency", "nullable": true,
  "rules": { "formula": { "max": [0, { "sub": [{ "mul": ["qty", "rate"] }, { "coalesce": ["discount", 0] }] }] } } }
```

An expression is a number, a column of the same row by its ref (`"qty"`), or one of these objects:

| Expression | Value |
|---|---|
| `{ "add": [a, b, …] }` | The sum of 2–8 expressions. |
| `{ "sub": [a, b] }` | `a − b`. |
| `{ "mul": [a, b, …] }` | The product of 2–8 expressions. |
| `{ "div": [a, b] }` | `a ÷ b`. Empty when `b` is zero. |
| `{ "min": [a, b, …] }`, `{ "max": [a, b, …] }` | The smallest or largest of 2–8 expressions. |
| `{ "round": a }` or `{ "round": [a, places] }` | `a` rounded half away from zero, to the column's scale or to `places` (0–4). |
| `{ "ceil": a }` or `{ "ceil": [a, places] }` | `a` rounded up (towards plus infinity), to the column's scale or to `places` (0–4): `ceil(-1.5)` is `-1`. |
| `{ "floor": a }` or `{ "floor": [a, places] }` | `a` rounded down (towards minus infinity), to the column's scale or to `places` (0–4): `floor(-1.5)` is `-2`. |
| `{ "coalesce": [a, b] }` | `a`, or `b` when `a` is empty. |
| `{ "if": [condition, a, b] }` | `a` when the condition holds, else `b`. |
| `{ "hoursBetween": [start, stop] }` | The hours from the `start` column to the `stop` column, both `timestamptz` columns of the row. See [Hours between two moments](#hours-between-two-moments). |
| `{ "daysBetween": [from, to] }` | The whole calendar days from the `from` date to the `to` date, two `date` columns of the row: a stay's nights. |
| `{ "join": [part, part, …] }` | Text: 2–8 parts, each a column of the row or a piece of text, joined in order. The whole formula, of a `text` column; see [Joined text](#joined-text). |

A condition is one of:

| Condition | Holds when |
|---|---|
| `{ "eq": [column, value] }`, `{ "neq": [column, value] }` | The column equals, or does not equal, a string, number or boolean. The column may be of any type (an enum, a bool). `neq` does not hold for an empty column. The value is never read as a column: a value that names another column of the row, which the compared column can never hold (a number, a yes or no, a link, a choice it does not offer), is refused at install — compare two columns with `same`. |
| `{ "same": [column, column] }` | Two different columns of the row hold the same value, both filled: two links naming one row (a referral the buyer made themself), two numbers by value (`5` and `5.00`), or the same text. Links may be compared, as no arithmetic may count with them. Needs Adminium 0.4.4 (the word `formula.same`). |
| `{ "gt": [a, b] }`, `{ "gte": … }`, `{ "lt": … }`, `{ "lte": … }` | `a` is greater, greater or equal, less, or less or equal than `b`. A comparison with an empty side does not hold. |
| `{ "isNull": column }` | The column is empty. |
| `{ "and": [c, c, …] }`, `{ "or": [c, c, …] }` | All, or any, of 2–8 conditions. |

```json
{ "if": [{ "eq": ["discount_kind", "percent"] },
         { "mul": ["qty", "rate", { "sub": [1, { "div": [{ "coalesce": ["discount", 0] }, 100] }] }] },
         { "sub": [{ "mul": ["qty", "rate"] }, { "coalesce": ["discount", 0] }] }] }
```

How a formula is worked out:

- **Exactly.** Every value is read from its decimal text as an exact fraction, and nothing goes
  through a floating-point number. `1 ÷ 3 × 3` is exactly 1, and a total is the same on Postgres,
  MySQL and SQLite to the last minor unit.
- **Rounded once**, half away from zero, to the column's [scale](#decimal-places). A formula
  column with no `scale` rounds to 0 places when it is an `int` or `bigint`, and to 4 when it is a
  decimal. `round` inside a formula rounds that part early, where the arithmetic calls for it (a
  tax rounded before it is added).
- **Up or down, when the arithmetic says so.** `ceil` and `floor` round a part up or down on the
  exact value, so a value already at the scale stays as it is (`2.000` is `2`). A print job's sheets
  are the quantity over the pieces a sheet holds, rounded up: 250 cards at 24 a sheet are 11 sheets,
  240 are 10.

  ```json
  { "ref": "sheets", "type": "int", "nullable": true,
    "rules": { "formula": { "ceil": { "div": ["qty", "per_sheet"] } } } }
  ```
- **Empty in, empty out.** An empty column makes the result empty unless `coalesce` says what to
  read instead: a draft line with no rate yet has no amount, rather than an amount of 0 that looks
  like a price.
- **On every write.** A create works out every formula; an update works out the ones whose inputs
  it changed, reading the stored row with the new values over it. A formula that reads another
  formula column is worked out after it. A formula that reads a [rollup](#totals-and-balances)
  total is worked out again whenever the total moves.

A formula fills a `decimal`, `money`, `int` or `bigint` column, never a `float` (a
[`join`](#joined-text) fills a `text` column). It reads only columns of its own table, and every
column it counts with holds a number; `eq`, `neq`, `same` and `isNull` may name any column,
`hoursBetween` names two different `timestamptz` columns and `daysBetween` two different `date`
columns. It
may not read itself, formulas may not read each other in a circle, and an expression nests at most
8 deep. A value a writer sends to a formula column is dropped. Anything that reads another row is a
`copy` or a `rollup`, which already keep in step when that other row changes.

#### Hours between two moments

`hoursBetween` works a time entry's hours out from its start and its stop:

```json
{ "ref": "hours", "type": "decimal", "scale": 2, "nullable": true,
  "rules": { "formula": { "hoursBetween": ["started_at", "stopped_at"] } } }
```

09:15 → 11:45 is `2.50`; 22:30 → 01:15 the next day is `2.75`. The hours are exact and rounded
once to the column's scale, like any formula, and they can be counted with further:
`{ "mul": [{ "hoursBetween": ["started_at", "stopped_at"] }, "rate"] }` is the pay at a rate. An
update that moves only the stop works the hours out again from the start as stored.

- **The time that passed.** Hours are real elapsed time. A column that keeps a zone (Postgres
  `timestamptz`, MySQL `TIMESTAMP`) holds the moment itself. One that keeps none (MySQL `DATETIME`,
  which is what an app's `timestamptz` column becomes on MySQL, Postgres `timestamp`, and SQLite
  text) is read on the Adminium server's clock, the clock Adminium writes such times on. So on a
  server in Europe/London, 00:30 → 03:30 on the night the clocks go forward is `2.00`, and
  00:30 → 02:30 on the night they go back is `3.00`, on every engine. Run the server in the zone the
  times are kept in.
- **A time written without a zone.** Sent for a column that keeps a zone, `2026-09-25 11:45` is
  11:45 on the Adminium server's clock — the moment the hours are counted to and the moment that is
  stored, whatever zone the database's session is in. A stop stamped `now` is that moment too.
- **What SQLite keeps.** A start SQLite fills with `unixepoch()` (seconds since 1970) is read as
  that moment, and so is a text with its zone after a space (`2026-09-25 09:15:00 +02:00`).
- **Empty for a missing, impossible or backwards span.** An empty start or stop leaves the hours
  empty, and so does a day or an hour the calendar does not have (30 February stays no time, not 2
  March). So does a stop before its start: a negative number of hours would quietly take pay off a
  total, so the entry shows no hours until it is corrected. A stop equal to the start is `0.00`.
- **Too many to keep.** Hours the column cannot hold (centuries in a `numeric(6, 2)`) are refused,
  `422` `VALIDATION_FAILED` with the code `out-of-range` on the moments they are counted from, on
  every engine — never left for the database to refuse or, on SQLite, to keep. Any formula whose
  result its column cannot hold is refused the same way.

`daysBetween` counts calendar days the same way: two `date` columns of the row, the nights of a
stay from its arrival to its departure. A night the clocks change is still one night. An empty
date, or a `to` before its `from`, leaves the result empty.

#### Joined text

A `join` makes a `text` column from other columns and pieces of text: a guest's full name, a
line's description.

```json
{ "ref": "full_name", "type": "text", "maxLength": 160, "nullable": true,
  "rules": { "formula": { "join": ["first_name", " ", "last_name"] } } }
```

A part that reads as a snake_case name is a column of the row; any other part (a space, `" · "`)
is text written as it is. A join reads `text`, `int` and `bigint` columns only: a decimal, a yes or
no, or a time would be spelled differently by each database. An empty column is left out, and so
is the text between it and its neighbour, so a guest with no last name is "Mia", not "Mia ". The
result is trimmed, and empty when every column is. A join is the whole formula of its column,
never a part of a sum.

A join with a `normalize` rule is kept as the rule says, the way a typed value is. A sample
request's `address_key`, a join over the postcode and the first line kept as a code, is
`SL71BT12QUAYSTREET` however the address is typed, so a `unique` key on it refuses the same
address in another case:

```json
{ "ref": "address_key", "type": "text", "maxLength": 160, "nullable": true, "unique": true,
  "rules": { "formula": { "join": ["postcode", "address_line1"] }, "normalize": "code" } }
```

It is kept so wherever the join is worked out: a create, an edit of a column it reads, a total
that moves under it, and an update that fills it for the rows already there. A row written
before keeps its key until one of those works it out again. Needs Adminium 0.3.45; before it,
only a join over a running number was kept so, and any other kept as it was worked out.

An app that works its formulas out itself, in a demo with no server, keeps the same value by
passing the column's rules to the evaluator: `evaluateFormula(expr, row, scale, formulaKeepOf(column))`
from `@adminium/manifest` applies the `normalize` rule, then cuts a join to the column's length,
as the server does. Needs `@adminium/manifest` 0.3.45.

A join that reads personal data lands it only in a personal column. A guest's first and last
names beside their email read as personal by their names, so the joined name needs
`"personal": true` too; without it the check refuses the manifest. The same holds for a `copy`
and a stamp's copy.

A join may read a running number or the text written from one (`format`): an order's number as a
person types it, kept as a code so a lookup finds "br-2291".

```json
{ "ref": "number_code", "type": "text", "maxLength": 16, "nullable": true, "unique": true,
  "rules": { "formula": { "join": ["number", " "] }, "normalize": "code" } }
```

The number is taken after the row's other formulas are worked out (a gapless one at the row's
INSERT, a counted one when it is claimed), so the formulas that read it are worked out again on
the number taken, in the same statement, and kept as their column's `normalize` says
(`BR-2291` → `BR2291`). Needs Adminium 0.3.44; before it, such a column stays empty.

#### Shortened names

`shortName` and `initials` make a `text` column from a person's name, worked out as any formula is:
a learner shown to an open-teaching instructor or to classmates as "Ana S.", a certificate's check
showing "A. S.".

```json
{ "ref": "short_name", "type": "text", "maxLength": 80, "nullable": true,
  "rules": { "formula": { "shortName": "name" } } }
```

`shortName` keeps the first word and the first letter of the last ("Ana Maria Sousa" is "Ana S.";
one word stays as it is); `initials` keeps each word's first letter ("A. M. S."). A letter is the
first character as a person reads it, an accent kept with it, in upper case. Spaces count once;
an empty name makes an empty column. Each reads one `text` column of the row and is the whole
formula of its column, never a part of one. The shortened name is not personal data by itself: a
role that may not read the name may read it, and a `copy` with `follow` puts it on the rows such a
role reaches (a post's author), kept in step with the name and emptied when the name is erased.
Needs Adminium 0.4.0-rc.19 (the word `formula.shortName`).

An `if` between two texts chooses one, from Adminium 0.4.0-rc.20 (the word `formula.textIf`): each
branch is a `text` column of the row, a `join`, a `shortName`, an `initials`, or another such `if`,
and at least one is not a bare column (`{ "if": [c, "a", "b"] }` stays the number formula it is).
A certificate's check shows a learner's initials, or their full name where they chose so:

```json
{ "ref": "shown_name", "type": "text", "maxLength": 120, "nullable": true,
  "rules": { "formula": { "if": [{ "eq": ["full_name_shown", true] }, "name", { "initials": "name" }] } } }
```

The condition is any formula condition of the row; it counts with nothing the branches make. A
branch that is a bare column gives it back as it is held, and an empty one makes an empty column.
A `copy` of `shown_name` onto the certificate follows the person's choice and their name.

#### Numbers without gaps

A tax office expects an unbroken series of invoice numbers: none twice, none skipped. A
`sequence` with `"gapless": true` numbers rows that way.

```json
{ "ref": "number_seq", "type": "int", "nullable": true,
  "rules": { "sequence": { "gapless": true,
                           "startSetting": { "addOn": "invoices", "setting": "number_start_invoice" } } } },
{ "ref": "number", "type": "text", "maxLength": 24, "nullable": true, "unique": true,
  "rules": { "format": { "from": "number_seq",
                         "prefixSetting": { "addOn": "invoices", "setting": "prefix_invoice" }, "pad": 4 } } }
```

| Field | Rule |
|---|---|
| `gapless` | `true`. The column is an `int` or `bigint`, and nullable. |
| `start` | The first number, at least 1. |
| `startSetting` | The first number, read from a [setting](#values-from-elsewhere) when the row is made. Not with `start`. |
| `scope` | A foreign key of the table: the series restarts for each row it points at (a deliverable's versions, v1, v2 …). |
| `sample` | `true`: the app's [sample rows](#sample-data) may take numbers in the series, and the next real row follows them. For a series of the app's own (a job's `J-01`); never on a table built on an add-on's document. Needs Adminium 0.3.28. |

`scope` and `startSetting` need `gapless`.

The number is the largest the table holds (for `scope`, the largest for that parent row) plus one,
and never less than the start. It is taken inside the transaction that inserts the row, so an
insert that fails takes its number back with it and the next create takes the same one. Two
creates at once never read the same largest number. When one is still taking the next number, the
other may be answered `409` `NUMBER_BUSY`, to try again. A number a writer sends is dropped, from
every writer but an import. A numbered row's create is never undone: undo is refused `409`, since a
number once taken stays taken; void the row instead.

`format` writes the number as text in the same statement:

| Field | Rule |
|---|---|
| `from` | The row's numbered column (one with a `gapless` sequence). |
| `prefix` | Up to 12 letters, digits and `- _ / .` (`INV-`). |
| `prefixSetting` | The prefix, read from a [setting](#values-from-elsewhere) when the row is made. Not with `prefix`. A change applies to the next number. |
| `pad` | The digits are padded with zeros to this many (0–12). |

The `format` column is `text` and nullable, and its `maxLength` must hold the prefix and the
padding. Give the text a `unique` constraint, as the example does: a second guard against a
number twice, which MySQL's numbering also leans on.

An import brings its own history: it keeps the numbers its rows carry, and a row that carries only
the text, written as the table's prefix followed by digits, gets the number from those digits.
The series then carries on after the largest. Sample rows spell a gapless number `null`, so they
stay off the real series, unless the series is marked `sample`; see [Sample data](#sample-data).

#### Values from elsewhere

A `default` rule fills a column on a create that leaves it empty, with a value read when the row is
made:

```json
{ "ref": "currency", "type": "text", "maxLength": 3, "nullable": true,
  "rules": { "default": { "from": "connection.currency" } } },
{ "ref": "tax_rate", "type": "decimal", "scale": 3, "nullable": true,
  "rules": { "default": { "from": { "addOn": "invoices", "setting": "default_tax_rate" } } } }
```

`from` is one of:

| `from` | Reads |
|---|---|
| `"connection.currency"` | The connection's currency, a three-letter code. The column is `text` of at least 3 characters. |
| `{ "table", "column" }` | A column of the app's one-row settings table. |
| `{ "addOn", "setting" }` | A setting of an add-on. The app must require that add-on in [`addOns.requires`](#add-ons), so the setting is always there — or, for a rule of a table in a part whose feature needs the add-on, and for an outbox producer of such a part (from Adminium 0.4.3), the part needs it. |

The same three settings (the last two) are what `sequence.startSetting` and `format.prefixSetting`
read. A column with a `default` rule is nullable: when there is nothing to read, it stays empty
rather than taking a made-up value. An update never refills it.

A `{ "table", "column" }` setting, wherever a rule reads one (a default, a limit's size, a move's
condition, a moment's time), names a table that holds **one row**: the outbox's
[`settings.table`](#outbox), or a table that stands alone, with no foreign key of its own, none
pointing at it, and no states, limits or booking. Adminium reads that row when the rule runs.
Adminium keeps such a table to its one row: a create there is refused while it holds a row
(`409 ONE_ROW_TABLE`), whether it comes from a records page, a file brought in, a rule, the
Designer or an API key, and a second shop is a second install on another database. A table
that holds more rows anyway (rows made before Adminium 0.3.80, or written straight in the
database) is read by its row with the lowest primary key, by every rule, email, text and switch,
and that is the row a Settings page edits.

#### Copies that follow

A plain `copy` is taken when the row is written. With `"follow": true` it keeps in step: when the
row it copies from changes, every row that copies it takes the new value in the same write. A
hotel stay's extras copy the stay's nights and guests, so breakfast for two over three nights
becomes breakfast for three over four the moment the stay changes.

```json
{ "ref": "nights", "type": "int", "nullable": true,
  "rules": { "copy": { "via": "stay_id", "from": "nights", "mode": "always", "follow": true } } }
```

The copy is written, then every formula over it, then the totals it moves are settled into the
row it follows (the stay's total, tax and balance), before the change commits; if any of that is
refused, nothing is kept. A paid stay whose balance would fall below zero is refused
`409` `BALANCE_EXCEEDED`.

A stamp says when something was done, so a follow fires none, with two exceptions. An `addDays`
stamp that says `"follows"` is worked out again from the followed date. And since Adminium 0.4.11 so
is a `moment` stamp counted from the row's own columns that fires when a followed one changes
(`"on": { "columns": ["doors_at"] }`): the evening before a show moves with the show. A copy that
follows a total is different: see [below](#copies-that-follow-a-total).

The rules that keep a follow sound:

- it always wins (`mode: "always"`), and follows one level: the column it copies does not itself
  follow another row;
- it never follows a balance or a stamp, nor a formula over one: those change without a change of
  the row, so the copy would keep an old value. A total, and a formula over one, may be followed from
  Adminium 0.4.34, as [below](#copies-that-follow-a-total);
- the row it follows is not worked out from this table's own totals (a loop);
- a total another table keeps of these rows reads none of what the follow writes, including the
  link it groups by: a follow that moved rows between another table's totals would leave those
  totals behind.

Up to 50,000 rows follow one changed row, all in its own save: nobody reads some of them moved and
others not. When each of them works out a value of its own from what it takes (an amount from its own
quantity), the most is 10,000, since each is then written by itself. More refuse the whole write,
`409` `FOLLOW_TOO_MANY` (`details.table`, `details.count`), rather than leave some behind; somebody who may
not read the followers is told only that they are too many. Before Adminium 0.4.14 the most was 500.

While they are written, anyone who saves one of those rows waits; reading, and saving any other row,
does not. On a database next to the server, 50,000 rows that take the same value need one to two
seconds, and 10,000 with a value each about two. A slower or distant one needs more. On SQLite, which
runs inside the server, everybody waits while they are written: for so many rows, some seconds.

Since Adminium 0.4.14 the rows of a bulk edit or a public batch and what follows them are one save
too, so both numbers hold for all of its rows together. Past them it is refused, `409`
`FOLLOW_TOO_MANY`, with how many rows follow, and changes nothing: change fewer rows at once. Each
line of an import is a save of its own. An undo is one save too: where what follows cannot be brought
along, nothing is taken back, and it can be tried again.

A bulk edit, an import or a public batch that would move a paid balance below zero through its
followers, or could not write them under the caller's role, or would move more than 50,000 rows for
one row it changes, is refused before anything is written: `409` `BALANCE_ONE_AT_A_TIME`. Make such
changes one row at a time.

A row put back by an undo of its removal takes each copy that always wins (`"mode": "always"`)
again from the row it copies, as that row is now, with the formulas that read it: a deal's member
removed and brought back after the deal changed hands names the deal's owner now, not the one it
was removed under. A copy that only fills a blank comes back as it was. Needs Adminium 0.3.35.

##### Copies that follow a total

From Adminium 0.4.34 a copy may follow a [total](#totals-and-balances) of the row it points at, or a
formula over one. A course counts its lessons, and every enrolment in it holds that number:

```json
{ "ref": "lessons", "type": "int", "default": 0,
  "rules": { "rollup": { "from": "lessons", "via": "course_id", "count": true } } }
```

```json
{ "ref": "lessons_of", "type": "int", "nullable": true,
  "rules": { "copy": { "via": "course_id", "from": "lessons", "mode": "always", "follow": true } } },
{ "ref": "complete", "type": "int", "nullable": true,
  "rules": { "formula": { "if": [{ "gte": ["lessons_done", "lessons_of"] }, 1, 0] }, "announce": true } }
```

A lesson added, moved to another course or deleted moves the total, and in the same save the copy on
every enrolment and the formulas over it, through every door: a form, a bulk edit, the public API,
an import, an undo.

- **What it writes is added up nowhere.** No total may read the copy or a formula over it, and no
  other copy may follow either one. A file that says so is refused.
- **The same limits.** Up to 50,000 rows follow one save, or 10,000 when each works out a value of
  its own from what it takes, all rows of a bulk edit together. More refuse the save that moved the
  total, `409` `FOLLOW_TOO_MANY`. A total that stays as it was brings nothing along.
- **A rule hears a formula marked `"announce": true`** over the copy, as it hears one over a total of
  the row itself: `complete` turning 1 makes the certificate, whether the learner finished a lesson or
  the school took one out. A copy without such a formula moves unheard.
- **Stamps fire**, as they do when a total of the row itself moves: a moment stamped when `complete`
  turns 1 is filled.
- **No rule is told** of an import, of an undo, or of the rows filled when an app's update brings the
  copy: somebody who had finished before the update gets the right number and no e-mail.

#### Prices by the night

`perNight` works a price out night by night: for each night from `from` up to the day before `to`,
the base rate read from the row `rate.via` points at, plus every adjustment row that matches that
night (a weekend, a season). Each night is rounded to the column's [scale](#decimal-places), and
the column holds their sum.

```json
{ "ref": "room_total", "type": "money", "scale": "currency", "nullable": true,
  "rules": { "perNight": {
    "from": "arrive", "to": "depart",
    "rate": { "via": "room_type_id", "column": "base_rate" },
    "adjust": { "table": "rate_rules",
                "match": { "via": "room_type_id", "weekdays": "weekdays", "from": "from_date", "to": "to_date" },
                "add": "amount", "name": "name", "where": { "column": "active", "eq": true } } } } }
```

| Field | Rule |
|---|---|
| `from`, `to` | Two different `date` columns of the row: the first night, and the day after the last. |
| `rate` | `{ "via", "column" }`: a foreign key of the row, and the number column of the row it points at that holds the base rate. Never a secret or personal column. |
| `adjust` | Optional. `table` holds the adjustments; `add` is the number added to a night (negative for a discount) and `name` the `text` a night's line is tagged with. |
| `of` | Optional. `{ "via", "column" }`: this row's nights are a part of another row's price by the night (a credit for the nights a stay did not use): `via` a foreign key of this row, `column` that row's priced column. While that row's rates are the ones it was priced at, the part is today's price exactly; after they changed, it is scaled to what the row was charged, and never more than it. That column may not itself be a part. |
| `adjust.match` | Which adjustments apply to a night. `via`: a foreign key to what `rate.via` points at (empty on a row: every type). `weekdays`: a `text` column of at least 27 characters listing nights like `fri,sat` (empty: every night). `from`, `to`: `date` columns, the first and last night it applies on, both included (empty: open). |
| `adjust.where` | `{ "column", "eq" }`: only adjustments whose column holds the value (`active` is `true`). The column may not be nullable. |

The column is a `decimal`, `money`, `int` or `bigint`, and a table has one such price. A create
always works it out. A change works it out again only when it writes the dates or the rate's link
to something new, so rates edited later never re-price a stay already booked, and a form that
sends the whole row back keeps the booked price. An import keeps a figure it brings and works out
one it leaves out. Formulas read the price (a subtotal, the tax, the total), so they run after it.

The nights themselves are worked out, never stored: a dry run answers them (`date`, `rate`,
`base`, `tags`), staff read them at `GET /api/v1/data/<connection>/<table>/<id>/nightly`, and a
[document](#documents) can list them. When the rates changed after the stay was priced, the lines
come back as one line equal to the stored figure, so a folio never prints lines that disagree with
its total. A rate rule that cannot be read refuses the write `409` `NIGHTLY_RATE_UNREADABLE`.

#### Typed codes

A `lookup` fills a foreign key from a code a person types: a discount code on an order, a presale
code on a ticket. The browser never names the codes row itself; Adminium finds it.

```json
{ "ref": "promo_code", "type": "text", "maxLength": 32, "nullable": true },
{ "ref": "promo_id", "type": "fk", "references": "promo_codes", "nullable": true,
  "rules": { "lookup": { "from": "promo_code", "table": "promo_codes", "column": "code",
                         "where": [{ "column": "active", "eq": true },
                                   { "column": "valid_until", "notBefore": "today", "orEmpty": true }],
                         "scope": [{ "column": "event_id", "equals": "event_id", "orEmpty": true }] } } }
```

| Field | Rule |
|---|---|
| `from` | The nullable `text` column of this row the code is typed into, up to 64 characters, with no rule of its own that decides it. |
| `table`, `column` | The codes table, and its `text` column the code is found by. The rule's own column is a nullable foreign key to `table`. `column` finds one row: it is `unique`, a [`code`](#column-rules) column, or unique together with the `scope` columns in one of the table's [sets](#columns-unique-together). It is compared as a code, so it has `normalize: "code"` unless it is a `code` column. Never the code a shared link opens its row with. |
| `where` | Up to 4 conditions on the codes row: `{ "column", "eq" }`; `{ "column", "notBefore": "now" or "today", "orEmpty"? }`, a date or time not yet past (`valid_until`); `{ "column", "notAfter": "now" or "today", "orEmpty"? }`, one already reached (`valid_from`). `orEmpty` lets an empty column pass. |
| `scope` | 1–2 `{ "column", "equals", "orEmpty"? }`: the codes row's `column` equals this row's `equals` column (this show's codes). With `orEmpty`, a codes row whose `column` is empty matches any (a code good for every show). |

A typed code is read the way codes are kept: upper case, spaces and dashes left out. A column
Adminium [makes codes in](#column-rules) reads it as a claim does, its prefix put back, `O` as `0`,
`I` and `L` as `1`. Two stored codes that fold alike are told apart by the exact spelling.

Every miss is one answer: no such code, a code switched off, expired, another show's, or two that
fold alike are all refused `422` `VALIDATION_FAILED` on the typed column with the code `unknown`
(through the public API, `PUBLIC_WRITE_REFUSED` with `reason: "unknown"`), so a guesser learns no
more from one miss than from another. A code whose uses are all taken, counted by a
[parent limit](#parent-limits) through the link, is refused on the typed column as `used-up`.
Emptying the typed column empties the link, and every copy made through it: a code taken off
takes its discount with it. A bulk edit, a form's child rows and an import find each row's code
the same way, and an unknown code refuses just that row. A table resolves at most two typed codes.

A code typed to **read** rows rather than write one (a presale code that shows its ticket type) is
a public entry's [`unlockBy`](#codes-that-unlock-rows).

#### Bands

A `band` fills a foreign key with the row of a band table a number of this row falls in: a line's
quantity picks its product's price break, an order's weight its delivery band. A `copy` then takes
the band's multiplier or price through the link, and the formulas do the rest. The browser never
names the band row; Adminium picks it.

```json
{ "ref": "break_id", "type": "fk", "references": "price_breaks", "nullable": true,
  "rules": { "band": { "table": "price_breaks", "min": "min_qty", "value": "qty",
                       "scope": [{ "column": "product_id", "equals": "product_id" }] } } },
{ "ref": "multiplier", "type": "decimal", "scale": 4, "nullable": true,
  "rules": { "copy": { "via": "break_id", "from": "multiplier", "mode": "always" } } },
{ "ref": "line_total", "type": "decimal", "scale": 2, "nullable": true,
  "rules": { "formula": { "round": [{ "mul": ["unit_price", "qty", { "coalesce": ["multiplier", 1] }] }, 2] } } }
```

| Field | Rule |
|---|---|
| `table` | The band table. The rule's own column is a nullable foreign key to it. |
| `min` | The band table's number column holding each band's lower bound, inclusive. |
| `max` | Optional: the band table's number column holding its upper bound, inclusive. An empty `max` is a band open above. |
| `value` | This row's number column placed among the bands: one a write sets (typed, defaulted, copied), a [formula](#formulas), or a [total](#totals-and-balances) of child rows. |
| `scope` | 1–2 `{ "column", "equals" }`: only band rows whose `column` holds what this row's `equals` column holds (this product's breaks). The two columns hold the same thing (the same type, the same table linked). |
| `over` | What happens to a number past the `max` of its band: `"refuse"` (the default) refuses the write, `"empty"` leaves the link empty. |

**The pick.** Of the band rows within the scope whose `min` is at most the number, the one with the
greatest `min`. Coasters with breaks at 1, 4, 8 and 12: a quantity of 3 picks the 1-row, 4 the
4-row, 11 the 8-row, 12 the 12-row. No row at or below the number (a product with no breaks, a
line with no product yet, an empty number) leaves the link empty, and what is copied through it
is emptied too: `coalesce` in the formula says what that means ("multiplier 1"). The number is
compared exactly, as a formula counts, on every engine.

**Past the top.** A picked band with a `max` the number is past is over it. With `"over": "refuse"`
the write is refused `422` `VALIDATION_FAILED` with the code `out-of-range` on the number's column
(through the public API, `PUBLIC_WRITE_REFUSED` with `reason: "out-of-range"` and the column). With
`"over": "empty"` the link is left empty: an order over the top delivery band goes through with no
delivery price, for the shop to quote by hand.

```json
{ "ref": "weight", "type": "decimal", "scale": 3, "nullable": true,
  "rules": { "rollup": { "from": "order_lines", "via": "order_id", "sum": "weight" } } },
{ "ref": "delivery_band_id", "type": "fk", "references": "delivery_bands", "nullable": true,
  "rules": { "band": { "table": "delivery_bands", "min": "min_kg", "max": "max_kg",
                       "value": "weight", "over": "empty" } } },
{ "ref": "delivery_price", "type": "decimal", "scale": 2, "nullable": true,
  "rules": { "copy": { "via": "delivery_band_id", "from": "price", "mode": "always" } } }
```

**When it is picked.** A band whose number the write sets is picked with the copies, before every
copy that reads through it, so the copied price and the formulas after it see the band in the same
write. One over a formula of the row is picked once the row's formulas are worked out, and the
formulas over what it copies are worked out again. One over a total of child rows (or a formula
over one) is picked whenever the total settles: a guest's order created with its lines, a line
added, changed or removed by staff, an import. A quote (`dryRun`) picks it the same way, so it
gives the figures the save stores.

**Nobody else writes the link.** A value any writer sends for it, staff included, is dropped and the
band picks it; an import and an undo keep the link they bring, as history. A public entry may not
list it as writable. A band is the column's one filler (no `copy`, `default`, `lookup` or other rule
beside it), and its number may not read, through formulas, totals or copies, what is copied through
its own link: the band would decide itself.

#### Links matched by columns

`linkBy` fills a foreign key with the one row of another table whose columns hold what this row's
hold: a lesson's progress names the learner's enrolment on its course, by the person and the
course, so the enrolment's total of lessons done counts only what was done on it. Nobody names the
row; Adminium matches it.

```json
{ "ref": "enrolment_id", "type": "fk", "references": "enrolments", "nullable": true,
  "rules": { "linkBy": { "table": "enrolments",
                         "on": [{ "column": "person_id", "equals": "person_id" },
                                { "column": "course_id", "equals": "course_id" }] } } }
```

| Field | Rule |
|---|---|
| `table` | The table the link points at. The column is a nullable foreign key to it. |
| `on` | One to three pairs: `column` of `table`, `equals` a column of this row holding the same kind of value. The `column`s are exactly a unique key of `table` (its `unique` set, or one column marked `unique`), so one row matches or none. |

The link is picked on a create and on an update that sends an `equals` column, after the copies (a
course copied in from the lesson is read the same write). A row with an empty `equals` column
matches none. When a row of `table` is made later, or its `on` columns move, Adminium picks again,
by a job, for the rows that name none and match it and for the rows that named it: at most 500 a
run, each written through the write service, so totals over the link settle and rules hear it. A
writer's own value for the link is dropped (an import and an undo keep theirs), no public entry may
list it, and no `copy` reads through it. Needs Adminium 0.4.0-rc.19 (the word `rules.linkBy`).

#### Codes that renew

A ticket's code is the door's proof. When the ticket goes to somebody else, the old code must
stop working at once, and the new holder gets one the old holder never saw. `code.renew` says
what makes a new code:

```json
{ "ref": "code", "type": "text", "nullable": true,
  "rules": { "code": { "length": 8, "renew": { "on": { "column": "holder_customer_id", "changed": true } } } } }
```

`on` is one trigger or a list of 2–3: `{ "column", "changed": true }`, any change of another
column of the row, or `{ "column", "values" }`, that column moving to one of 1–16 values (a
transfer accepted). The watched column is not a code itself, not `json` or `blob`, and a `changed`
trigger watches a column a person changes or a stamp writes (a holder stamped in as an offer is
taken renews too).

The new code is written in the same statement as the change: the old one stops as the write
commits, and every session a [token link](#a-persons-own-rows) on that column opened stops with
it. What never renews: a create (it makes a code anyway), an import or other history, a change that
sends back the value the row already holds, and a server action that writes the code itself (a
[new link](#a-rows-own-link)). A [timed move's](#timed-moves) `set` renews like any other change.
Undoing a change of hands renews once more, so neither the old code nor the one handed on works
after it; see [Undo of a move](#undo-of-a-move). A renewed code is never shown to a public caller
in the change's reply, and only to staff who may read the table.

#### Stamps

A stamp writes a value when a row is created, or when another column changes to one of a list of
values: the time a patient checked in, who took a payment.

```json
{ "ref": "checked_in_at", "type": "timestamptz", "nullable": true,
  "rules": { "stamp": { "set": "now", "on": { "column": "status", "values": ["checked_in"] } } } }
```

| Field | Rule |
|---|---|
| `set` | What is written; see the table below. |
| `on` | When: `"create"`; `{ "column", "values" }`, another column of the table and 1–16 values it must change to; `{ "column", "filled": true }`, the moment another column, a nullable one, is first filled; `{ "columns": [...] }`, whenever one of 1–8 other columns changes (a create sets them all); or a list of 2–3 of these, any of which writes the stamp. |
| `clearOnBack` | `true`: emptied again when a move marked [`undo`](#undo-of-a-move) takes the row back out of a state the stamp watches (the time an order was marked ready, when the kitchen undoes the Ready). The column is nullable, the stamp watches the table's state column, and some `undo` move leaves one of the states it watches. |
| `strict` | `true`: the value is always Adminium's, on every door and for every writer, Super Admin included: a value a create, a change, a bulk edit, a rule, the public API or an add-on sends for the column is dropped (the stamp writes it, or the row keeps what it holds), and a line of a brought file that carries one is refused, the column named, in the preview and in the run (a line that leaves it empty is stamped as its bringer). Who ticked "may be e-mailed" and when is never typed. Only history keeps its own: an app's sample data and an undo. Not with a `byOrigin` that leaves staff their own word. Needs Adminium 0.3.35. |
| `notEarlier` | `true`: never earlier than the date the column holds. When the stamp fires, the column takes the later of the two: a job's ready-by told to the customer, stamped again on approval as so many working days from now, never comes forward. An empty column takes what the stamp gives. Each stamp of the column says it for itself. A `date` or `timestamptz` column only. Needs Adminium 0.3.53. |

What a stamp writes:

| `set` | Writes | Column |
|---|---|---|
| `"now"` | The moment. | `timestamptz` |
| `"today"` | Today's date on the venue's calendar. | `date` |
| `"user-name"`, `"user-id"` | Who made the write. | `text` |
| `{ "byOrigin": { "public", "staff"? } }` | One value for a write through the public API and another for everyone else. With no `staff`, a staff write keeps the value its writer chose (a desk records how a client approved; the portal always says "portal"). Each value must fit the column. | `text` or `enum` |
| `{ "copy": column }` | Another column of the same row, as it stands at that moment: a client's first answer, kept when they edit it later. Both columns have the same type. | any |
| `{ "claim": column, "staff"? }` | A column of the signed-in person's own row (their email, their name), on a public write. `column` is a column of a table the app's people sign in as (an entry with a [`claim`](#a-persons-own-rows)). `staff` is `"user-name"` or `"user-id"`: what a staff write stamps instead. | `text` |
| `{ "addDays": { "date", "days", "map"? } }` | A date so many days after `date`, a `date` or `timestamptz` column of the row: a due date from the issue date and the terms. `days` is a number (0–3650) or a column: an `int`, or an enum or text column with `map` giving each of its values its days. | `date` |
| `{ "hashOf": { "columns", "children"?, "linked"? } }` | A fingerprint: SHA-256 over the named columns, child rows and linked rows, in a canonical form anyone can recompute. | `text` of at least 64 characters |
| `{ "addMinutes": { "minutes" or "hours", "notAfter"? } }` | The moment so many minutes or hours from now: a hold for ten minutes, an offer open for a day. The amount is a number or a whole-number setting. `notAfter` is a [moment](#moments) it never passes (an offer ends at the doors at the latest); a missing moment caps nothing. | `timestamptz` |
| `{ "deadline": { "days", "time", "notAfter"? } }` | `days` after today on the venue's calendar, at `time` (`"HH:MM"` or a text setting), but never later than `notAfter`: a transfer due in five days at 18:00, or three days before the show. | `timestamptz` |
| `{ "proved": column }` | Whether the person the row names was proved: yes when a signed-in customer's own write names themselves through `column` (their own row, by the entry's claim), and when staff make the write; no for a guest's typed address, an automation or an empty `column`. A brought file stamps nothing. `column` is a link of the table to the people's table. Needs Adminium 0.4.0-rc.5. | `bool` |
| `{ "moment": <moment> }` | A [moment](#moments) of the row or a linked row, worked out whenever the stamp fires: a stay's cancel-by, from its arrival. Read from other columns, never its own. A moment that cannot be found writes nothing. | `timestamptz` |
| `{ "addWorkingDays": { "from", "days", "map"?, "weekdays", "cutoff"?, "closures"? } }` | A date so many working days after a moment, on the venue's calendar: a print job's ready-by. See [Working days](#working-days). | `date` |

`hashOf` takes 1–24 of the row's own `columns`; up to 4 `children`, each
`{ "table", "via", "columns", "orderBy"? }`, a child table whose foreign key `via` points at this
table, read in `orderBy` order and then by key; and up to 4 `linked`, each
`{ "via", "table", "columns", "children"? }`, the row this table's foreign key `via` points at, with
its own children.

```json
{ "ref": "due_on", "type": "date", "nullable": true,
  "rules": { "stamp": {
    "set": { "addDays": { "date": "issued_on", "days": "terms",
                          "map": { "net7": 7, "net14": 14, "net30": 30, "on-receipt": 0 } } },
    "on": { "column": "status", "values": ["sent"] } } } }
```

A change is judged against the stored row, so sending a status the row already holds stamps
nothing again. A create that already holds one of the values (a walk-in written as checked in)
is stamped too. A stamp wins over a value the writer sent. Between its moments a stamped column
is Adminium's, and a value a writer sends there is dropped, with two exceptions for staff: an
`addDays` date (the desk may still move a due date) and a `byOrigin` column with no `staff`
value. A `byOrigin` value that is itself `now`, `today`, `user-name` or `user-id` writes what that
stamp would.

A public write stamps like any other write, except `user-name` and `user-id`: a browser key is
nobody, so they write nothing. What it knows of the person is their own signed-in row, which is
what `claim` reads. For an automation, `user-name` is the rule's name. Sample data, an app's seed
rows and undo stamp nothing, since a stamp of today's time over history would be false.

A file somebody brings in is different: each line is their own create or their own change. A
stamp is written into a column the line leaves out or leaves empty, as it would be for a save
(`now` is the moment of the import, `user-id` and `user-name` are the person who brought the
file, a `byOrigin` column gets its `staff` value). So a role that may not write `received_at`
still brings a list of enquiries in, and each row says when it arrived. A value the line does
carry is kept, where a save would lose it to the stamp: the day an old enquiry really came is
the file's to say. Whether the person may say it is their role's create limit, which refuses a
file that carries a column they may not give a new row. A line that changes a stored row (an
import that updates the rows it matches) fires the stamps a change by hand would, against the
row as stored: moving a status stamps its moment once, and the same file brought in again
stamps nothing. A stamped column takes
no `copy`, `default`, `sequence`, `format`, `code`, `rollup`, `formula`, `lookup`, `band` or `perNight` as
well, and a stamp watches a column other than its own.

A stamp that works out a moment again whenever what it reads changes: a stay may be cancelled
free until 48 hours before 15:00 on its arrival day, and moving the arrival moves the deadline.

```json
{ "ref": "cancel_by", "type": "timestamptz", "nullable": true,
  "rules": { "stamp": {
    "set": { "moment": { "column": "arrive", "time": { "table": "settings", "column": "arrive_from" },
                         "minus": { "hours": { "table": "settings", "column": "cancel_hours" } } } },
    "on": { "columns": ["arrive"] } } } }
```

An offer that lasts as many hours as the settings row says, but never past the show's doors:

```json
{ "ref": "offer_until", "type": "timestamptz", "nullable": true,
  "rules": { "stamp": {
    "set": { "addMinutes": { "hours": { "table": "settings", "column": "offer_hours" },
                             "notAfter": { "column": "doors_at", "via": "event_id" } } },
    "on": { "column": "status", "values": ["offered"] } } } }
```

#### Working days

`addWorkingDays` writes the date so many working days after an order comes in: the shop's working
week and its daily cut-off kept as its own settings, its closures kept in a table.

```json
{ "ref": "ready_by", "type": "date", "nullable": true,
  "rules": { "stamp": {
    "set": { "addWorkingDays": { "from": "received_at", "days": "service",
                                 "map": { "standard": 3, "express": 1 },
                                 "weekdays": "working_days", "cutoff": "cutoff",
                                 "closures": { "table": "closures", "from": "starts_on",
                                               "to": "ends_on", "active": "active" } } },
    "on": { "columns": ["received_at", "service"] } } } }
```

| Field | Rule |
|---|---|
| `from` | `"now"`, or a `date` or `timestamptz` column of the row other than the stamp's own. |
| `days` | A number (0–3650), or a column: an `int`, or an enum or text column with `map` giving each of its values its days. More than 400 working days is refused (`out-of-range`, on the days' column). |
| `weekdays` | The working week: 1–7 of `"mon"` … `"sun"`, each once; or the key of a `string` [setting](#settings) the app declares, holding the days as a comma list (`"mon,tue,wed,thu,fri"`), which the shop changes on its settings page. |
| `cutoff` | Optional: the time of day after which an order counts from the next working day, `"HH:MM"` on a 24-hour clock, or the key of a `string` setting holding one. |
| `closures` | Optional: a table of the app with a `date` column the closure starts on (`from`) and one it ends on (`to`), both included, and optionally a `bool` column (`active`) that switches a row off. |

**The count.** The order is **received** on the venue's day of `from` when that day is a working day
and `from` is before the cut-off (or `from` is a date with no time of day, or there is no cut-off);
otherwise on the next working day. The date is the `days`-th working day **after** the received
day; `0` is the received day itself. A working day is a day of the working week that no active
closure covers. With a 14:00 cut-off and a Monday-to-Friday week, 3 days from a Friday at 13:59 is
the Wednesday, from 14:01 the Thursday, and from a Saturday at 10:00 the Thursday; a bank holiday
Monday in the closures pushes each a day. A print job received on Wednesday 5 August 2026 at 10:20
is ready on Monday 10 August, or on Thursday 6 August as express.

**Days a formula works out.** `days` (or `from`) may be a [formula](#formulas) column of the row,
and the stamp may fire when one changes (`"on": { "columns": ["turnaround_days"] }`): it is then
worked out once the formulas are, on a create and on a change, so a job's standard or express days
plus a day for each change asked count as the formula says. When the formula reads a total of
child rows (a count of the proofs asked to change), adding, changing or removing one of those rows
counts the date again, as the row's own change would; an import of history and an undo never do.
Needs Adminium 0.3.44.

**The venue's clock.** `from` is read on the venue's clock (the connection's time zone), so across a
clock change the day an order lands on is the one on the shop's wall, whatever zone the server runs
in.

**Settings.** A setting the week or the cut-off names is read when the row is written: the value the
shop saved, else the default the app declares. A saved value that is not a week or a time is read
as the app's default for it; with no readable default the write is refused (`422` with the code
`unreadable-setting` on the stamp's column), never counted in calendar days.

**Closures.** The closures are read in the write itself, over 800 days from the day of `from`: a
closure added a moment ago counts for the next order, and a quote reads the same rows the save
reads. A date further than that is refused (`out-of-range`).

It fires as any stamp does: on a create, when a column moves to a value (the ready-by counted again
from `"now"` when the proof is approved), or whenever the columns it reads change. A writer's value
for it is dropped for a guest; staff may still move the date by hand, as with `addDays`, until the
stamp fires again.

### Moments

Every rule that reads a point in time reads it as a **moment**: a move allowed only after or
before a time, a move Adminium makes when a time passes, a deadline a stamp writes, a public change
open only inside a window, a hold that lasts until a time. A moment is a date or time column of the
row, or of the row one of its links points at, at a wall time of the venue's day, shifted by an
amount, with fallbacks when its column is empty.

```json
{ "column": "starts_at", "via": "event_id", "minus": { "minutes": 30 } }
```

| Field | Rule |
|---|---|
| `column` | A `date` or `timestamptz` column: this row's own, or the linked row's with `via`. |
| `via` | A foreign key of this row: the moment is read from the row it points at. One link, never two. |
| `time` | The wall time on the column's day, on the venue's clock; a `date` column needs one. `"HH:MM"`; a `text` setting `{ "table", "column" }` holding one; the venue's opening or closing hour that weekday, `{ "hours": { "table", "weekday", "open"?, "opens"?, "closes" }, "edge": "opens" or "closes" }`; or a time kept on the row itself, `{ "column" }` (a guest's arrival time on their stay). |
| `plus`, `minus` | A shift forward or back, not both: exactly one of `minutes` (up to 1,000,000), `hours` (up to 16,666) or `days` (up to 36,600), each a number or a whole-number setting. |
| `or` | 1–3 fallback moments of the same shape (without their own `or`), read in turn when this one's column is empty: an event's own refund deadline, else seven days before it starts. |

Minutes and hours are elapsed time: 48 hours before 15:00 is 48 real hours, whatever the clocks
did. Days are calendar days at the same wall time: 7 days before 20:00 is 20:00. A day the hours
table marks closed, or has no row for, ends at midnight. A moment whose column is empty, whose
linked row is missing, or whose setting cannot be read, is no moment at all, and the rule reading
it says what that means: a move waiting for it is refused, a deadline capped by it is not capped.

A time kept on the row (`{ "column" }`) is a `text` column of at least 5 characters holding
`HH:MM` (`H:MM` and the database's `HH:MM:SS` read too). Every column a moment reads that way is
checked when it is written: a value that does not read as a time of day ("9pm") is refused `422`
`VALIDATION_FAILED` with the code `format`, on every door. The moment is compared with the clock
the write reads under its locks, or with the time a staff device says a scan was made (see
`occurredAt` in the [REST API](/reference/rest-api/)).

### Capacity

`capacity` limits how much of a pool a table's rows may take: the guard behind a booking form, a
ticket shop and a hotel's rooms. A rule names its pool one of three ways:

| Kind | The pool | Example |
|---|---|---|
| `slot` (the default) | Rows add up per start time. | Tables in a restaurant, orders in a pickup slot. |
| `parent` | Rows take from a limit held on the row they point at. | Tickets of a type, today's portions of a dish, the uses of a code. |
| `night` | A row takes one unit on every night of its stay, from a pool counted in another table. | Rooms of a type, a hotel's parking spaces. |

`capacity` is one rule, or a list of up to three (a pool per room type and a pool per room on the
same stays). A table has one slot rule at most. Numbers can be literal, or read from the app's
[one-row settings table](#values-from-elsewhere) as `{ "table": "<ref>", "column": "<ref>" }`, so a
venue can change them without a new release. Every table a rule names is one of the app's own, by
its short ref; columns of a row reached through a foreign key (`via`) are named plainly.

Which rows count is said by `countWhere`: `{ "column", "values", "via"? }`, only rows whose column
holds one of the values (a cancelled order holds nothing), or a list of two, one on the row and one
on the row it belongs to (a ticket's status and its order's), `via` being the foreign key to that
owner. A rule reads through one owner only: every `via` of its conditions, hold and day names the
same foreign key.

Give the foreign keys a limit counts by [`index: true`](#columns), so the count under the limit's
lock reads the rows it needs rather than the whole table.

#### Slot limits

```json
"capacity": {
  "slot": "pickup_at", "amount": 1, "perSlot": { "table": "settings", "column": "orders_per_slot" },
  "slotMinutes": 15,
  "countWhere": { "column": "status", "values": ["placed", "confirmed", "preparing", "ready"] },
  "hours": { "table": "opening_hours", "weekday": "weekday", "open": "open", "opens": "opens", "closes": "closes" },
  "closures": { "table": "closures", "from": "from_date", "to": "to_date", "active": "active" },
  "pauses": { "table": "slot_pauses", "slot": "slot_at", "active": "active" },
  "windowDays": 7, "noticeMinutes": 20
}
```

| Field | Required | Rule |
|---|---|---|
| `kind` | no | `"slot"`, or left out. A rule with no `kind` is a slot rule, and reads exactly as it always has. |
| `slot` | yes | The `timestamptz` column holding each row's time. |
| `amount` | yes | How much a row takes: an `int` column (a party size), or a number from 1 to 1000. A column a guest asks [availability](#availability) about needs a largest value, `validation.max`. |
| `perSlot` | yes | How much one slot holds. A non-negative integer, or a settings reference. |
| `slotMinutes` | yes | Slot length in minutes, or a settings reference; at least 1. |
| `countWhere` | no | Which rows count (above). |
| `windowDays` | no | How many days ahead bookings are open. |
| `opens`, `closes` | no | `"HH:MM"`, or a settings reference. Not with `hours`. |
| `hours` | no | Weekly hours in place of `opens` and `closes`: `{ "table", "weekday", "open"?, "opens", "closes" }`, one row per weekday. `weekday` is an enum of exactly `mon` … `sun`, `opens` and `closes` are `text` columns holding `HH:MM`, `open` a bool. |
| `closures` | no | Days the venue is closed, `{ "table", "from", "to", "active"? }`, `from` to `to` included (`date` columns). |
| `pauses` | no | Slots the venue has paused (a kitchen that is full): `{ "table", "slot", "active"? }`, `slot` a `timestamptz`. |
| `noticeMinutes` | no | How many minutes ahead a guest's slot must be. Staff are never held to it. |
| `resource` | no | A column (a table, a room): the limit applies per value of it too. |
| `cancelHours` | no | Until how many hours before its time a guest may still cancel through the public API. Staff are never held to it. |
| `hold` | no | Rows count only while their hold lasts; see [Holds](#holds). |

The slots of a day run on the grid from opening. With an `hours` table the day is
`[opens, closes)`: the last slot starts before closing. With plain `opens` and `closes`, a slot
also ends by closing.

#### Parent limits

```json
"capacity": {
  "kind": "parent", "via": "ticket_type_id",
  "size": { "column": "quantity" },
  "countWhere": [{ "column": "status", "values": ["valid", "offered", "checked_in"] },
                 { "column": "status", "values": ["held", "paid"], "via": "order_id" }],
  "window": { "opens": "sales_open_at", "closes": "sales_close_at" },
  "perWrite": { "max": 6, "within": "order_id" },
  "also": [{ "via": "event_id", "size": { "column": "sell_limit" } }],
  "hold": { "column": "held_until", "states": ["held"], "via": "order_id" }
}
```

| Field | Required | Rule |
|---|---|---|
| `kind` | yes | `"parent"`. |
| `via` | yes | The foreign key to the row holding the limit. A row with it empty is left out of this rule. |
| `size` | yes | How many the pool holds: a number, a settings reference, or `{ "column" }`, a number column of the row `via` points at (empty there: no limit). With `{ "column", "onDay" }`, `onDay` a `date` column of that row, the number holds only on that venue day and any other day has no limit (today's portions); it needs `day`. |
| `amount` | no | How much a row takes: an `int` column of the row, or a number. Absent: one. |
| `countWhere` | no | Which rows count (above). |
| `window` | no | `{ "opens"?, "closes"? }`: `timestamptz` columns of the parent a sale must fall between (empty: no bound). |
| `perWrite` | no | `{ "max", "within" }`: at most `max` (a size, as above) per row of `within`, a foreign key of this row (up to six tickets an order). |
| `also` | no | 1–2 wider pools the same rows also take from: `{ "via", "size" }`, where `via` is another foreign key of the row and `size` a size of the row it points at, or `{ "via", "column" }` one more hop away (a room's cap across its ticket types). |
| `day` | no | Count only the rows of the same venue day as this time: a `timestamptz` column, or `{ "column", "via"? }` on the owner. |
| `lockBy` | no | The column whose value names the lock: `via`, or a wider pool's `via` that is itself a `copy` through `via`. Absent: one lock for the whole table. |
| `hold` | no | See [Holds](#holds). |
| `reserved` | no | `{ "states", "via"? }`: counted states whose places are kept back from the public while staff decide what to do with them (a refunded ticket held for the waitlist). Not a held state. |

#### Night limits

```json
"capacity": [{
  "kind": "night", "from": "arrive", "to": "depart",
  "countWhere": { "column": "status", "values": ["booked", "in_house"] },
  "pool": { "via": "room_type_id",
            "count": { "table": "rooms", "column": "room_type_id",
                       "outOfService": { "table": "room_blocks", "room": "room_id", "from": "from_date", "to": "to_date", "active": "active" } },
            "fits": { "column": "sleeps" },
            "given": { "via": "room_id", "column": "room_type_id" } },
  "nights": { "min": 1, "max": 28, "aheadDays": 365 },
  "arrived": { "states": ["in_house"] }
}]
```

A stay takes one unit on every night from its arrival to the day before it leaves.

| Field | Required | Rule |
|---|---|---|
| `kind` | yes | `"night"`. |
| `from`, `to` | yes | The arrival and the departure: `date` columns of the row, or `{ "via", "column" }` of the row it belongs to (an extra's nights are its stay's). |
| `countWhere` | no | Which rows count (above). |
| `pool` | yes | Either the rows of another table: `{ "via", "count": { "table", "column", "outOfService"? }, "fits"?, "given"? }`, the rows of `count.table` whose `column` points where the row's `via` points (the rooms of a type); or one unit per row pointed at, or a number of that row: `{ "via", "size": 1 or { "column" }, "outOfService"? }` (a room holds one stay a night; an extra's parking spaces). |
| `pool.count.outOfService`, `pool.outOfService` | no | `{ "table", "room", "from", "to", "active"? }`: rooms out of service between two dates, `room` a foreign key to the counted rows. They are taken off the pool on those nights. |
| `pool.fits` | no | `{ "column" }`: a number column of the pool's row a stay's guests must fit (how many a type sleeps). It filters what [availability](#availability) offers; to refuse a stay with too many guests, use the entry's [`agrees`](#a-create-with-its-child-rows). |
| `pool.given` | no | `{ "via", "column" }`: when the row's `via` link is set (a room given), it counts against that row's `column` instead (the room's type, not the one booked). |
| `nights` | no | `{ "min"?, "max"?, "minByArrival"?, "aheadDays"? }`: the shortest and longest stay (a stay is at least one night), a shortest stay per arrival weekday (`{ "fri": 2 }`, 1–60), and how many days ahead a stay may start. |
| `hold` | no | See [Holds](#holds). |
| `arrived` | no | `{ "states", "via"? }`: the counted states of a stay whose guest has arrived. A change of such a stay (another room, another type, other dates) is judged from the venue's today on; the nights already slept are never judged again, so a room closed last night takes nothing from a guest moved today. Extras whose nights come from the stay are judged the same way. |

Parent and night availability for guests read the pool's rows, so the key also needs a plain
read entry on the pool's table (the ticket types, the room types).

#### Holds

A **hold** makes a row count only for a while: an order a guest is paying for keeps its tickets
for ten minutes, and gives them back when it lapses.

```json
"hold": { "column": "held_until", "states": ["held"] }
```

| Field | Rule |
|---|---|
| `column` | When the hold ends: a `timestamptz` column of the row (or of its owner, with `via`) that a [stamp](#stamps) writes, never one a guest writes. Or `{ "column", "via", "or"? }`: a moment of a linked row, `via` a foreign key of the row the hold reads, and `or` 1–2 fallbacks `{ "column", "via"? }` read when the link is empty (a waitlist offer's end, else the order's own). |
| `states` | 1–8 counted states in which the row is held. A row in one of them counts only until its hold ends; a row in any other counted state counts whatever its old hold says (a paid order). |
| `via` | The owner the states and the column are read on. |

One live hold per buyer. A public create sends `replaces`, the page's own-link session for the
hold it takes the place of (a checkout changed before it was confirmed): that hold is let go in the
same write, and the session moves to the new hold. A verified signed-in person's other holds are
let go the same way. A [dry run](#dry-runs-price-checks-and-retries) takes `replaces` too, and
judges the places as if the old hold were gone, letting nothing go. Letting a hold go writes its
end directly, with no rule run on that write, so nothing may watch a hold's end column: no stamp,
code renewal or followed copy is set off by it.

A row that leaves a hold state (a waitlist claim) counts the places kept back by `reserved` as
staff do, so a returned place offered on is not counted twice.

#### How a limit is judged

A write that adds to what a pool counts is judged inside its transaction, under a named lock (a
slot limit's per venue day, a parent limit's per `lockBy` value, a night limit's per table), so two
writers never both take the last place. A writer waits at most 10 seconds for another's lock, then
is answered `409` `CAPACITY_BUSY` (or `NUMBER_BUSY`) to try again. A bulk edit cannot move a row
whose limit needs a lock (`409` `CONFLICT`, `details.reason: "CAPACITY_ONE_AT_A_TIME"`), nor can a
public batch (`400` `PUBLIC_WRITE_REFUSED`); an import records history, and is not judged.

Staff are refused `409` `CAPACITY_FULL`, with `details` naming the rule's kind, the column, the
pool (`key`, `at`) and `left`, the places that were left before the write; a place the venue does
not offer is refused with a reason (out of range, out of hours, closed, paused, not on sale, too
many). A guest is told `PUBLIC_SLOT_FULL`, `PUBLIC_SOLD_OUT` or
`PUBLIC_NO_ROOM` (with the `night`), never how full anything is; see
[Error codes](/reference/errors/). Sample rows count against real availability like any other.
For the whole picture, see [Booking rules and limits](/guides/apps/booking-rules/).

### Booking

`booking` books a person's time rather than seats: each row takes a resource (a clinician) for its
own length, and two counted rows of one resource may never overlap. The time must also fall
inside that resource's hours, off their break, on the booking grid and outside any closure.
Capacity adds up a party per start time; booking forbids overlap per resource. They answer
different questions, so a table has one or the other, never both.

Every table the rule names is one of the app's own, by its short ref. A number can be literal or
read from the settings table as `{ "table", "column" }`, as in [Capacity](#capacity). For how the
pieces fit together, see [Booking rules](/guides/apps/booking-rules/).

```json
"booking": {
  "start": "starts_at", "minutes": "minutes", "resource": "clinician_id", "kind": "visit_type_id",
  "countWhere": { "column": "status", "values": ["booked", "checked_in", "seen"] },
  "eligible": { "table": "clinician_visit_types", "resource": "clinician_id", "kind": "visit_type_id",
                "order": { "table": "clinicians", "column": "position", "active": "active", "public": "online" } },
  "hours": {
    "practice": { "table": "opening_hours", "weekday": "weekday", "opens": "opens", "closes": "closes",
                  "breakStart": "break_start", "breakEnd": "break_end", "open": "open" },
    "own": { "table": "clinician_hours", "resource": "clinician_id", "weekday": "weekday",
             "opens": "opens", "closes": "closes" }
  },
  "closures": { "table": "closures", "from": "from_date", "to": "to_date", "resource": "clinician_id" },
  "grid": { "table": "settings", "column": "grid_minutes" },
  "windowDays": 60,
  "noticeMinutes": 120,
  "cancel": { "hours": 24, "mode": "flag", "flag": "late_cancel",
              "when": { "column": "status", "to": "cancelled" } }
}
```

| Field | Required | Rule |
|---|---|---|
| `start` | yes | A `timestamptz` column: when the row starts, read in the venue's time zone. |
| `minutes` | yes | An `int` column: how long the row lasts. Usually a `copy` from the kind. |
| `buffer` | no | An `int` column: minutes kept clear after the row, such as clean-up. It must be a `copy` from the kind with `"mode": "always"`. Two rows' times and buffers never overlap. Hours ask only of `minutes`, so a buffer may run past closing or into a break. Needs Adminium 0.3.71. |
| `resource` | yes | A foreign key: whose time the row takes. Left empty on a create, it means anyone: Adminium picks a free person, by `anyone` or else the first in `eligible.order`. |
| `kind` | yes | A foreign key: what the row is, which decides who may be booked for it. |
| `countWhere` | yes | `{ "column", "values" }`: only rows whose column holds one of these values take time (a cancelled visit takes none). Each value must fit the column. |
| `eligible` | yes | Who does what: `{ "table", "resource", "kind", "order"? }`, a link table whose two foreign keys point where the row's `resource` and `kind` point. A person with no link row for a kind is never booked for it. |
| `eligible.order` | no | `{ "table", "column", "active"?, "public"? }`, kept on the table `resource` points at. `column` is a number: the order in which "anyone" picks. A person whose `active` bool is false is never booked; one whose `public` bool is false is never booked through the public API. |
| `hours.practice` | yes | Weekly hours: `{ "table", "weekday", "opens", "closes", "breakStart"?, "breakEnd"?, "open"? }`, one row per weekday. `weekday` is an enum of exactly `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun`, in that order. The times are `text` columns holding `HH:MM`. A break names both its start and its end. `open` is a bool. |
| `hours.own` | no | A person's own weekly hours, the same shape plus `resource`, a foreign key to the person. A person with rows here follows them every day, and a weekday with no row is a day off. A person with none follows the practice's hours. |
| `hours.own.within` | no | `"practice"`: the practice's hours cap the person's own. The later opening and the earlier closing apply, both breaks hold, and a day the practice is shut is shut. Without it, a person's own hours replace the practice's. Needs Adminium 0.3.71. |
| `closures` | no | Dated closures: `{ "table", "from", "to", "resource"?, "active"? }`. `from` and `to` are `date` columns. `resource` must be nullable: an empty one closes for everyone. `active` is a bool. |
| `busy` | no | Up to four tables of times a person is away: `{ "table", "resource", "start", "end", "countWhere"?, "engine"? }`. See below. Needs Adminium 0.3.71. |
| `anyone` | no | How "anyone" is given a person: `{ "pick", "made"?, "flag"? }`. See below. Without it, the first free person in the order. Needs Adminium 0.3.71. |
| `sync` | no | Bookings out to, and busy times in from, each person's connected calendar: `{ "when", "calendarName", "title", "detail"? }`. See below. Needs Adminium 0.3.71. |
| `grid` | yes | The minutes between bookable starts, counted from the opening time. At least 1. |
| `windowDays` | no | How many working days ahead a booking may be made. |
| `windowFor` | no | Who the window holds: `"everyone"` (the default) or `"guests"`, which leaves staff free to book further ahead. Needs Adminium 0.3.71. |
| `placedFrom` | no | Up to eight states that take no time, such as an offer. A row moving from one of them into a counted state is judged as a new booking: hours, closures, who is offered, the window and a guest's notice. Without it, a row counted again is asked only about overlap. Needs Adminium 0.3.71. |
| `noticeMinutes` | no | How far ahead a public booking must be. Staff are never held to it. |
| `cancel` | no | Late cancellation: `{ "hours", "mode", "flag"?, "when" }`. See below. |

`cancel.when` is `{ "column", "to" }`: a cancellation is a change of the `countWhere` column to a
value that does not count. Inside `hours` of the start, `mode: "refuse"` turns a guest's
cancellation away, and `mode: "flag"` lets it through and sets `flag`, a bool column of the table,
whoever cancels. `flag` is required with `"flag"` and not allowed with `"refuse"`. A guest can never
move a booking, or change its person, inside the window, in either mode. Staff are never refused.

A `busy` source is a table of times a person is away, such as part-day time off. `resource` is a
foreign key to the person, and `start` and `end` are `timestamptz` columns, so one row may run for
days. A new time may not touch one, for staff or guests. A busy time never moves or refuses a
booking already there: a counted row that keeps its start and person is held only to any time it
newly takes. With `engine: { "account": <text column> }` the rows are Adminium's own, a connected
calendar's: the table must be `"private": true`, needs no `belongs`, and no person can write it.
One source at most may say `engine`.

`sync` needs a `busy` source with `engine`, and a resource table with
[`connectedAccounts`](#tables). An event carries a title, a start, an end and the venue's zone, and
nothing else: no attendee, place, description or reminder, and the buffer stays out.

- `when` is `{ "column", "values" }`: the states that go out. Name them, because a counted state may
  not be one for a calendar: a booking still being paid for holds its time and is on nobody's phone.
- `calendarName` is the calendar Adminium makes, as text or `{ "table", "column" }` of the settings
  row.
- `title` is `{ "service", "person"? }`, each a text column or `fk.column` one link away.
- `detail` is `{ "default", "max" }`, each `"first-name+initial"` or `"none"`. `max` is the most a
  person's own setting may choose. Without it, first name and initial ("Ava R.", or "Cher" for a
  one-word name). The morning after a visit the title becomes the service alone, and when a person
  is forgotten or erased, every event of theirs is written again without the name.

`anyone.pick` is `"order"`, `"even"`, or `{ "column" }`, an enum of those two on the kind's table,
so each kind can choose. `even` gives the time to the free person with the fewest counted rows that
day, then the one whose last row was made longest ago (`made`, a `timestamptz` of this table,
required unless the pick is `"order"`), then the order. `flag` is a bool of this table that Adminium
sets: true when it picked the person, false once a write names one. No writer can set it. A booking
moved with its person emptied keeps that person when they are free.

Nothing may start in the past, with one exception: staff may create a walk-in in the slot that
holds the current time, when its status is a counted value other than the first in `countWhere`
(`checked_in` rather than `booked`).

The public API answers a clash with `PUBLIC_SLOT_FULL`; a time outside hours, on a closure,
beyond the window or with nobody offered for the kind with `PUBLIC_WRITE_REFUSED`; and a guest's
late move, or a late cancellation in `refuse` mode, with `PUBLIC_TOO_LATE`. An
[`availability`](#public-access) entry on a booking table lists the free times of a day, or a
strip of days, for a kind.

### A resource and a time

`occupies` is the plain rule beside [Booking](#booking): a row takes a resource for a time, and no
two counted rows of one resource overlap. A showroom bay booked from two to three is not booked
again at half past two; a demo van is out once a day. It has no kinds of visit, nobody to pick, no
grid and no window. Use `booking` when people are booked for visits, and `occupies` for everything
else that can be taken twice by mistake. Needs Adminium 0.3.28.

```json
"occupies": {
  "resource": "space_id", "start": "starts_at", "minutes": "minutes",
  "countWhere": { "column": "state", "values": ["tentative", "confirmed"] },
  "hours": { "table": "space_days", "resource": "space_id", "weekday": "weekday",
             "opens": "opens", "closes": "closes" }
}
```

| Field | Required | Rule |
|---|---|---|
| `resource` | yes | What is taken: a column of the table, usually a foreign key. Or two of them, `["teacher_id", "room_id"]`, for a row that takes both at once (needs Adminium 0.4.9); see below. |
| `start` | one of `start`, `day` | A `timestamptz` column: when the row starts, read in the venue's time zone. Comes with `minutes` or `end`, one of the two. |
| `minutes` | with `start` | An `int` column: how long the row lasts. |
| `end` | with `start` | A `timestamptz` column: when the row ends. It must be after the start. |
| `day` | one of `start`, `day` | A `date` column: the row takes the whole day. Takes no `minutes` and no `end`. |
| `until` | no, with `day` | A `date` column, usually nullable: the last day the row takes, so the row is a span of whole days from `day` to `until`. Empty in a row means the span has no end. Takes no `hours` and no `shared`. |
| `countWhere` | no | `{ "column", "values" }`: only rows whose column holds one of these values take the resource (a cancelled booking takes nothing). Without it every row counts. |
| `hours` | no | The resource's week: `{ "table", "resource", "weekday", "opens"?, "closes"? }`, a table of the app with one row per weekday the resource works. `resource` names what the row's `resource` names; `weekday` is an enum of exactly `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun`, in that order. `opens` and `closes` are `text` columns holding `HH:MM`, both or neither. |
| `shared` | no | `true`: rows may share the resource's time, and only its `hours` are judged (a crew does several jobs on a day it works, and none on its day off). Needs `hours`. |

A row with no resource, or no time yet, takes nothing and is not judged: a visit can wait for its
day. A row that ends as another starts does not overlap it. A timed row may run past midnight and
lasts 30 days at most.

With `hours`, a weekday the resource has no row for is a day it does not work. A timed row must
also lie inside the weekday's `opens` and `closes`, when the rule names them. A resource with no
rows in the table at all keeps no week and is held to none, so a crew made a minute ago can be
booked before its days are written down.

With `until`, a row takes every day from its `day` to its `until`, and both ends count: a cover
that ends on the 14th and another of the same person that starts on the 14th overlap, and the
second is refused. Start it on the 15th instead. A row whose `until` is empty runs "until further
notice": it overlaps every later row of its resource, and a second open-ended row. An `until`
before its `day` is refused with `BOOKING_OUT_OF_RANGE`. A span can be as long as you like.

```json
"occupies": { "resource": "owner_id", "day": "starts_on", "until": "ends_on" }
```

A row can take two resources for the same time: a class takes its teacher and its room. Name both
columns. Each is judged on its own, under its own lock, so a row that names no room still takes its
teacher, and a change that only puts another teacher on the class asks for that teacher's time and
not again for the room's. Two resources are judged for overlap alone: `hours` and `shared` go with
one `resource`.

```json
"occupies": {
  "resource": ["teacher_id", "room_id"], "start": "starts_at", "end": "ends_at",
  "countWhere": { "column": "state", "values": ["planned", "taught"] }
}
```

The refusal of such a row says which of the two is taken: `details.resource` is `teacher_id` or
`room_id`.

The refusal names the column and nothing of the row in the way: not its key and not its days,
because the person writing may not be allowed to read that row.

A write that overlaps is refused with `BOOKING_TAKEN` (409), one on a day the resource does not
work with `BOOKING_CLOSED` (409), one outside the opening times with `BOOKING_OUT_OF_HOURS` and one
whose time cannot be read or is too long with `BOOKING_OUT_OF_RANGE` (both 422). The public API
answers as it does for a booking. Two writers of one resource take turns, so two requests for the
same hour cannot both win. As on a booking table, rows are written one at a time: a batch of
new rows, or a batch change that could move a row's time or resource, is refused. A create of
one row may carry a retry key (`clientKey`), on this table and on a booking table: it is placed
under the same lock and judged by the same rule, the same key again answers the row the first
made, and another key for a time that is taken is refused `BOOKING_TAKEN`. A create with rows
below it is still refused (`CAPACITY_ONE_AT_A_TIME`) when the row that takes the time is its root.

A row of this table (or of a booking table) may itself be a row **below** a staff create: a batch
with its machine booking and the stock it takes, sent as one write. The booking is placed as a
single create places it: the resource's lock (a booking's day) is named from the values it is sent
with, beside the write's other locks, and it is judged under that lock inside the write, against
the rows already there and the tree's own rows of that table. A time that is taken refuses the
whole write (`BOOKING_TAKEN`, with `details.relation` and `details.row` naming the row), and
nothing is written. The row must carry its resource and its time as sent: one that only a fill or
a copy gives them, a quote of such a write, and a guest's are refused `CAPACITY_ONE_AT_A_TIME`.
Needs Adminium 0.3.44.

### A weekly timetable

`timetable` sits on a table of dated rows (the classes of a studio) and makes them from a table of
weekly slots: one row a slot a week, so many weeks ahead, on the venue's clock. It keeps the rows to
come in step with their slot, leaves alone what somebody changed by hand, and writes down each row it
could not make. Needs Adminium 0.4.9. An app's word only, never an add-on's.

```json
"timetable": {
  "slots": { "table": "weekly_classes", "link": "slot_id", "day": "slot_on",
             "weekday": "weekday", "starts": "starts", "minutes": "minutes",
             "from": "from_on", "until": "until_on", "active": "active", "place": "location_id" },
  "time": { "start": "starts_at", "end": "ends_at", "byHand": "time_by_hand" },
  "carries": [
    { "byHand": "room_by_hand", "columns": [{ "column": "room_id", "from": "room_id" }] },
    { "byHand": "places_by_hand", "columns": [{ "column": "places", "from": "places" }] },
    { "byHand": "kind_by_hand", "columns": [{ "column": "class_type_id", "from": "class_type_id" }], "kept": true }
  ],
  "person": { "column": "teacher_id", "from": "teacher_id", "usual": "usual_teacher_id" },
  "ahead": { "table": "settings", "column": "weeks_ahead" },
  "state": { "column": "state", "open": "planned", "cancelled": "cancelled" },
  "held": ["booked", "waiting"],
  "place": "location_id",
  "closures": { "table": "closures", "from": "from_on", "to": "to_on", "active": "active", "place": "location_id" },
  "refusals": { "table": "classes_not_made", "link": "slot_id", "day": "slot_on", "reason": "reason",
                "reasons": [{ "resource": "teacher_id", "value": "teacher" }, { "resource": "room_id", "value": "room" }],
                "other": "other", "detail": "detail", "seen": "seen" },
  "refresh": ["teacher_id"],
  "rules": [
    { "column": "cancel_until", "neverEarlier": true,
      "hoursBefore": [{ "via": "class_type_id", "column": "cancel_hours" },
                      { "via": "location_id", "column": "cancel_hours" },
                      { "table": "settings", "column": "cancel_hours" }] }
  ]
}
```

| Field | Required | Rule |
|---|---|---|
| `slots` | yes | The table of weekly slots, and in it: `weekday` (an enum of exactly `mon` to `sun`, in that order), `starts` (a `text` column holding `HH:MM`), `minutes`, and if the app has them `from` and `until` (dates, an empty one is no bound), `active`, `since` (a change of the slot holds from this day; rows of earlier days are left as they are) and `place`. `link` and `day` are columns of this table: the slot a row came from, and the day of the slot it stands for. Both are nullable and unique together. |
| `time` | yes | The row's `start` and `end` (`timestamptz`), and the yes or no that says somebody changed its time (`byHand`). |
| `carries` | no | What else a slot gives its rows, in groups of columns, each with its own `byHand` mark. `kept: true` also leaves a group alone while somebody is in the row. |
| `person` | no | Who is there (`column`, taken from the slot's `from`), and who usually is (`usual`, nullable). |
| `ahead` | yes | How many weeks ahead rows are made: 1 to 52, or a setting. |
| `state` | yes | The row's state column, the state it is made and changed in (`open`), and `cancelled`. |
| `held` | yes | One to four `int` columns that count people in the row (booked, waiting). Somebody is in it while one is above none. |
| `closures` | no | Days with no rows: `from` and `to`, both counted, and if the app has them `active` and `place`. A closure with no place closes every place. With `place`, name the row's `place` and `slots.place` too. |
| `refusals` | yes | Where a row that could not be made or moved is written down, once a slot and day (unique together): the `reason` for each resource the rows take ([`occupies`](#a-resource-and-a-time)), or `other`; in `detail` the name and time of what is in the way, when it is at the same place. |
| `refresh` | no | Links whose copies (`copy` with `mode: "always"`) are read again on every row to come, with the copies through what those fill: a teacher's pay rule, and its figures. |
| `rules` | no | Columns worked out on every row; see below. |

**A run compares, it does not remember.** On a new day, and whenever something the word reads is
written, one job per connection compares the slots with the rows and writes what differs, one row a
write, through the same rules as any save: the teacher and the room under their locks, places,
states, the rows that follow. The audit log says "Timetable". A run that finds nothing to do writes
nothing.

**What it does with a slot that changes.**

- Another time: every row to come moves, with or without people in it. One whose time was changed by
  hand stays.
- Another weekday: an empty row moves to the new day of its week. One somebody is in stays on its day.
- Switched off, ended, or a day that is closed: an empty row is deleted, or cancelled while other rows
  still name it. One somebody is in stays until a person cancels it, or the last person takes their booking back. If the slot or the day opens again,
  the empty ones are made again.
- A slot has one row a week. A week that has one already, a cancelled one too, gets no second: a
  cancelled class never comes back.
- A row that has started is never touched, and none is made or moved into the past.
- A stand-in (`column` differs from `usual`) stays when the slot gets another person; only `usual` changes.

**What was changed by hand.** Anybody's change of a column a slot carries sets the mark of its group, in
the same save. Clear the mark, and the slot has the group back. The mark guards the columns, not the
row: an empty row of an ended slot goes all the same.

**What cannot be made** (the teacher or the room is taken) is written down and tried again at every run;
a row that could not move stays where it was. The note goes once the row is made.

**A clock change** leaves a class at six in the evening at six. A time the clocks skip is the hour after,
one they pass twice is the first. The length is counted in real minutes.

`rules` are worked out in every save of a row, one made by hand too, and again on the rows to come when a
rule changes. Nobody else writes these columns. Each reads *levels*, most specific first, and takes the
first that is filled in: `{ "via", "column" }` is a column of the row a link names, `{ "table", "column" }`
a setting.

| Rule | What it works out |
|---|---|
| `{ "column", "hoursBefore": [levels], "of"?, "neverEarlier"? }` | A moment so many hours before the start, or before another worked-out moment (`of`, listed earlier). With `neverEarlier` it does not move earlier on a row somebody is in, unless the row itself moves; a moved row that would then be past it keeps the start instead. |
| `{ "column", "opens": { "days": [levels], "weekly"? } }` | When booking opens: so many days ahead at the row's own time of day. With `weekly` (`when` a setting that `is` a value, `weekday`, `time`) a whole week opens at that moment of the week before it, unless a linked row has days of its own. |
| `{ "column", "takes": [levels] }` | The value itself. |
| `{ "column", "less": [levels], "of" }` | A number of the row less so many, never under none: places bookable online. A number somebody typed, or the slot gives, stands. |

**See it before it is saved.** A dry run of a slot's or a closure's save
(`POST /api/v1/data/{connectionId}/{table}/dry-run`, or with the row's key for a change) answers with
`timetable`: the rows it would make, move, change, remove, keep (and `because` of what) or have refused
(and by which `resource`), with how many people are in each. For a closure it lists the rows made by hand
in those days too. Only rows the caller may read are listed; `elsewhere` counts the rest.

### A row made from a template

`fromTemplate` gives a new row the rows its template has, in the same save, whichever way the row is
made: by a person, by a rule, by an import or by the public API. A trip made from a plan gets the
plan's days, parts and rooms as its own:

```json
{
  "ref": "trips",
  "fromTemplate": [
    { "column": "plan_id", "tasks": "plan_days", "children": "trip_days", "copy": ["day", "title"] },
    { "column": "plan_id", "tasks": "plan_rooms", "children": "trip_rooms", "copy": ["kind", "price"] }
  ]
}
```

A row with one list gives that object alone, without the brackets. Two to four are a list.

| Field | Rule |
|---|---|
| `column` | This table's link to the template (an `fk`). A new row that leaves it empty gets nothing of that list. |
| `tasks` | The table of the template's rows. It has exactly one link to the template. |
| `children` | The table of the new row's rows. It has exactly one link to this table. With several lists, each fills a table of its own. |
| `copy` | 1–16 columns both tables have. No key and no link between the tables. With several lists, no column that holds a file: a file belongs to one row, so read the template's own through the link. |

- **All or nothing.** The rows are written with the new row in one save. If a list is refused, or one
  row of it, nothing is written, and the refusal names what was wrong.
- **As any row of their table.** Each copied row is judged as a person's own would be: its rules, its
  totals and its links. An empty value is copied as empty.
- **How many.** At most 100 rows a list, and 200 together. A longer template makes no row.
- **Only once.** A later change of the template changes no row made from it, and a change of the row's
  `column` copies nothing.

### States

`states` describes the life of a row: the states it moves through, what may happen in each, and
the child tables tied to them. An invoice is a draft, then sent, then perhaps void; once sent, its
lines are locked and payments may be recorded against it.

```json
"states": {
  "column": "status", "initial": "draft",
  "moves": {
    "draft": [{ "to": "sent", "requires": { "children": { "invoice_lines": 1 },
                                            "where": [{ "column": "total", "gt": 0 }] } }, "void"],
    "sent":  [{ "to": "void", "requires": { "where": [{ "column": "paid", "eq": 0 }] },
                "roles": ["manager"] }]
  },
  "lock": { "when": ["sent", "void"], "except": ["due_on", "ladder", "void_reason"] },
  "children": {
    "invoice_lines": { "via": "document_id", "lock": true },
    "payments": { "via": "document_id", "parentIn": ["sent"], "clearOnCreate": ["client_paid_at"] }
  },
  "noDelete": { "when": "numbered" }
}
```

| Field | Required | Rule |
|---|---|---|
| `column` | yes | The `enum` column that holds the state. Every state named below is one of its values. |
| `initial` | yes | The state a new row starts in. |
| `starts` | no | 1–4 other states a new row may be made in, each with a move out of it (an order made already waiting for its payment, `"paying"`, beside one made `"placed"`). Whoever makes the row says which by the value it writes: a public entry by its `defaults`. |
| `moves` | yes | From each state, up to 16 states a row may move to. A move is a state (`"void"`), or `{ "to", "requires"?, "roles"?, "undo"?, "clears"? }`. A move goes to another state. `undo: true` marks a move that takes back the listed move the other way; `clears` (1–8 columns, on an undo only) names further columns it empties. See [Undo of a move](#undo-of-a-move). |
| `lock` | no | `{ "when", "except"? }`. While a row is in one of `when` (1–16 states), only the columns in `except` (up to 32) may change, and the state itself through a move. The state column is never in `except`. |
| `children` | no | Child tables tied to the row's state, keyed by table ref. See below. |
| `lockedWhenReferencedBy` | no | 1–4 `{ "table", "via", "in" }`: the row is locked once a row of `table`, whose foreign key `via` points at it, is in one of the states `in` (a terms version, once a proposal naming it is sent). Needs `lock`, which says what stays open. |
| `noDelete` | no | `{ "when" }`: rows that are never deleted, only voided. `when` is 1–16 states, or `"numbered"`: any row that holds a number from a [gapless sequence](#numbers-without-gaps). `"numbered"` needs such a column on the table. |
| `onlyLater` | no | 1–8 `date` or `timestamptz` columns that may move later, never earlier (a quote's `valid_until`). An entry `{ "column": "depart", "in": ["in_house"] }` holds only while the row is in one of `in` (a stay in the house leaves no earlier by a change of its date). |
| `strict` | no | `true`, or `{ "show": [1–4 columns] }`: a write naming the state the row already holds is refused rather than passing silently (a ticket let in once). See [Once means once](#once-means-once). |
| `late` | no | 1–4 moves judged late when made close to a moment; see [Late moves](#late-moves). |
| `timed` | no | 1–8 moves Adminium makes by itself once a moment has passed; see [Timed moves](#timed-moves). |
| `effects` | no | 1–8 moves of the row a link points at, set off by this row's move or by a change of the link, or values handed over to it; see [Effects](#effects). |
| `create` | no | `{ "requires" }`: what a new row must meet to be created; see [Conditions on a new row](#conditions-on-a-new-row). |
| `supersedes` | no | `{ "by", "from", "to" }`: a new row moves the earlier rows sharing its link `by` that are still in one of `from` to `to` (a proof sent again). Needs Adminium 0.3.50. See [A new row supersedes the earlier ones](#a-new-row-supersedes-the-earlier-ones). |

A move's `requires` says what must be true first:

| Field | Rule |
|---|---|
| `children` | `{ "<table>": n }`: at least `n` (1–1000) rows of a child table. The table must be one of `children`. |
| `where` | 1–8 conditions on the row itself: `{ "column", <one test> }`, where the test is `eq` or `in` (values that fit the column), `isNull` (`true` or `false`), or `gt`, `gte`, `lt` or `lte` (a number, on a number column). |
| `linked` | 1–4 `{ "via", "where" }`: conditions (as `where`) on the row this row's foreign key `via` points at (the order a ticket belongs to is paid). |
| `time` | `{ "after"?, "before"? }`: a window on the clock, each end a [moment](#moments) (from half an hour before the doors, until the ticket's day ends). With `"latest": true` beside `or`, the end is the latest of them, not the first that is filled in. Needs Adminium 0.4.9. |
| `setting` | 1–4 `{ "table", "column", "eq" }`: a value of the settings row (door sales switched on). |
| `notPast` | A `date` column of the row: the move is refused once that day has passed. See [A move's last day](#a-moves-last-day). |
| `noPaymentInFlight` | `true`: the move is refused while a payment for the row is on its way. Only on a [payable](#payments) table. See [No payment on its way](#no-payment-on-its-way). Needs Adminium 0.3.62. |

A move's `roles` (1–8 of the app's [role](#roles) keys) keeps it for the people holding one of
them: any role may void a draft, only a manager a sent invoice.

Each entry of `children` names a child table whose foreign key `via` points at this table, with at
least one of:

| Field | Rule |
|---|---|
| `lock` | `true`: the child's rows are locked while this row is. Needs a `lock` on this table. |
| `parentIn` | 1–16 states: the child's rows may be written only while this row is in one of them (payments on a sent invoice). Not with `lock`. It is `createIn` and `changeIn` at once. |
| `createIn` | 1–16 states: a child row may be **added** only while this row is in one of them (a payment taken on a stay still booked or in house). Not with `lock` or `parentIn`. |
| `changeIn` | 1–16 states: a child row may be **changed or deleted** only while this row is in one of them (a payment voided on a cancelled stay too). Not with `lock` or `parentIn`. |
| `clearOnCreate` | 1–8 nullable columns of **this** row, emptied when a child row is created (a recorded payment clears the client's "I've sent it"). |
| `moveOnCreate` | A state of **this** row: a child row created moves it there, by one of this table's listed moves (a sign-off made on site signs its job off). A row already there is left as it is. Needs Adminium 0.3.30. See [A new child moves its parent](#a-new-child-moves-its-parent). |
| `lockLinked` | `{ "<link>": ["<column>", …] }`: for 1–8 of the child's foreign keys to other tables, 1–16 columns of the row the link points at that do not change while a child row points at it (the hours of time an invoice line bills). The key is never one. |

and, with `lock`:

| Field | Rule |
|---|---|
| `release` | `{ "when", "columns" }`: while this row is in one of `when` (states the `lock` holds, and that no move leaves), a child row may still **empty** the listed columns (1–8 nullable columns of the child, never `via` or the key), and change nothing else. A released state must be final: a released link stops locking the row it points at, so a document that could move on would bring its line back billing a row that changed meanwhile. |

Time and purchases billed on invoice lines, so that nothing is billed twice (each link `unique`),
and billed again once the invoice is void:

```json
"children": {
  "invoice_lines": {
    "via": "invoice_id", "lock": true,
    "release": { "when": ["void"], "columns": ["time_entry_id", "expense_id"] },
    "lockLinked": {
      "time_entry_id": ["hours", "logged_hours", "project_id", "date"],
      "expense_id": ["amount", "currency", "project_id", "client_id"]
    }
  }
}
```

A void invoice's line may set `time_entry_id` to `null`; setting it to another entry, changing
anything else on the line, or deleting it stays `RECORD_LOCKED`, and so does emptying it while the
invoice is sent. While a line points at an entry, a change to one of the entry's listed columns is
refused `409` `RECORD_LOCKED`, `details.column` naming it, and the entry's record page draws those
fields read-only. A line on an invoice in a state that releases its link (`release.when`, with the
link among `release.columns`) keeps nothing: once the invoice is void the hours may change, and
once the line lets go the time may go on another invoice. A line whose invoice is gone, or has no
state, keeps them. A value the line copies from the entry (a `copy` through the link) is read
again when the line is written, holding the entry: an entry changed in between refuses the line
`409` `WRITE_CONFLICT`, to be written again, so a line never bills hours its entry no longer has.
A listed column Adminium works out (a formula) is kept too: a change to what it is worked out from
is refused naming it. A total over the entry's own child rows (a rollup) is Adminium's, and moves.

A `lockLinked` link is followed through its foreign key. Admin refuses to save states whose link
has none, or names a column the linked table does not have. If the link later stops leading
anywhere Adminium can read (its relation removed in Admin, its foreign key or a kept column
dropped), the rule fails closed: a line may no longer be linked through it, and creating one or
changing its link is refused `409` `RECORD_LOCKED` with `details.unresolved: true` and the link as
`details.column`. Emptying the link, and every other change to the line, still goes through, and
the columns that can still be followed stay kept. Put the relation back, or change the states in
Admin, to bill through it again. A refusal names tables by their own names (`linkedFrom`,
`parent`), never with a schema in front.

A move that is not listed is not one the row may make. Columns Adminium keeps (totals, balances,
formulas, stamps) are Adminium's to write whatever the state. A new row starts in `initial`, or in one of `starts`. A
locked row cannot be deleted either, with or without `noDelete`.

The states hold on every write to the table: a form, a bulk edit, an automation, the public API,
and an outbox's `onSent` change. A refusal is `409`: `STATE_MOVE_REFUSED` for a move the row may
not make (or a new row that starts in neither `initial` nor one of `starts`), `RECORD_LOCKED` for a change to a locked
row or to a child row its parent's state does not allow (`details.on` says `create` or `change`,
beside the parent's `state` and the states that allow it), and `DELETE_REFUSED` for a delete. An
`onlyLater` column moved earlier, or emptied, is refused `422` with the code `out-of-range`.
Through the public API each of these is `PUBLIC_WRITE_REFUSED`.

Adding sample data and importing past records are history. A new row they write may start in
any state, and a child row may follow a parent the same import or sample brought in; a child
row under a parent that was already there is judged as any other write. An import that updates
a row already there is judged in full, and a history write empties no `clearOnCreate` column.
An undo is never given for a write to a table with states, or to its child tables: a mistake is
moved on (voided, sent back), never unwritten. The one exception is a status move the app lists an
[undo move](#undo-of-a-move) for: its Undo is that move back, judged like any move. A table whose
columns a `lockLinked` keeps keeps its undo, and an undo is judged like any other change: an edit
of the hours made before the time was billed is not taken back after.

#### Conditions a move waits for

Beyond `children` and `where`, a move may wait for the row one of its links points at, for a window
on the clock, and for the settings row:

```json
"moves": {
  "valid": [{ "to": "checked_in",
              "requires": { "linked": [{ "via": "order_id", "where": [{ "column": "status", "eq": "paid" }] }],
                            "time": { "after": { "column": "doors_at", "via": "event_id", "minus": { "minutes": 30 } } },
                            "setting": [{ "table": "settings", "column": "door_open", "eq": true }] } }]
}
```

Everything is read inside the write's transaction, holding the linked row, so a ticket scanned
while its order is being paid sees the order as it committed. A condition that cannot be read (an
empty link, a linked row that is gone, a moment with no value) refuses: a move waiting for
something is never let through on nothing. A link that another writer moved while the write was
waiting refuses `409` `WRITE_CONFLICT` (`details.retry: true`). The window is judged by the
write's own clock, or by the time a staff device says a scan was made (`occurredAt`). A refused
move is `409` `STATE_MOVE_REFUSED`, its `details` naming what failed: `requires` (`linked`,
`time` or `setting`), and `via`, `column`, `bound` (`after` or `before`) and `at` where they
apply, so the door can say "Not paid yet", "Not today" or "Too early".

#### A move's last day

`requires.notPast` names a `date` column of the row. The move is made up to and on that day, and
refused from the day after: a quote is accepted no later than its `valid_until`.

```json
"moves": {
  "sent": [{ "to": "accepted", "requires": { "notPast": "valid_until" } },
           { "to": "declined", "requires": { "notPast": "valid_until" } },
           "withdrawn"]
}
```

- The day is the business's: today in the install's time zone, never UTC's and never the
  caller's.
- It holds every writer alike: a person on the dashboard, a bulk edit, a record's button, a rule,
  an import that moves a row already there, another row's [effect](#effects), and a
  customer through the public API.
- The date read is the one the row held before the write. A later date sent in the same write does
  not open the move; a person who may change the date changes it first, and then makes the move.
- A row whose date is empty is held to none.
- No public entry on the table may list the date column as `writable`: a guest would move their own
  deadline.
- An undo and a planned move take no last day.

A refused move is `409` `STATE_DATE_PASSED`, never `STATE_MOVE_REFUSED`, so a screen can tell "its
day has passed" from "it is not in a state that allows this". `details` carry `column` (the state
column), `from`, `to`, `date` (the date column) and `until` (the day it held). Through the public
API it is `409` `PUBLIC_TOO_LATE` with no `params`: the entry may not show the date. The row is
still read as before, so a page opened by its link can say the quote ran out. Needs Adminium
0.3.28.

#### No payment on its way

`requires.noPaymentInFlight: true` refuses a move while a payment for the row is on its way: the
payment service has said it is processing it (a bank confirming), or it succeeded and Adminium is
writing it into the record. A diner who chose "Pay when you pick up instead" (`paying → placed`)
while their card payment is landing is told to wait, rather than leaving the order unpaid with
money arriving for it.

```json
"moves": {
  "paying": [{ "to": "placed", "requires": { "noPaymentInFlight": true } }, "cancelled"]
}
```

- It holds every writer alike — the public API, a person on the dashboard, a bulk edit, the app's
  code, a rule, a timed move — except the payment's own move to paid, which may be the very same
  move (`status.paid`, from `status.from`).
- "On its way" is the test a timed move's [`waitsForPayment`](#timed-moves) waits on: an attempt for
  the row that is `processing`, `succeeded` or `recording`, younger than seven hours. A payment
  that did not finish, was cancelled or ran out of time is not on its way.
- Only on a table of the app's `payments.payables`; a part left out that takes the payable away
  takes the condition with it.

A refused move is `409` `PAYMENT_IN_FLIGHT`, never `STATE_MOVE_REFUSED`, with `column`, `from` and
`to`. Through the public API it is `400` `PUBLIC_WRITE_REFUSED` with `{ "column", "reason":
"payment-in-flight" }`: show "Your payment is still going through" and read the record again
([`payments.state`](#paying-from-the-apps-own-customer-screens) says when it settles). Needs Adminium
0.3.62.

A public entry can also close a change by a date with [`writableWhen`](#public-access)
(`"from-today"`), which refuses a row whose date is empty and holds only that entry's writes. The
move's last day holds the staff too.

#### Conditions on a new row

`create` holds a new row to the same conditions before it is created at all: a check-in recorded
only for a paid ticket, on its day, from half an hour before the doors.

```json
"create": { "requires": {
  "linked": [{ "via": "ticket_id", "where": [{ "column": "status", "in": ["valid", "offered"] }] }],
  "time": { "after": { "column": "doors_at", "via": "event_id", "minus": { "minutes": 30 } } } } }
```

`requires` takes `where`, `linked`, `time` and `setting`, at least one, in the shapes above (no
`children`). They are judged inside the create's transaction on every door but an import, which
is history; a staff device's `occurredAt` stands in for now. A refusal is `409`
`STATE_MOVE_REFUSED` with `details.create: true` and `from: null`, beside `to`, `requires` and
the parts above. The row's formulas, and its copies of a linked row's columns, are worked out
before the conditions are judged. On a table [built on an add-on's shape](#tables-built-on-an-add-ons-shape)
the app may add only `where` conditions on columns it added itself (Adminium 0.3.35).

#### Once means once

`strict` refuses a write that names the state the row already holds, rather than letting it pass:
a ticket let in once is not let in again. The refusal is `409` `STATE_UNCHANGED`, with `details.at`
and `details.by`, when and by whom the row got there. `{ "show": [...] }` repeats up to 4 more
columns of the row in the refusal (the door it came in by); never a secret or personal one.
Through the public API it is `PUBLIC_WRITE_REFUSED` with `reason: "unchanged"`. A parent form that
sends a child row's unchanged state back is not refused.

#### Late moves

`late` judges a move made close to a moment: a cancellation inside the last 48 hours before a
stay's arrival.

```json
"late": [{ "to": "cancelled", "from": ["booked"], "moment": { "column": "arrive", "time": "15:00" },
           "within": { "hours": 48 }, "mode": "flag", "flag": "late_cancel" }]
```

| Field | Rule |
|---|---|
| `to` | The state moved to. Each late rule judges its own move; a move the [booking](#booking) rule's `cancel` already judges takes no second one. |
| `from` | 1–16 states the move comes from, each a listed move to `to`. Absent: any. |
| `moment` | The [moment](#moments) it is close to, read from the row as stored: a guest who types a later arrival in the same change does not move the window. |
| `within` | How close: one of `minutes`, `hours` or `days`, a number or a setting. A moment already past is inside the window too. |
| `mode` | `"flag"`: the move goes through and sets `flag`, a bool column of the table no other rule writes, whoever writes. `"refuse"`: the move is turned away, for a public writer, or with `"refuse": "everyone"` for every writer. |
| `where` | 1–8 [conditions](#conditions-a-move-waits-for) on the row as the write leaves it. Only a move that meets them is judged: `[{ "column": "cancel_code", "in": ["guest", "no_card"] }]` leaves a cancellation by the house out, even inside the window. A flag sent for a move the `where` leaves out is dropped. |

A refused late move is `409` `STATE_TOO_LATE` for staff, and `PUBLIC_TOO_LATE` through the public
API.

#### Timed moves

`timed` lists moves Adminium makes by itself once a moment of the row has passed: an order still
held when its hold ends is released, an order still placed at the kitchen's closing hour is
cancelled.

```json
"timed": [{ "from": "placed", "to": "cancelled",
            "at": { "column": "pickup_at", "time": { "hours": { "table": "opening_hours", "weekday": "weekday", "open": "open", "opens": "opens", "closes": "closes" }, "edge": "closes" } },
            "set": { "cancel_code": "closed" } }]
```

| Field | Rule |
|---|---|
| `from`, `to` | A listed move, never one marked `undo`. One timed move leaves each state. |
| `at` | A [moment](#moments) of the row's own columns (no `via`). A move whose `requires.time.after` is certainly later than `at` could never be made in time, and is refused by the validator. |
| `set` | 1–8 other columns of the row and the fixed value (or `null` on a nullable column) the move writes with it: why an order still open at closing was cancelled. Never the state column, the key, or a column another rule writes. |

A timed move is a write by Adminium like any other: it is judged as the declared move (its
conditions, limits and totals), and sets off stamps, code renewals, effects and emails. See [Timed moves on the venue's clock](/guides/apps/timed-moves/).

#### Effects

An effect moves the row one of this row's links points at, in the same write: a guest checked out
turns the room to cleaning.

```json
"effects": [
  { "on": { "to": "in_house" }, "via": "room_id", "set": { "status": "occupied" } },
  { "on": { "to": "departed" }, "via": "room_id", "set": { "status": "cleaning" } },
  { "on": { "change": "room_id", "in": ["in_house"] },
    "old": { "set": { "status": "cleaning" } }, "new": { "set": { "status": "occupied" } } }
]
```

There are two kinds that move a row, up to 8 effects a table (and two that hand a value over to
it, [below](#a-move-that-hands-a-value-over)):

- **On a move** (`on.to`): when this row moves to the state, the row `via` points at moves to the
  state `set` names. At most one such effect per state and link.
- **On a changed link** (`on.change`, a foreign key): when the link really changes while the row
  is in one of `on.in` (before and after the write; absent: any state), the row it pointed at
  moves by `old` and the row it now points at by `new`; either may be left out. A link first set
  or emptied moves only the side there is. One such effect per link. Without `in`, a booked
  guest's room assignment would flip rooms too; a hotel says `in: ["in_house"]`.

`set` names one column, the linked table's state column, and a state one of its listed moves goes
to. The linked row is moved by that declared move and judged as it: its conditions, the limits and
totals it moves, its own states. A row already in the state an effect's `old` side names is left as
it is; a new row already in the state `new` names refuses the whole write (`409`
`STATE_MOVE_REFUSED` with `details.effect: "new"`: the new room is not ready). Any refusal refuses
the whole write.

The linked row is moved by its own table's declared move, with that move's conditions, its lock
and its totals, and not by what the person who made the first move may do to it: whoever may
make the move that sets an effect off thereby moves the linked row too, whatever their role
writes of that table and whichever of its rows they reach. Give an effect only a link whose
row belongs with the row that moves. A link that points at the moving row itself moves nothing.

An effect moves one row, one link away, never a chain. The linked table may not be one whose rows
are lines of another table's states, one that books people by the day, or the app's outbox; the
state it sets may not be one the linked table's own effects start from (a table with effects may
be moved to any other state, its own rows included: a quote that is sent withdraws the quote it
replaces); and the move it makes may not wait for another row, be an
undo, or be judged late by another row's time. A table a project hook watches is refused at run
time. History (an import, sample data) sets off no effect. A move that set off an effect offers no
Undo.

#### A move that hands a value over

Two people swap their shifts, somebody takes a free one, somebody lets one go: a request is
approved, and in the same save the shifts change their people (Adminium 0.4.17).

```json
"effects": [
  { "on": { "to": "approved" }, "where": [{ "column": "kind", "eq": "swap" }],
    "exchange": { "column": "member_id", "while": ["assigned"],
      "between": [{ "via": "shift_id", "holds": "from_member" },
                  { "via": "other_shift_id", "holds": "to_member" }] } },
  { "on": { "to": "approved" }, "where": [{ "column": "kind", "eq": "take" }],
    "hand": { "via": "shift_id", "column": "member_id", "holds": null, "gives": "from_member",
      "while": ["open"], "set": { "state": "assigned" } } },
  { "on": { "to": "approved" }, "where": [{ "column": "kind", "eq": "drop" }],
    "hand": { "via": "shift_id", "column": "member_id", "holds": "from_member", "gives": null,
      "while": ["assigned"], "set": { "state": "open" } } }
]
```

| Field | Rule |
|---|---|
| `on.to` | The state this row moves to. |
| `where` | 1–4 conditions on this row, as the save leaves it. The effect is made only while all hold. Two effects over one link and one state each need a `where`. |
| `exchange` | Two rows of one other table change what they hold in `column`. `between` names each by a link of this row (`via`) and says what it holds (`holds`, a column of this row). |
| `hand` | One row gets a value in `column`: what this row holds in `gives`, or nothing (`gives: null`). `holds` is the column of this row that says what the other row holds now, or `null`: it holds nothing. |
| `column` | A column both rows have: not the key, not the state, not one another rule writes, and for an `exchange` not part of a unique key. `holds` and `gives` hold the same kind of value: a link to the same table, or the same type. |
| `while` | The states the other rows may be in. |
| `set` | `hand` only: a listed move the row makes with it, as an effect's `set`. |

- **What the rows hold is read again.** Every row is held, and compared with what this row says it
  holds. One that holds something else by now, that is in another state, or that is gone refuses the
  whole save: `409` `EXCHANGE_STALE`, and neither the request nor a row changes. So an approval on an
  old screen moves nobody, and of two approvals for one free shift one goes through. A request that
  names nobody, or one row twice, is refused in the same way (`details.reason`).
- **Whoever makes the move needs the change of every row it makes**, unlike an effect that only moves
  a row to a state: the update of that table, the rows their role reaches, and the columns and values
  it writes. A lead of one place cannot approve a swap into another. The refusal is `403`
  `EXCHANGE_FORBIDDEN`, or `COLUMN_FORBIDDEN` for a column their role does not write. Through the
  public API it is always refused. A move Adminium makes by itself (a timed one, a rule's) asks nobody.
- **Each row is a save of its own**: its rules, its totals, its history, and the emails and rules that
  run on it. A limit, and [a resource taken for a time](#a-resource-and-a-time), are judged for
  all rows of the effect together, so two people who swap the same day are not in each other's way,
  while one who works that day elsewhere refuses it (`409` `BOOKING_TAKEN`). Where the rows' table
  keeps either, many requests cannot be approved in one bulk edit.
- **Nothing is handed back by itself.** Where the state is the one Adminium writes on a refund row
  (`payments`, `refunds.state`), a value handed over on `done` stays where it is when the refund
  fails afterwards. An effect with `set` on `not-sent` is what moves the other row then.
- **Who may ask, agree and approve** is not said here. Say it with the column's own
  [`changes`](#who-may-change-a-column): an approval not by one of the two, an agreement only
  by the other person.

The other table may not be this one, nor one whose rows are changed through a page of their own
(leave requests, tickets, booked places) or that books people, and it may not set off effects of its
own from what it is given. A value an add-on's [`check`](#a-design-an-add-on-checks) stands on is not handed over
either: the add-on could not be asked.

#### A new child moves its parent

A child row may move the row it belongs to, in the same write: the crew's sign-off, made on a
phone by somebody who reads no job, signs the job off, and the office's counts and the rules that
run on a job signed off follow. Say it on the child, under the parent's `children`, with
`moveOnCreate` (Adminium 0.3.30):

```json
"states": {
  "column": "state", "initial": "open",
  "moves": {
    "open": ["installed"],
    "installed": [{ "to": "signed-off",
                    "requires": { "children": { "sign_offs": 1 }, "where": [{ "column": "blocking_snags", "eq": 0 }] } }]
  },
  "children": {
    "sign_offs": { "via": "job_id", "createIn": ["open", "installed", "signed-off"], "moveOnCreate": "signed-off" }
  }
}
```

When a `sign_offs` row is created, its job moves to `signed-off` by the job's own listed move,
once the new row is in: that move's conditions are judged on the job as held, with the new row
already counted (`children: { "sign_offs": 1 }` passes on the first sign-off), and its stamps,
totals and limits are written as for any move of the job. It is announced as a change of the job
by the same person: the job's screens refresh, its audit names the sign-off's maker, and a rule
that runs on the job's move to `signed-off` runs.

- A job **already** `signed-off` is left as it is, and the row is made: a correction, a new
  sign-off that names the one it corrects, moves nothing.
- A job in a state with **no listed move** to `signed-off` (still `open` above), or whose move's
  conditions do not hold (a snag still blocking), refuses the whole write: `409`
  `STATE_MOVE_REFUSED`, and no row is made. List `"open": ["installed", "signed-off"]` and a
  sign-off made on an open job signs it off too.
- **Whoever may create the child moves the parent.** The move is the app's own declared move, as an
  [effect](#effects)'s is: the roles a move is kept for do not stop it, and the person needs no
  right to read or change the parent. A refusal about the parent is told as that person reads the
  parent's table. Give `moveOnCreate` only to a child whose rows belong with the parent they move.
- Only a create moves the parent. A change of the child, its move to another parent, or its delete
  moves nothing. Importing rows and loading sample data are history: they move nothing either. A
  save that moved its parent offers no Undo.

The move is made as an effect's is, so the same tables are refused: the state must be one a listed
move goes to, from a state the child is added in (`createIn` or `parentIn`, when given); not only
by an undo, nor only by an add-on's ledger (`planned`); not one that waits for another row or is
judged late by another row's time; not one that sets off this table's own [effects](#effects) (an
effect moves one row, never a chain). The parent may not be a line of another table's states, book
people by the day, keep a [limit](#capacity) of its own, be private, be the app's outbox, or be
watched by a project hook (refused when the row is made). An add-on's shape keeps its children's
`moveOnCreate` as it wrote it.

#### A new row supersedes the earlier ones

A new row may move the earlier rows of its own table that share one of its links, in the same
write: a proof sent again for an order line moves the line's earlier proof, still waiting for the
shopper's answer, to "sent again". Say it with `supersedes` (Adminium 0.3.50):

```json
"states": {
  "column": "state", "initial": "sent",
  "moves": {
    "sent": ["approved", "change_asked", "superseded"],
    "change_asked": ["superseded"]
  },
  "supersedes": { "by": "line_id", "from": ["sent", "change_asked"], "to": "superseded" }
}
```

| Field | Rule |
|---|---|
| `by` | A foreign key of this table (a `fk` column, not the key). The earlier rows are those pointing at the same row. |
| `from` | 1–16 states, each named once. Only rows in one of them move. |
| `to` | The state they move to: not one of `from`, and every state in `from` has a listed move to it. |

When a row is created, every other row of the table with the same `by` value and a state in
`from` moves to `to`, once the new row is in. Each moves by this table's own listed move from its
state, judged as that move: its conditions on the row, its lock, its stamps, the totals and limits
it moves. Each is announced as a change of that row by whoever made the new one: its screens
refresh, its audit names them, and a rule that runs on the move runs.

- **Every door.** A create from a staff screen or the data API (with or without a retry key, one
  row or several in one save), a guest's public write, a rule's `record.create`, a project's code:
  each new row moves the earlier ones. Several rows made in one save move each other in order: the
  last is the one left in `initial`.
- **The new row itself is never moved**, and a new row whose `by` is empty moves nothing. A row in
  a state not in `from` (an approved proof) is left as it is, and so is a row of another line.
- **One write.** A move refused (an earlier row whose move's conditions do not hold) refuses the
  whole create, `409` `STATE_MOVE_REFUSED`, and no row is made or moved. A create refused for any
  other reason moves nothing.
- **In turn.** The row `by` points at is held first, so two rows made for one line at the same
  moment take their turns: the second finds the first, and one row is left waiting.
- **The table's rule, not the person's.** As with an [effect](#effects), the earlier rows move
  whether or not the person who made the new one may read or change them, and the roles a move is
  kept for do not stop it.
- Only a create moves them. A change of a row's link, or a move of its own, moves no other row.
  Importing rows and loading sample data are history: they keep the state each row was in and move
  nothing. A save that moved an earlier row offers no Undo.

The moves are made as an effect's are, so the same limits apply: each move from `from` to `to` is
not an undo, not a ledger's own (`planned`), and does not wait for another row; a move to `to` is
not judged late by another row's time, and sets off none of this table's own [effects](#effects).
The table may not be a line of another table's states, book people by the day, keep a
[limit](#capacity), be private, be the app's outbox, or be watched by a project hook (refused
when the row is made). An add-on's shape keeps its `supersedes` as it wrote it: an app adds none.

#### Undo of a move

A move marked `"undo": true` takes back the listed move the other way: the kitchen marked an
order ready by mistake, and moves it back to preparing.

```json
"moves": {
  "preparing": ["ready"],
  "ready": [{ "to": "preparing", "undo": true,
              "requires": { "time": { "before": { "column": "ready_at", "plus": { "minutes": 1 } } } } }]
}
```

An undo move is made only by a write that names the state it saw the row in (`from` on a staff
change): a stale screen's tap never takes back another screen's move, and is refused `409`
`STATE_MOVE_REFUSED` naming both states. What it waits for is judged on the row as it stands. The
stamps written when the row entered the state it returns to keep what they had; the stamps marked
[`clearOnBack`](#stamps) that watch the state it leaves are emptied. A state reached only by undo
moves is never written by a door that names no state it saw: a timed move, an effect, an email's
`onSent`, or a value a guest may write. An outbox producer with [`holdSeconds`](#outbox) waits long
enough for an undo to drop its message.

An undo may empty further columns that the move it takes back filled, with `clears`: a hand-over
taken back is unpaid again.

```json
"moves": {
  "ready": [{ "to": "picked_up", "requires": { "where": [{ "column": "paid_method", "isNull": false }] } }],
  "picked_up": [{ "to": "ready", "roles": ["manager"], "undo": true, "clears": ["paid_method"] }]
},
"lock": { "when": ["picked_up"], "except": ["link_stopped"] }
```

- The move empties each column it `clears`, whether or not the writer sends it. A writer may leave
  it out or send it as `null`; a value is refused `409` `STATE_MOVE_REFUSED`, with
  `details.clears` naming the column, and nothing is written.
- What an undo empties, its `clearOnBack` stamps and its `clears`, is open to the table's `lock`
  for that move only, and only to be emptied. The same column changed by any other write stays
  locked (`409` `RECORD_LOCKED`). The lock's other columns and the rows of `children` tied to it
  stay as they are.
- `clears` names 1–8 columns of the table, each once, that may be empty. It never names the state
  column, the key, or a column another rule writes (a stamp is emptied by `clearOnBack` instead).
  It is refused on a move not marked `undo`: `only a move marked undo empties columns as it goes`.
  A states rule saved in Admin is held to the same checks.
- A move is taken by its target: the first listed from a state to another is the one made. A
  second move between the same two states is refused when either is marked `undo` or names
  `clears`: `another move from "picked_up" to "ready" comes first, so this one is never made`.
- The dashboard's Undo of the forward move makes this move back when the forward change filled
  a column the undo `clears` from empty. When the change overwrote a value already there, the move
  back would lose it, so no Undo is offered. Nor is one offered to a person who holds none of the
  move back's `roles`.
- A take-back whose row was moved back and on again by someone else while it was made is refused
  `409` `WRITE_CONFLICT` with `details.retry: true`: make it again.

A code nothing renews is put back by an undo as it was. A code a change of hands renewed is never
put back: undoing the hand-over makes a code neither holder had. See
[Undo a status move](/guides/apps/undo-a-status-move/).

### Buttons on a record

`states.actions` lists the buttons a generated record page offers on a row, in the app's own
words: up to 12, each with a kebab-case `id` and a `label` (one text, or one per language). A
manifest that uses it sets `compatibility.minAdminiumVersion` to `0.3.18` or later.

```json
"states": {
  "column": "status", "initial": "draft",
  "moves": { "draft": ["sent"], "sent": ["received"] },
  "actions": [
    { "id": "send", "label": "Send", "move": { "to": "sent" }, "tone": "primary",
      "confirm": "Send this order to the supplier?", "set": { "sent_at": { "now": true } } },
    { "id": "send-again", "label": "Send again", "set": { "resent_at": { "now": true } }, "in": ["sent"] },
    { "id": "receive", "label": "Receive", "link": { "page": "shop-receipts", "param": "order" }, "in": ["sent"] },
    { "id": "note", "label": "Add a note", "in": ["sent", "received"],
      "child": { "table": "order_notes", "via": "order_id", "form": ["text"] }, "set": { "kind": "desk" } }
  ]
}
```

An action is one of four forms:

| Form | Keys | What the button does |
|---|---|---|
| A move | `move: { "to" }`, `set`?, `ask`?, `confirm`? | Moves the row to the state. It is offered in every state that lists a move there. |
| A write | `set`, `in`, `ask`?, `confirm`? | Writes columns and moves nothing. |
| A link | `link: { "page" \| "addOnPage", "param" }`, `in` | Opens another page with the row's key as `param`. `page` is a page of the manifest; `addOnPage` is `<ref>` (a page of the same add-on) or `<add-on key>:<ref>`. |
| A child row | `child: { "table", "via", "form" }`, `set`?, `in`, `confirm`? | Opens a small form (up to 6 columns) and adds a row of the child table, linked through `via`. |

`in` lists the states the button is shown in. `tone` is `primary`, `neutral` (the default) or
`danger`. `ask` names up to 4 columns typed in the confirm before the action is made. `set` is
always a key of the action itself: on a move or a write it names columns of the row, on a child
row it names columns of the new row. A value is a text, a number or a yes/no the column takes, or
`{ "now": true }` on a `timestamptz` column of the row: the moment the action is made.

Checked against the manifest:

- A move goes to a state some listed move reaches by hand. A state only a `planned` move reaches
  has no button.
- A column the action sets or asks for is the row's to write: not the state column, not the key,
  not a column Adminium fills. A column kept from staff is never asked for.
- Where the table is [locked](#states) in a state the button is shown in, or moves to, each column
  it writes is listed in `lock.except`.
- A child row's table has a foreign key `via` to this table. `via` is neither typed nor set.
- A column is set or typed, not both.

### A place booked by what a person holds

`book` is written on the table of bookings: a person's place in a class. It says which column is
what and what may pay for a place, and Adminium keeps the rest: who may book, whose membership or
pack pays, how many places there are, what a cancel gives back. A place is booked in one save with
what pays for it, or not at all. Needs Adminium 0.4.9 (the words `table.book` and
`publicAccess.book`).

```json
"capacity": { "kind": "parent", "via": "session_id", "size": { "column": "places" },
              "countWhere": { "column": "state", "values": ["held", "booked", "attended", "no_show"] },
              "lockBy": "session_id" },
"unique": [["session_id", "person_id", "stands"]],
"book": {
  "session": { "column": "session_id", "starts": "starts_at", "ends": "ends_at",
    "where": [{ "column": "state", "in": ["planned"] }], "closed": { "column": "state", "in": ["cancelled"] },
    "opens": "opens_at", "online": "online_places", "cancelUntil": "cancel_until" },
  "person": { "column": "person_id" }, "by": "booked_by_id", "payer": "payer_id",
  "stands": "stands", "returned": { "column": "gives_back", "in": [1] },
  "key": "client_key", "fills": "fills", "refilled": "refilled",
  "state": { "column": "state", "held": "held", "booked": "booked", "came": "attended",
    "cancelled": "cancelled", "late": "late_cancelled", "closed": "class_cancelled", "lapsed": "lapsed" },
  "way": { "column": "way", "values": { "membership": "membership", "pack": "pack", "single": "single", "free": "free" } },
  "channel": { "column": "channel", "online": "online", "desk": "desk", "list": "list" },
  "membership": { "column": "membership_id",
    "plan": { "table": "plans", "name": "name", "perWeek": "per_week", "perMonth": "per_month" },
    "covers": [{ "everything": { "column": "covers", "in": ["all"] },
                 "table": "plan_kinds", "plan": "plan_id", "column": "kind_id", "session": "kind_id" }] },
  "pack": { "sold": { "table": "order_lines", "for": "for_person_id",
    "order": { "column": "order_id", "table": "orders", "buyer": "person_id",
               "gone": { "column": "state", "in": ["withdrawn", "refunded"] }, "used": "classes_used" } } },
  "single": { "where": [{ "column": "price", "empty": false }], "price": "price", "total": "total" },
  "free": { "where": [{ "column": "free", "in": [true] }] }
}
```

| Field | Rule |
|---|---|
| `session` | The class: `column` (this table's link to it, the one its `parent` [limit](#capacity) counts by), `starts`, `ends`, `where` (it can be booked at all), `public?` (online too), `closed?` (called off), `opens?` and `membersOpen?` (from when it is booked online; for members, if earlier), `online?` (how many places are booked online), `cancelUntil?` (free to cancel until), `ages?` (`{ "from", "to" }`, whole years on the class's day), `fee?` (`{ "on", "amount" }`, a membership's flat fee for a late cancel: told before the cancel, asked for by the app). |
| `person`, `by`, `payer` | Whose place it is, who booked it (they or a guardian) and whose membership or pack pays: three links to the people. `person` may have `where` (who may book, for themself or for a child of theirs), `born` and `name`. |
| `stands` | A whole number a formula works out: 1 while the booking keeps anything it took, empty after. `unique` with the class and the person, so a person has one standing booking a class. |
| `returned` | A formula column and its values: the booking gave everything back. |
| `key` | A unique text of at least 64 characters: the retry key, kept hashed. |
| `fills`, `refilled` | The late cancel a booking takes the place of (a link to this table), and the yes on that one once it is certain. |
| `freeUntil`, `excused` | Free to cancel until, for this booking alone, where that is later than the class's own `cancelUntil`; `{ "column", "asked" }`: excused by staff, and when the person said they have a reason they can show. Both optional. |
| `state` | The table's `states` column with its states. `held`, `booked` and `came` take a place and are counted by the limit; the others take none. |
| `way`, `channel` | The choices that say what paid, and where it was booked. A way is offered only when it has a value and its own block. |
| `membership` | `column` links the member row of an app's [`memberships`](/guides/memberships/). `plan` names the plan's `perWeek`, `perMonth` and `aheadDays` columns (empty: no limit, 0: none). Weeks run Monday to Sunday, months from the day the membership began. Every one of `covers` must hold. |
| `pack` | Packs of the add-on the table's [`adjust`](#a-price-an-add-on-lowers) names, typed as a code and spent by its `uses` posting; `adjust.order.customer.link` is `payer`. `sold` reads for whom alone a pack was bought. `gone`: what was booked ahead with it is cancelled. `used`: Adminium writes how many classes it was used for: those that have begun, and those the person was let in to before. While somebody withdraws from the sale, its packs are out of use: what is booked ahead with them is cancelled, then what is used is counted, and only then is the refund read. |
| `single` | `where`, `price` (the class's), `total` (the booking's), `toGiveBack?`. Online, the place is held until it is paid; at the desk it is booked with something to pay. Never chosen for a person: they press it. |
| `free` | `where`: the class is said to be free. An empty price never is. |
| `spot` | `{ "column", "table", "room", "number", "where"?, "session", "asked": { "table", "column" }, "out"?: { "table", "spot", "from", "until" }, "usable"? }`: a spot of the class's room, where the room asks for one. A spot out of order on the class's day (`out`) is no free place: a class has no more places than spots to stand on. `usable` (from 0.4.11): a whole-number column of the class where Adminium writes how many there are that day, empty where no spot is picked. A page that counts free places from the class's own row takes the smaller of the two. |
| `signed`, `owes` | A text everybody signs once, and what somebody owes: online booking waits for both. |
| `marks` | `{ "table", "person", "booking", "at", "where", "most", "days", "block", "until" }`: so many marks in so many days stop booking for so many days. Adminium keeps `until`, a column of the person. |
| `desk` | `{ "reason", "may" }`: what staff may set aside (`block`, `owes`, `age`, `free`), and the column the reason is kept in. |
| `list` | The waiting list of a full class, below. Needs `freeUntil`. |
| `newcomer` | An offer sold once, to somebody new, below. |

With the rule, nothing else puts a booking in a place: a create, or a change of who, which class or
what pays, answers `403 BOOK_DOOR_ONLY` from a form, a bulk edit, a file, a rule, a key or a hook.
Moves out of a place, and between came and missed, go on as the table's `states` say. A write that
would make a booking stand again after it gave everything back is refused too: book them again.

**Cancelling.** In time, everything comes back, and booking again is a new row. Late, what paid is
kept and the booking stands; the person may take it back on the same row, for nothing, and it stays
late. When
somebody else takes that place for good (paid, and past their own free moment), it is given back.

**By itself**, within a minute, Adminium closes every booking of a class called off, also those
cancelled late or missed; cancels what is booked past the end or into the pause of a membership, or
with a pack given back (past its free moment too, everything comes back); writes `refilled`, the person's `until`, the sale's `used` and the class's `usable`.

**The waiting list** (`list`) is a table of its own, one row a class and person:

```json
"list": {
  "table": "waiting_list", "session": "session_id", "person": "person_id", "by": "added_by_id",
  "booking": "booking_id", "spot": "spot_id", "priority": "priority", "joined": "joined_at",
  "state": { "column": "state", "waiting": "waiting", "offered": "offered", "booked": "booked",
             "left": "left", "closed": "closed" },
  "offered": "offered_at", "until": "offer_until", "lapsed": "lapsed_at",
  "passed": { "at": "passed_at", "why": "why" },
  "on": "list_on", "cutoff": "list_until",
  "minutes": 30, "most": 3, "lapse": { "most": 2, "days": 30, "back": 14 },
  "quiet": { "from": "22:00", "to": "07:00" },
  "promoted": { "column": "promoted", "minutes": 60 }
}
```

- When a place frees, the first in line whose membership or pack pays is booked, their row settled in
  the same save. `priority` (the business's to set, the higher the sooner) goes before `joined`.
- Somebody with nothing that pays is **offered** the place to buy for `minutes`, where the class has a
  price and the app takes payments online. An offer is made once a class, however it ends. One paid
  for at the last moment has five minutes more. `lapse.most` offers let go by in `lapse.days` days put
  somebody last on every list for `lapse.back` days.
- Somebody who cannot be booked is **passed over**: `passed` says when and why, once. They go on
  waiting and are asked again when a place next frees, a spot back in order included.
- A **test** membership books here as at the door: for whoever joined the list while they rehearsed
  the checkout, however long ago, with the row and the booking entered as sample rows. For nobody else.
- The list closes at `cutoff` (a moment of the class; absent: its start) and with a class called off.
  `on` is a yes/no of the class. `most` is how many classes ahead one person waits for.
- Somebody booked from the list gives the place back for nothing until `promoted.minutes` before the
  class, or the class's own `cancelUntil` if that is later. The booking says `promoted`.
- In the `quiet` hours nothing is offered, and somebody is booked only if there is time, once they are
  told in the morning, to say no. Else the place is open to everybody. Each end is a time or
  `{ "table", "column" }` of the settings.
- Every number may be a settings column. Adminium writes all of the table but `priority`: a create or
  a change from anywhere else answers `403 BOOK_DOOR_ONLY`. The table's `states` allow `waiting` to
  every other state, `offered` to `booked`, `waiting`, `left` and `closed`, and `booked` and `left`
  back to `waiting`.

**An offer for newcomers** (`newcomer`) names the lines of a sale that are sold to somebody new:

```json
"newcomer": {
  "table": "order_lines", "for": "for_person_id",
  "order": { "column": "order_id", "table": "orders", "buyer": "person_id" },
  "when": { "column": "intro", "in": [true] }, "column": "product_id",
  "counts": { "column": "state", "in": ["open", "paid"] },
  "before": [{ "table": "bookings", "person": "person_id",
               "where": [{ "column": "state", "in": ["booked", "attended"] }] }],
  "reason": "intro_reason"
}
```

Somebody is new with no line in an order that `counts` (`lines?` narrows which) and no row of
`before`. It is judged as the sale is saved, for the line's own person or else the buyer, and two
sales at once cannot both be the first. A refusal is told on `column`: `newcomers-only`, or
`needs-sign-in` when nobody is known to buy. Staff sell it all the same with `reason` filled; no
public entry may write that column. Such a line is saved with its order, never alone, and no line
becomes one later (`sold-with-order`).

**The person's door** is `book` on a public entry: their own read of the table (`claimedBy` the
person, level `verified`, `GET`), with `"guardian": true` for a child's too.

Where the site shows some classes to families alone (`family` on an entry of the classes' table),
such a class is no class here for somebody in no family.

| Route | What it does |
|---|---|
| `GET /api/v1/public/book/<ref>/<class key>` | What the person holds for the class, the best first, what a cancel costs, the spots taken. |
| `POST /api/v1/public/book/<ref>/<class key>` | Books: `{ "key", "way"?, "id"?, "spot"?, "total"? }`. `201` made, `200` for the same key again or a late cancel taken back. A price answers with `payUrl`. |
| `POST /api/v1/public/book/<ref>/<class key>/cancel` | `{ "accept": "free" \| "late", "reasonToShow"?: true }`. `free` never costs anything: past the moment it is refused as `late`, with what would be lost. |
| `GET /api/v1/public/book/<ref>/mine` | The coming bookings, and what pays for each. |
| `POST`, `DELETE /api/v1/public/book/<ref>/<class key>/wait` | Joins a full class's list, or leaves it; an offer is given up the same way. |
| `GET /api/v1/public/book/<ref>/waiting` | What they wait for: their position, what would pay, an offer and until when, and `until`, the last moment a freed place books the next in line. |
| `GET /api/v1/public/book/<ref>/me` | Whether they may buy for themself (`buys`) and whether an offer for newcomers is for them (`newcomer`). |

A guardian names the child in `x-adminium-public-for`. A refusal is `409 PUBLIC_BOOK_REFUSED` with
`params.reason`: `closed`, `started`, `person`, `booked`, `rules`, `blocked`, `owes`, `age`,
`age-unknown`, `overlap`, `opens`, `nothing`, `no-membership`, `starts`, `ends`, `cover`, `week`,
`month`, `no-pack`, `pack-cover`, `pack-from`, `pack-ends`, `used-up`, `pack`, `not-sold`, `minor`,
`pays-off`, `held`, `not-free`, `ask`, `full`, `spot-needed`, `spot`, `spot-taken`, `total`, `late`,
`key`, `not-booked`, `paying`, or of the list `list-off`, `list-over`, `list-most`, `not-full` and
`not-waiting`. A holding that is not theirs is answered as one that does not exist,
and somebody else's debt as `ask`. In the public client: `book.sheet`, `book.place`, `book.cancel`,
`book.mine`, `book.wait`, `book.leave`, `book.waiting`, `book.me`.

**The desk's door** is `GET` and `POST /api/v1/data/<connection>/<table>/book`, `…/book/cancel` and
`…/book/spot`, for a role that may create bookings, on a class it reaches; the person by key when it
reaches them, or by their exact address. It has every place, waits for no opening, and books until
the class is over. `GET …/book/list?session=` reads who waits, in line, with what each would be booked
by; `POST …/book/wait` and `…/book/leave` put somebody on the list and take them off. A refusal is
`409 BOOK_REFUSED` with the same reasons.

### Postings

A table's `postings` hand its rows to a [ledger](#ledgers) an add-on keeps, in the same save. How
they behave, with every way of writing a row, is in
[Rows that post into an add-on's ledger](/guides/apps/postings/).

```json
"postings": [
  {
    "id": "stock",
    "into": { "addOn": "inventory", "ledger": "stock", "action": "use" },
    "via": "order_id",
    "reserve": { "on": { "create": true } },
    "post": { "on": { "to": ["picked_up"] } },
    "reverse": { "on": { "to": ["cancelled"], "from": ["placed", "ready"] } },
    "map": { "what": "item_id", "quantity": "quantity" },
    "heldUntil": { "parent": "hold_until" },
    "unlessSet": "voided_at"
  }
]
```

| Field | Required | Rule |
|---|---|---|
| `id` | yes | A lowercase name, unique on the table. Up to six postings a table. Two tables of lines under one parent may not share an id. |
| `into` | yes | `{ "addOn", "ledger", "action" }`. The add-on is one the manifest names under `addOns.requires` or `addOns.suggests` (or the add-on itself, in its own manifest). |
| `needs` | no | An app's [`addOns.features`](#add-ons) id: the posting runs only while that feature is on. |
| `via` | no | A foreign key of this table: its rows are **lines** of the row the key names, and every point but a create is judged on that parent row. |
| `reserve`, `post`, `reverse` | one of the first two | `{ "on": <point> }`. `reverse` is required for an action that holds, and for an action that decides an amount when the row is created. |
| `reverse.map` | no | Inputs of the give-back alone, read from the row as it is given back and written like `map` (`{ "called_off": "called_off" }`). They are never frozen, so the save that calls something off can say so. An input in `map` is not said here again. Needs Adminium 0.4.9. |
| `map` | yes | An input of the action → where it is read: a column, `{ "row": true }` (the row itself), `{ "parent": "<column>" }` (under `via`), `{ "setting": "<column>" }` (the add-on's settings row), `{ "value": … }`. Every input the action needs is mapped, and nothing else. |
| `multipliers` | no | The same, for `night`, `guest` and `guest_night` (which is `night × guest` when not mapped). |
| `heldUntil` | with a `reserve` of an action that holds | A date-and-time column of the row, or `{ "parent": "<column>" }`. Nothing else: a hold ends at a moment a row keeps. |
| `unlessSet` | no | A column of the line: while it is filled, the line is left out of every call. |
| `only` | no | `{ "column", "eq" }`, `{ "column", "in": [...] }` or `{ "column", "set": true }`: only matching lines are handed over. |
| `onChange` | no | `"repost"`: while a round stands, a change of a column the posting reads (`map`, `multipliers`, `only`, `unlessSet`) gives the round back, planned on the row as it was, and posts again on the row as it is. Without it, such a change is refused while a round is open. A row's own posting only (no `via`, no `reserve`), with a `post` and a `reverse`; never into an action that decides an amount. See [Posted again on a change](/guides/apps/postings/#posted-again-on-a-change). |
| `refuses` | no | Up to four `{ "column", "set": true }` (a line of the same table) or `{ "table", "via", "column", "set": true }` (a line of another table under the same parent): the save is refused while such a line has the column filled. Under `via` only. |
| `hears` | no | A column of this table → a column the action [tells](#ledgers): what the add-on's row says is written back here, up to eight a posting (`{ "part_state": "state", "part_due": "expected_on" }`). The column may be empty, is Adminium's alone to write, and no other rule decides or reads it for a posting. With it goes `receipt`. See [Hearing back](/guides/apps/postings/#hearing-back). Needs Adminium 0.4.15. |
| `receipt` | with `hears` | A column of this table of its own, a whole number that may be empty: Adminium keeps the receipt of the posting there, and an answer reaches only the row that holds it. |

A **point** is one of:

| Point | Fires |
|---|---|
| `{ "create": true }` | when the row is created (under `via`: when the line is). |
| `{ "to": [...], "from"?: [...] }` | when the row's [state](#states) moves into one of `to` — from one of `from`, when given — or it is created in one. Needs `states` on the judged table. |
| `{ "column", "in": [...], "from"?: [...], "own"?: true }` | when a column takes one of the values. |
| `{ "column", "set": true, "own"?: true }` | when a nullable column is filled. |

`own` is said under `via`: the point is the line's own column, not the parent's.

A mapped column is the row's own to say. It may be a default, a formula, a stamp or a copy made
once; it may not be a total, a balance or a copy that follows another row, since Adminium settles
those in the same save. A column mapped to an input the action **decides** is written by Adminium
and by nobody else: it is not the key, the state column, a formula, a running number or a total.

### A price an add-on lowers

A table's `adjust` has an add-on that keeps offers lower the price of its rows, inside the save. How
it behaves is in [Discounts, codes and refunds](/guides/apps/discounts-and-codes/). From Adminium
0.3.19.

| Field | Rule |
|---|---|
| `by` | `{ "addOn" }`: the add-on that answers. It must declare [`addOn.adjuster`](#the-price-question). |
| `needs` | Optional. A feature of the app (`addOns.features[].id`): the rule runs only while it is on. |
| `lines` | 1–3 parts. A child table: `table`, `via` (its link to this table), `price`, `quantity?` (absent: one), `discount` (written by Adminium), `what` (1–4 of `{ "column", "as": "item" \| "category" \| "type" \| "tag" }`: what the line sells), `excludes?` (`{ "column", "set": true }`: nothing reduces a row whose column is filled), `paidBy?`, `only?` (`{ "column", "eq" }` or `{ "column", "in" }`), `unlessSet?` (a row whose column is filled is no line). Or the row itself: `{ "self": true, "price", "quantity?", "discount", … }`, once at most, with `nights?` for a price by the night. A child table's part must add up into this table through the same `via`. |
| `order.discount` | The order's reduction: a decimal column, written by Adminium. |
| `order.customer` | `link` (the foreign key to the customer), `address` (that table's address column), `proved` (a yes/no Adminium writes: whether the customer's identity was proved), `counts?` (`{ "column", "in" }`: which of the customer's other rows count as earlier orders). |
| `order.staff` | A reduction by hand: `kind` (an enum with `percent` and `amount`, and `comp` where offered), `value`, `reason`, `by` (written by Adminium: who gave it). |
| `order.currency` | A column, `{ "value" }` or `{ "setting" }`. |
| `codes` | Where codes are typed: `table`, `via`, `typed` (text, up to 64), `code` and `voucher` (columns carrying `addOnLink` into the add-on's codes and vouchers tables, filled by Adminium), `removed?` (a row with it set is no code any more). |
| `uses` | The id of a [posting](#postings) on this table into the same add-on: where what the order used is recorded, once. |
| `frozen` | From when the price stands: `{ "to": [states] }`, `{ "column", "in" }` or `{ "column", "set": true }`. |
| `expect` | The money column a price check compares. |
| `refunds` | Money given back: `table`, `via`, `amount` and `tax?` (decided by Adminium), `of` and `taxOf?` (this table's columns the order's cost is read from), `against?` (the refund's link to the payment it gives back), `lines?` (`{ "table", "via", "line", "quantity" }`: the lines a refund returns). |

Every column Adminium writes here — a reduction, `proved`, `staff.by`, a code's links, a refund's
amount and tax — is read-only to every writer and in no public entry's `writable`.

### A design an add-on checks

A table's `check` has an add-on that keeps designs (what a shopper typed, chose and uploaded on a
ready-made design) say whether the design an order line names may be ordered as it is, and which
priced features it uses, inside the save and the dry run. From Adminium 0.3.43.

```json
{ "ref": "order_lines", "columns": [ … ],
  "check": { "by": { "addOn": "customiser" }, "design": "design_id",
             "paid": { "table": "line_features", "via": "line_id", "feature": "feature" } } }
```

| Field | Rule |
|---|---|
| `by` | `{ "addOn" }`: the add-on that answers, named in `addOns.requires` or `addOns.suggests`. It must declare [`addOn.checker`](#the-design-question). |
| `needs` | Optional. A feature of the app (`addOns.features[].id`): the rule runs only while it is on. |
| `design` | The line's link to its design: a column of this table with `rules.addOnLink` into the add-on's designs table. A line whose link is empty is not asked. |
| `paid` | Optional. Where the line keeps the features it pays for: a child `table`, its `via` (a foreign key to this table) and its `feature` column (text, enum, whole number or a link), one feature a row. Without it, the line pays for none. |

Adminium reads the line, its design and what the add-on declared it reads, asks the add-on's code
once for the save's lines, and refuses the save when:

- the add-on says a design does not stand (a reason from its closed list: `too-long`,
  `required-empty`, `font-not-allowed`, `size-out-of-range`, `colour-not-allowed`,
  `choice-not-allowed`, `part-locked`, `file-missing`, `file-kind`, `design-unknown`,
  `format-unknown`, each with the `part` it is about where it has one);
- the features the design uses are not the features the line pays for, as sets: a feature used
  and not paid for (`feature-not-paid`), one paid for and not used (`feature-not-used`), one paid
  twice (`feature-paid-twice`), each with the `feature`;
- a design's reads come to more than 400 rows (`design-too-large`), never asked on a part of them;
- the add-on cannot be asked: not installed as it should be, switched off for the app, or its code
  not loaded because nobody vouches for its package (`check-unavailable`); or its code threw, ran
  past 250 ms of computing time or answered something that is not an answer to the question (`check-failed`).

A staff save is refused `409 CHECK_REFUSED` with `details.column` (the design link), `reason`, and
`part`, `feature` or `refusals` where there are some. A public create is refused
`PUBLIC_WRITE_REFUSED` with the row (`child`, `index`), the column the guest typed the design's
code into (the link's `lookup.from`, else the link itself), the `reason` and its `part` or
`feature`: every reason is about the guest's own design. The question is asked again when a
change moves a line's design link, or a paid feature's line or feature; a removal never asks it.
The rule has no switch to turn it off: a design nobody checked is never ordered.

### Removed rows

`removal`, on a table, says what a removal of one of its rows takes and keeps:

```json
{ "ref": "deal_members", "columns": [ … ], "removal": { "reason": "required", "history": true } }
```

- **`reason`**: every door a person removes a row through takes a reason: the delete route
  (`DELETE /api/v1/data/{connection}/{table}/{record}` with the body `{ "reason": "…" }`), a bulk
  delete (`POST …/{table}/bulk` with `"reason"`, one for the batch) and the add-on kit's
  `useWrite(table).remove(key, { reason })`. It is trimmed, at most 500 characters, and written
  into the removal's audit entry (`changes.reason`). `true` asks for one; `"required"` refuses a
  removal without one (`422`, `fields.reason.code` `required`). Every other removal (an undo, a row
  taken off under its parent's save, a rule's or a move's delete, a public entry's) is written with
  `"reason": null`, no reason. A table without `reason` refuses one (`not-allowed`): nothing would
  keep it. The reason travels in the body, never in the address, which logs keep. The console's
  delete dialogs, for one row and for the rows ticked in a list, ask "Why is it removed?" on such
  a table (marked optional where it is `true`) and hold the Delete button until something is
  written where it is `"required"`. The page assistant is told which tables ask: a delete it
  proposes carries the person's reason, shown on the card before it is confirmed, and one without
  a reason on a `"required"` table is refused at the check.
- **`history: true`**: a removed row stays readable, through a row it linked to that the reader
  reads now (a deal's removed member, a job's cancelled visit), until an undo brings it back.
  Every removal keeps it, by whichever door: who removed it, when, why, and the row as it was,
  masked as the audit log keeps it (no personal data, no code). Never on a [private](#whose-a-row-is)
  table, and only on a table with a link (`fk`) to the row it is read through.

The removed rows are read by two routes:

```http
GET /api/v1/data/{connection}/{table}/{record}/removed/{childTable}
GET /api/v1/data/{connection}/{table}/{record}/removed/{childTable}/{childRecord}/history
```

The first lists the rows of `childTable` that linked to the record and were removed, newest first,
paged by `cursor` like a row's history: each with its `key`, `removedAt`, who removed it
(`actorKind`, `actorLabel`), its `reason` (`null` for none), the link column that named the record
(`via`) and the row as it was. The second is one of those rows' own history, as a live row's
history route answers it. Both answer `404` for a record the reader does not read now (as for a
record that is not there), and for a child table that keeps no removed rows (`This table keeps no
removed rows.`) or does not link to the record; `403` where the reader's role may not read the
child table. A removed row is shown only to a reader whose read of the child table would reach it:
their row limit there is judged on the row as it was, and the columns their role does not read
are left out, as a live read leaves them out. A table that never says `history` keeps nothing: a
rep cannot read a contact the admin removed, through anything.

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
  [removed rows](#removed-rows) of the table and theirs, its entries in the audit log, the name of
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
  [`appGrants`](#what-an-apps-role-may-hold-of-an-add-ons-table) lists `history`.

A right to a history everybody reads is refused at the check, and so is `history` without `read`.
A screen that is open hears that a row it shows has new values, as reading the row again would tell
it; never who wrote them. The word stays on a table that outlives its app. To keep only a column's
earlier values out of the history, and not that something was changed, use the column's
[`history: "audit"`](#columns). Needs Adminium 0.4.17.

### Kept by law

`keep`, on a table, says the law makes the business keep its rows, and why:

```json
{ "ref": "invoices", "columns": [ … ], "keep": { "law": "tax" } }
```

`law` is one of `tax` (invoices, receipts, payments), `health` (a patient's records), `contract`
(a signed agreement), `safety` (a certificate, an incident) and `working-time` (the hours people
worked, which needs Adminium 0.4.17). When a person's data is erased,
the rows of such a table are left as they are, a [copy of the person](#people) on them included,
and the erasure lists them under "What stays" with the reason, in the reader's language. Their
copies are still found and exported with the person. A copy declared `"evenIfKept": true` goes
all the same, and only that copy: the words a buyer had printed on a line of a kept order,
reached through the order (`"via": ["order_id", "customer_id"]`).

`keep` is not [`states.noDelete`](#states): that refuses a delete of a row in some states (a sent
invoice is voided, not deleted) and says nothing of the law. Needs Adminium 0.3.38.

### A column made optional

A new version may let a column of the app's own table be empty that the version before required
(`"nullable": true` where it had none, often with [`requiredWhen`](#column-rules) to ask for it only
on a condition). The update makes the column nullable in the database before it writes the new
version's rules, and the update's review lists it ("may be left empty again"), beside its other
changes to the tables. It loses nothing and changes no value. Only on a table the app made itself
and its installed version declared; never on a table it took over or shares, never a key, and
never the other way: an update makes no column required. A column the installed version already
let be empty that the table keeps `NOT NULL` (someone made it so by hand) stays as it is, and the
review says so. An update that stopped at its rules on an older Adminium (`"email" is never empty
already`) finishes when it is run again. Needs Adminium 0.3.87.

### Retired columns

An update never drops a column: one a new version leaves out stays in the table with what it
holds, and keeps requiring a value where it did, so every new row would be refused once the app
stops sending it. `retired`, on a table of an app, names such a column, and says what it becomes.
A closed list of values that grows into a table of its own (a shop's six crafts, now the shop's
own categories) is the usual case:

```json
{
  "ref": "products",
  "columns": [
    { "ref": "id", "type": "int", "role": "pk" },
    { "ref": "category_id", "type": "fk", "references": "categories", "nullable": true }
  ],
  "retired": [
    {
      "column": "category",
      "link": {
        "to": "category_id",
        "by": "slug",
        "rows": [
          { "slug": "coasters", "name": { "@t": { "en-US": "Coasters", "de-DE": "Untersetzer" } }, "position": 1 },
          { "slug": "signs", "name": { "@t": { "en-US": "Signs", "de-DE": "Schilder" } }, "position": 2 }
        ]
      }
    }
  ]
}
```

| Field | Required | Rule |
|---|---|---|
| `column` | yes | The column as the table keeps it. Not one of the table's `columns`, and retired once. |
| `link.to` | with `link` | A nullable link (`fk`) of this table: what the old value becomes. At most one retired column fills it. |
| `link.by` | with `link` | The column of the table `to` points at that an old value is compared with: its key, or a `unique` column. |
| `link.rows` | no | 1–200 rows written into that table while it is empty. A value is a plain value or `{ "@t": { "en-US": "…", … } }` (US English among the languages), as in [`seeds`](#seeds-and-widgets); each row carries its `by` value as a plain text or number, no two the same. |

The update that first retires a column, and only that one (a later version that changes the entry does not run it again):

1. **Makes the column optional**, where it requires a value and has no default: Postgres drops NOT
   NULL, MySQL modifies the column with its own type, SQLite rebuilds the table. The values it
   holds stay as they were.
2. **Writes `link.rows`** into the linked table while that table is still empty, as seeds are
   written: checked as a new row with the table's own defaults and rules, each `@t` text in the
   language of the person who runs the update. A table that already holds a row is left as it
   is, and the app's own `seeds` for that table, written later in the same update, find it filled
   and are not written.
3. **Links each row** whose `to` is empty to the row whose `by` holds its old value (the same
   value, else the same once trimmed and in one case, where that finds one row). A row whose value
   names none is left unlinked, never refused; a link already set is never moved. The links are
   written straight into the table, not saved: no stamp moves, no rule is told. Copies,
   formulas and totals the same version adds that read through the link are worked out after.

It is a step of the update (`retired-columns`, after the tables and before the columns Adminium
works out), before the new version is recorded: a failure stops the update there, and updating
again finishes it. Run again, it writes and links nothing twice. A version that still declares the
entry does not run it again. A fresh install never runs it: what a new install starts with is the
app's [`seeds`](#seeds-and-widgets). The person who runs the update is told in the server log
what was made optional, written, linked and left unlinked.

An add-on's table may not retire a column: an add-on's update does not run the step. A table
built on an add-on's shape, or a private table, takes no `link.rows`. Needs the Adminium release
that reads `retired`: an older one refuses the manifest as unknown.

### Shared tables

Two apps may use one table between them: a restaurant's point of sale and its online ordering
read and write the same menu. Each app declares the table with the same `shape`, a name and a
version (`"shape": "menu@1"`); the second app's install plan finds the first app's table and
offers to share it (the **Shared** case in [What the plan does with each
table](#what-the-plan-does-with-each-table)), with the same safe changes it would make to a table
it reuses.

```json
{ "ref": "menu_items", "shape": "menu@1", "columns": [ … ] }
```

While a table is shared:

- Rules both apps keep on it (labels, choices, column rules) are kept once: the install skips a
  rule the other app already keeps there, naming it.
- Uninstalling either app names the other on the uninstall preview, keeps the table, and hands the
  rules it kept there to the other app. Those rules survive the other app's updates, unless a
  version of it declares its own value for the same column.
- An app reinstalled beside a menu it used to share is offered it again. A table another app still
  uses is never offered for renaming out of the way.
- An app update that stops declaring a table's `shape` stops sharing it, but only while no other
  app shares the table; while one does, the update is refused `409` `SHAPE_IN_USE`, naming it.

A shared table's real rows are the venue's: the second app's [sample data](#sample-data) can leave
its demo rows for it out (`skipWhenShared`). A table has `shape` or [`builtOn`](#tables-built-on-an-add-ons-shape),
never both. See [A menu two apps share](/guides/apps/shared-menu/).

### Tables built on an add-on's shape

An add-on can define a **shape**: a set of named parts, each with its columns, the rules Adminium
keeps on them and its states. The Invoices & Receipts add-on defines `invoice@1`, whose parts are a
`document`, its `lines` and its `payments`. An app builds its own tables on it:

```json
{ "ref": "invoices", "builtOn": "invoices/invoice@1", "part": "document",
  "columns": [ … every column of the part, then the app's own … ],
  "states": { … the part's states … } }
```

`builtOn` is `<add-on key>/<shape name>@<version>`. The app must require that add-on in
[`addOns.requires`](#add-ons), or put the table in a [part](#parts) whose feature needs the add-on:
the part is then left out of an install without it. `builtOn` is not the table's [`shape`](#tables) field: that lets two
apps share one table, while two apps built on one add-on's shape each get tables of their own.

The table **spells out** every column of its part, with the part's type, nullability, enum values,
`maxLength`, `scale`, `unique`, `default` and rules, and the part's `states`. So every check of the
app reads its own manifest alone. Where a part's column refers to another part (`"references":
"document"`), the app's column refers to its own table built on that part (`"references":
"invoices"`), and a rule that names a part (a rollup's `from: "lines"`) names the app's table
instead.

What the app may add to a part, and nothing else:

- columns of its own, with any rules;
- a label, and the rules that label or narrow a part's column: `enumLabels`, `personal`,
  `validation`, `required`, `requiredWhen`, `options`, `notAfter` and `notBefore`;
- a `copy` in front of a column the part fills with a `default` (a client's own tax rate before the
  add-on's default rate): the part's default still answers when the copy comes back empty;
- in the states: more `lock.except` columns (its own columns that stay writable), `roles` on a
  move, a condition added to a move the part has (`requires.where` on a column the app itself
  added: a quote is sent only while its own `may_send` is 1; the part's own conditions stay as
  written, a condition of the app's never reads a column of the part's, and the app adds no
  move), a condition on a new row (`create.requires.where`, on a column the app itself added: no
  new quote on a closed deal, read from the deal's state the app keeps on the quote; a `create`
  the part has stays as written, a condition of the app's never reads a column of the part's, and
  a `linked`, `setting` or `time` is the part's alone; history is not held to it; needs Adminium
  0.3.35), a last day on a move the part gives none (`requires.notPast`, read from any `date` column of
  the table, the part's included: a last day only ever refuses), an effect that runs through a link
  the app itself added (`effects` with `via`, or
  `on.change`, naming the app's own link: sending a quote withdraws the one its `replaces_id`
  names, in the same write; the part's own effects stay as written and in their order), more
  tables in `children`, more columns in a child's `clearOnCreate`, and on a child the
  part ties to the state a `release` and `lockLinked` entries naming only columns the app added
  to that child (a line's own `time_entry_id`), never the part's. A `release` the part has is
  kept as it is, and a `lockLinked` entry it has keeps at least its columns.

Everything else, from a column's type to a rule that decides a value or a move, is the part's own.

The install checks each table against the shape of the add-on it will really run on: the installed
add-on, or the version the install brings with the app. A column dropped or retyped, or a rule
changed, refuses the install or update `409` `SHAPE_MISMATCH`, naming the column, before anything
is written. The app pins the shape's version: `invoice@1` is checked against the add-on's
`invoice@1`, whatever else a newer add-on ships beside it. An add-on update that no longer has a
shape version an installed app is built on is refused `409` `ADD_ON_SHAPE_IN_USE`; update the app
first. The tables themselves are the app's: two apps built on one shape get two sets of tables.

When the shape sends email, the app sends it too: its [`outbox`](#outbox) has a kind and a
producer for every kind the shape's outbox sends. The shape's document profiles (an invoice, a
receipt) are made for the app's tables when it is installed; see [Documents](#documents). For the
whole story, see [Building on an add-on](/guides/building-on-an-add-on/).

## Parts

An app can be cut into **parts** its owner switches on and off: a business that sends no crews out
switches "Jobs on site" off and never sees its pages, its roles or its rules. The screens say
"parts"; the manifest word is `modules`. A manifest that uses it sets
`compatibility.minAdminiumVersion` to `0.3.28` or later. An add-on declares none.

```json
"modules": [
  { "id": "selling", "label": { "en-US": "Selling" },      "default": "always" },
  { "id": "jobs",    "label": { "en-US": "Jobs on site" }, "default": "off" },
  { "id": "quotes",  "label": { "en-US": "Quotes" },       "default": "on", "feature": "quotes" }
]
```

| Field | Required | Rule |
|---|---|---|
| `id` | yes | kebab-case, up to 40 characters, unique in the manifest. |
| `label` | yes | A keyed [label](#conventions), `en-US` among them. |
| `default` | yes | `on` or `off`: how the part starts; the install check offers it as a tick, and the owner switches it afterwards. `always`: the part has no switch. |
| `feature` | no | One of the app's [`addOns.features`](#add-ons): the part is also off while that feature's add-ons are not all installed and connected to the app, whatever its switch says. |

1–16 parts. What belongs to a part says so with `"module": "<id>"`: a [table](#tables), a
[page](#pages), a dashboard card (an entry of a page's `layout.items`), a rule in
[`automations`](#automations), an entry in [`documents`](#documents), an outbox
[producer](#outbox) and a [`publicAccess`](#public-access) entry each name one part. A
[role](#roles) names one or several with `"modules": [...]`. Anything that names no part is always
there.

**What "off" means.** While a part is off:

- its pages are out of the sidebar, and their addresses answer `409` `PART_OFF`;
- its cards are not drawn on a dashboard of another part: the page is served without them, in
  its shared layout and in each person's own. A layout saved meanwhile keeps them where they were,
  so they are back in their place when the part is on;
- its rules start no run. A run that was already waiting is passed over, with a line in its log.
  A scheduled rule that visits each row `once` does not use a row up while the part is off;
- its documents are not drawn, its outbox producers queue nothing, its public entries answer as
  entries that are not there, and a scheduled report over one of its pages waits;
- a role whose parts are **all** off gives nothing and is offered to nobody new. Somebody whose
  every role is like that is told "nothing is switched on for you";
- a role that belongs to the part holds **nothing on the part's tables** while it is off.

**What it does not mean.** The tables and their rows stay. A role of *another* part that is
granted one of those tables goes on **reading** it: an account manager still sees a won deal's
job while "Jobs on site" has no page. Nobody writes it: a part that is off is stopped, so a
grant to create, change, delete or import its rows holds for no role until it is on again. So a
table's read grant lapses with the table's part only for a role that is itself of that part.

Switching a part on needs no update and no restart. Nothing that happened while it was off is
caught up: its rules did not run for those changes and do not run for them later. The app's own
screens are told which parts are on (`modules` in their config, `session.modules` from
`connectStaff`), and hide a screen of a part that is off; what such a screen may read is still
decided by the roles.

**A part built on an add-on the app only suggests.** A table
[built on an add-on's shape](#tables-built-on-an-add-ons-shape) cannot be made without the add-on.
Put it in a part whose `feature` requires that add-on and the app need not require the add-on at
all. Installed without it, the whole part is **left out**: its tables are not made, and what names
them elsewhere goes with them —

- the part's pages, cards, rules, documents, producers and public entries;
- a dashboard card over one of its tables, whether or not it names the part, so the dashboard
  is built without it;
- a key of [`publicKeys`](#public-access) every entry of which went with the part: a shared link's
  key is made only with the part it opens, and it is made when the part is put in and the app's
  public access allowed;
- a link column into one of its tables (and an index or a `belongs` way that reads the column);
- a kept total over one of its tables: the column stays, empty, with no rule;
- a page bound to one of its tables, a role's grants and limits on them, a starting row and a
  sample row for them;
- a role left with no part;
- a [payable](#payments) that names one of its tables: its own table, its payments table, its
  refund table, or the settings table it reads its currency, its refund switch or its hours from,
  and one that names a link column that went. A payable goes whole, never with half its
  bookkeeping: the app takes no payment for it until the part is put in. A pay-page field
  (`pageFields`) that went is only dropped from the page. A public entry's `pay` on a table no
  longer payable goes too, and with no payable left, no role of the app is given
  `payments:@:refund`.

When the add-on is connected to the app later, the part is put in: the app is applied again from
its own package, the tables and the link columns are made, and nothing that was there is touched.
A payable that comes with the part arrives switched off, as an app's payables always do.
A part that is in stays in; switching its add-on off for the app only turns the part off. The
manifest must still be valid with the part left out, and the manifest check tries it: a formula of
another table that reads the link column, for instance, is refused with "installed without
`<add-on>`".

## Maps

`"maps": true` at the top of an app's manifest says the app shows maps. A map's pictures are
fetched by each person's browser from a map server, so whether maps are shown is one switch for
the whole install. The install check of the **first** app that says this asks, with the tick on;
once somebody has answered, no later install asks again. Needs Adminium 0.3.28.

An add-on whose pages use the [`MapView` part](/guides/add-ons-with-tables/#on-a-phone) says
`"maps": true` at the top of its own manifest, and its install check asks the same question, on
its own or as one of the add-ons an app brings. Needs Adminium 0.4.14.

Until somebody answers, maps are shown: the core's own map widget works on a fresh install. The
answer is changed in **Settings → Maps**, and the operator can switch maps off for the install
whatever it says ([`ADMINIUM_MAP_SERVER=off`](/self-hosting/env-vars/#adminium_map_server)).
[Maps, places and routes](/guides/apps/maps/) says what a map asks of which server.

### A place and an area

Two [column rules](#column-rules), each on a `json` column. A column takes one of them, not
both. They need Adminium 0.3.28.

```json
{ "ref": "spot", "type": "json", "nullable": true, "rules": { "place": true } },
{ "ref": "zone", "type": "json", "nullable": true, "rules": { "area": true } }
```

**A place** is kept as one object, or `null`:

| Field | |
|---|---|
| `lat`, `lng` | The position, in degrees. |
| `by` | `"town"` or `"exact"`: how the position is known. |
| `placeId` | The town's id in Adminium's list of places. Always there for `by: "town"`; on an exact point it names the town the point is in. |
| `name` | The town's name as the list has it; or, on an exact point with no `placeId`, a label the writer gave (up to 200 characters). |
| `country` | Two letters, upper case. |

**What a pin by town means.** `by: "town"` is the middle of a town, not an address: "somewhere
in Cairo". It is what an app has when all it was given is a town's name. Adminium fills the
position in itself from its list (`placeId`), whatever position the writer sent beside it, so a
point nobody measured can never be stored as a town's or the other way round. A map draws such
a pin differently from an exact one, a distance from it is an estimate, and the way between two
stops known only as the same town is answered as unknown, never as zero, with why
(`why: "same-town"`: both stops are pinned to the town; place them to measure). If your app needs the
door, ask for an exact point.

Every way of writing the row takes the same things for a place (a staff save, an import, a
rule's step, a public entry that may write the column), and stores them alike:

| Given | Kept as |
|---|---|
| `{ "placeId": 360630 }` | `{ "lat": 30.06263, "lng": 31.24967, "by": "town", "placeId": 360630, "name": "Cairo", "country": "EG" }` |
| `{ "lat": 30.0444, "lng": 31.2357 }` | `{ "lat": 30.0444, "lng": 31.2357, "by": "exact" }` |
| `"30.0444,31.2357"` or `"geo:30.0444,31.2357"` | The same exact point. |
| A map link with the position written in it | The same exact point. Read from the link's text: Google Maps (`@lat,lng`, `?q=`, `ll=`, a pin's `!3d…!4d…`), OpenStreetMap (`#map=zoom/lat/lng`, `mlat`/`mlon`), Apple Maps (`ll=`). |

Adminium never opens a pasted link. A short link (`maps.app.goo.gl/…`), which says nothing
until it is followed, is refused.

A value that is not one of these is refused with `422`, the column named in `details.fields`
with one of:

| Code | |
|---|---|
| `place-unreadable` | Not a position: free text, a link with no position in it, `by: "town"` without a `placeId`. |
| `place-short-link` | A link that would have to be followed to say where it points. |
| `place-out-of-range` | A latitude beyond ±90 or a longitude beyond ±180. |
| `place-unknown` | A `placeId` the list of places does not have. |

**An area** is kept as a GeoJSON geometry, or `null`: a `Polygon` or a `MultiPolygon`, with
positions east first (`[lng, lat]`). A `Feature` wrapping one is taken and kept as the bare
geometry; a height after a position is dropped. Every ring is closed (its last position is its
first) and has at least four positions; the whole shape has at most 2,000 positions and 64 KB.
Refused with `area-unreadable` (not such a shape, an open ring, a position off the map) or
`area-too-large`.

Both are read back as objects on every database, in a list, on a record and through the
dashboard's own routes. An export to CSV writes a place as `lat,lng`, which an import reads
back as an exact point (JSON Lines keeps the whole object), and an area as its JSON.

A map widget takes its points from a place column: a `geo-points` query that selects a name,
then the place column, then any numbers to show (`"select": ["name", "spot", "visits"]`). Each
point says how it is known (`by`), and a row with no place is left off the map.

## Option lists

`optionLists` ships lists of answers a column can name with `options: { "list": "<name>" }`. It is
an object keyed by kebab-case list name.

```json
"optionLists": {
  "zones": {
    "label": { "en-US": "Zones", "de-DE": "Bereiche" },
    "values": [
      { "value": "Window", "label": { "en-US": "Window", "de-DE": "Fenster" } },
      { "value": "Patio", "tone": "info" }
    ]
  }
}
```

Each list has a `label` and 1–500 `values`, each with a `value` (1–256 characters) and an optional
`label`, `tone` and `description` (1–512 characters, a line shown under the answer where it is
chosen; needs Adminium 0.3.49). A list is installed once as `<key>-<name>` (`pos-zones`). The operator can edit
it like any other list, so a later version never overwrites it, and a list of that key someone
already made is left alone.

## Pages

`pages` declares the dashboard pages an app adds. An app needs at least one. Each page is built at
install over the app's real table, with the same generator the dashboard's own create screen uses,
and appears in the app's own sidebar section.

```json
{
  "ref": "pos-menu",
  "template": "page-crud",
  "title": { "key": "mft.pos.page.menu", "fallback": "Menu" },
  "titles": { "de-DE": "Speisekarte", "fr-FR": "Carte" },
  "nav": { "group": "manage", "icon": "utensils", "order": 1 },
  "bindings": { "rows": "menu_items" }
}
```

| Field | Required | Rule |
|---|---|---|
| `ref` | yes | kebab-case. It becomes the page's address, `/p/<ref>`. Every app installed on the same database shares these addresses, so start it with the app key (`pos-menu`). Another app's page at the address refuses the install (`PAGE_SLUG_TAKEN`). Any other page there is a choice on the install's review: replace it (only if nobody edited it), move it to another address, or skip the app's page. Left unanswered through the API, a released app's page is skipped with a warning, and a self-made app's install is refused (`PAGE_SLUG_UNANSWERED`). |
| `template` | yes | The page template; see below. |
| `title` | yes | An i18n message. `fallback` is the English title. |
| `titles` | no | The title in other languages, keyed by BCP 47 tag, each 1–120 characters. The sidebar shows the operator's language until the operator renames the page. |
| `nav` | yes | `{ "group", "icon", "order", "offRail"? }`. `group` is 1–80 characters, `icon` a [Lucide](https://lucide.dev/icons/) icon name (1–60 characters), `order` an integer. `"offRail": true` keeps the page off the sidebar; see [A page kept off the sidebar](#a-page-kept-off-the-sidebar). |
| `bindings` | no | Which of the app's tables the page reads: an object from a page-local name to a `requiredSchema` table ref. |
| `config` | no | Page configuration: a `form` for a record page, a `layout` for `page-dashboard`, a `calendar` for `page-calendar`, a `board` for `page-board`. |
| `feature` | no | The id of one of the app's [`addOns.features`](#add-ons). Until every add-on the feature requires is installed, attached to the app and switched on there, the page leaves the sidebar and is listed apart, with the add-ons it needs. |
| `module` | no | The [part](#parts) of the app the page belongs to. While that part is off the page leaves the sidebar and its address answers `409` `PART_OFF`. Needs Adminium 0.3.28. |
| `envelope` | no | A self-made app's only: the page as a person arranged it, in place of `config`. See [A page's envelope and its views](#a-pages-envelope-and-its-views). Needs Adminium 0.3.49. |
| `views` | no | A self-made app's only: 1–24 shared views of the page. Needs Adminium 0.3.49. |

**Templates.** A table-bound template reads one table: `page-crud`, `page-board`,
`page-calendar`, `page-scheduler`, `page-directory`, `page-master-detail`, `page-queue-inbox`,
`page-log-viewer`, `page-files`, `page-chat` and `page-settings`. Give it `bindings`. A single entry names its table
whatever its key (`{ "items": "menu_items" }`); with several entries, the one keyed `rows` is the
page's own table. `page-settings` draws its table as one record: the row's form, laid out by
`config.form` as a `page-crud` form is, with Save and no list. With no row yet the form makes the
first one. It is meant for the app's settings table (`outbox.settings.table`). Needs Adminium 0.3.80;
an older one shows the person's notification settings on that page. `page-dashboard` reads from several tables and takes its widgets from
`config.layout`.

**Config.** `config.form` and `config.layout` name the app's tables and columns by their short
refs; Adminium binds them to the real tables at install. The plan refuses a form or layout that is
not well formed or that names a column or table the manifest does not declare. The manifest check
refuses a form field whose `control` is not one the form has, so it fails there and not at install:
a column field takes `text`, `title`, `textarea`, `mono`, `email`, `url`, `phone`, `password`,
`number`, `currency`, `stepper`, `slider`, `date`, `time`, `datetime`, `select`, `segmented`,
`pill-switch`, `choice-cards`, `toggle-row`, `check-row`, `chips`, `reference`, `reference-chips`,
`image`, `avatar`, `attachments`, `picture`, `json`, `readonly` or `calendar`, and a `relation`
field `reference-chips`, `check-rows` or `child-rows`. There is no `file` control: a
[file column](#files-in-a-column) names no control and gets its own (or names `attachments`,
`image` or `picture`). Other problems do
not block the install: a page with no `bindings`, an unknown template, or a table that cannot back
its template gives a page that is created empty and says so, and the install report lists it.

A form's `reference` field may narrow its picker by another field of the same form:
`"reference": { "scope": { "field": "order_id", "column": "order_id" } }` offers only the rows of
the target whose `column` holds the value the form's `field` has now (a proof's order line, among
the lines of the order chosen above it); while that field is empty, it offers every row. `field` is
a column of the page's table, `column` one of the target table. It narrows the choices and is no
rule: a row saved another way keeps its value. Needs Adminium 0.3.53: a manifest that uses it
must name 0.3.53 or later as its `minAdminiumVersion`, or its check refuses it.

A form field's `help`, the line under it, may be given in each language: `"help": { "en-US": "As on
the passport", "de-DE": "Wie im Pass" }` (1 to 16 language tags, 200 characters each). Each reader
sees their own language, else the same language of another country, else `en-US`. A field may be
shown only while another field of the form holds one of some values: `"showWhen": { "field":
"delivery", "in": ["courier"] }` (1 to 20 values). The other field is one of the same form, and a
field shown only sometimes is never `required`. Both need Adminium 0.4.0-rc.5; a plain-text `help`
is read by every release.

A form's chips field (`"control": "reference-chips"`) may name the table it picks from or the
link table between the two (`"relation": "clinician_visit_types"`). A link table is one that
holds the two foreign keys and nothing else to fill, with or without its own `id`. A field the
install cannot bind is listed in the install report, and the page gets the form Adminium makes. A
designed field the form cannot show says so in its place.

`config.calendar` names the columns a `page-calendar` plots by:

```json
"config": { "calendar": { "start": "starts_at", "title": "patient_id.name", "category": "visit_type_id" } }
```

| Field | Required | Rule |
|---|---|---|
| `start` | yes | A `date` or `timestamptz` column of the page's table: where each row is plotted. |
| `end` | no | A `date` or `timestamptz` column: where a row that spans time ends. |
| `title` | no | A column of the page's table, or `<fk column>.<column>`: a column of the table that foreign key points at (the patient's name). |
| `category` | no | A column of the page's table: what the rows are coloured and filtered by. |

The manifest is refused when a name is not a column of the right table and type. Without
`calendar`, a table with a booking rule is plotted by the booking's `start`; any other table by
the first date Adminium finds. On a page with a `form`, **Add event** and a click on an empty day
open that form, with the day filled in.

`config.board` says what the columns of a `page-board` are. It needs
`"minAdminiumVersion": "0.3.28"`.

```json
"config": { "board": {
  "column": "stage_id",
  "columnsFrom": { "table": "stages", "label": "name", "order": "position", "badge": { "column": "odds", "as": "percent" } },
  "title": "name",
  "totals": [{ "column": "amount", "fn": "sum" }, { "column": "weighted_value", "fn": "sum" }],
  "only": { "state": "open" },
  "card": {
    "link": "company_id.name",
    "person": "owner_id",
    "amount": "amount",
    "secondAmount": { "column": "weighted_value", "label": "w", "labels": { "de-DE": "gew." } },
    "daysSince": { "column": "entered_stage_at", "warnFrom": 14, "alertFrom": 30, "label": "in stage", "labels": { "de-DE": "in der Phase" } },
    "date": "expected_close"
  },
  "toolbar": { "total": true, "person": "owner_id" },
  "note": { "text": "Columns come from Stages", "texts": { "de-DE": "Die Spalten kommen aus den Phasen" }, "href": "/p/crm-stages" }
} }
```

| Field | Required | Rule |
|---|---|---|
| `column` | yes | The column of the page's table a card is placed by. With `columnsFrom` it is a link (`"type": "fk"`) to that table. Without `columnsFrom` it is an `enum` column, and the board's columns are its values. |
| `columnsFrom` | no | `{ "table", "label", "order", "badge" }`: the table of the app whose rows are the board's columns, the column of it a board column is headed with, and the column the board's columns are ordered by. `order` may be left out; the columns are then in the order of their key. `badge` is `{ "column", "as" }`: one more column of that table, shown small beside each heading. `as` is `"percent"` (a share kept as a fraction: 0.1 reads "10%"), `"number"`, or `"text"` (the default: as kept, up to 24 characters). |
| `title` | no | The column of the page's table a card is titled with. Left out: the table's own title column. |
| `totals` | no | One or two `{ "column", "fn" }`: a number or money column of the page's table, and `sum` or `avg`. Each column's header shows the figure beside its count. |
| `only` | no | Which rows of the page's table are cards on the board: one to three `"column": value` or `"column": [values]` (up to 20 values each). A row is a card when every column named holds its value, or one of its values. Left out: every row. |
| `card` | no | What a card shows under its title, each from a column of the page's table; at least one of: `link` (`"<link column>.<column>"`: a column of the row the link points at, such as a company's name), `person` (a staff column, `rules.staff`, shown as the person's name), `amount` (a number or money column), `secondAmount` (`{ "column", "label", "labels" }`: a second number or money column, drawn at the end of the amount's line after its short `label`, such as a deal's weighted value "w €1,240"; `labels` gives the label in other languages by their tag; needs `minAdminiumVersion` 0.3.35), `daysSince` (`{ "column", "warnFrom", "alertFrom", "label", "labels" }`: whole days from a date or time column to today; from `warnFrom` days the figure is amber and from `alertFrom` red, both optional, 1 to 3650, `warnFrom` the smaller; `label` says what the days are, after the figure: "12 days in stage", with `labels` by language; the label needs `minAdminiumVersion` 0.3.35) and `date` (a date or time column, shown as a day). A label is 1 to 40 characters, and `labels` needs `label`. |
| `toolbar` | no | `{ "total", "person" }`, at least one (0.3.35): a line drawn above the board. `"total": true` shows how many cards the board holds and each of its `totals` over all of them. `person` (a staff column, `rules.staff`) is a filter: "Everyone" and each person who holds a card on the board. The board's `note` is drawn at the line's end. |
| `note` | no | `{ "text", "texts", "href" }`: one sentence of up to 200 characters drawn above the board; `texts` gives it in other languages by their tag, as a page's `titles` does; with `href`, a path on this server starting with one `/` (a page is `/p/<its ref>`), the sentence is a link. |

With `columnsFrom` the board draws one column for each row of that table, a row with no card
too, and reads them when the page opens. A row added, renamed, moved or removed there changes the
board for everybody looking at it who may read that table, about a second later, with no update of
the app; so does a card a colleague saves. A card whose link is empty is on no column. Dropping a card on a column saves that row's key in the card's link, as any save of the
record would: where a role's limit or a state rule refuses the save, the card goes back and the
board shows the reason.

The count and the totals in a column's header are worked out on the server, over the rows the
person may read: a rep held to their own deals sees the count and the worth of their own. Money
is shown in the column's own currency when it has one, else in the install's. A board draws the
first 200 cards of its table; the count is of all of them. It draws the first 100 rows of
`columnsFrom.table` as columns, and says so when that table has more.

Everything `card` draws is read by the server as the person looking, like the headers. The linked
row's column is empty when their roles do not read that table, or do not reach that row. A person
is shown by name and never by id, on the rule of the people list: a signed-in reader is told the
name of somebody who is here or is a sample person; anybody else (suspended, only invited,
removed) is drawn as nobody. The days are counted on the server's clock, on the calendar of where
the business is, so a browser with the wrong date draws the same card; a row with no date has no
figure, and a date still to come counts 0. With `daysSince` the cards are listed longest-waiting
first. The two totals of a header are each named by their column's label ("Amount €12,400 ·
Weighted value €1,240"); a total takes a line of its own where the heading has no room. A role
that may not read the `badge` column sees the board without the badge.

The toolbar's total is the server's, worked out over every card the person may read (their row
limits, and `only`), never a sum of the cards drawn: a board of 340 deals draws 200 cards and its
toolbar counts 340. The person filter offers the people who hold a card the person reads, named as
the people list names them, the most cards first (30 at most); a card with nobody in the column is
among "Everyone" only. Choosing a person narrows the cards, each column's count and totals, and
the toolbar's total to that person's cards, still within what the person looking may read: a rep
held to their own deals who chooses a colleague sees no card. The choice holds while the page is
open.

`only` makes the board a board of some of its table's rows: `"only": { "state": "open" }` is the
open deals, `"only": { "kind": ["new", "renewal"], "hot": true }` the hot deals of two kinds. It
holds for the cards and for the headers alike, so a column's count and totals are of the cards
`only` keeps. A column of `only` is an `enum`, a `bool`, a link (`fk`, by the key it holds),
`text` or a whole number (`int`, `bigint`) of the page's table, and not the board's own `column`;
a value of an `enum` is one of its values, and a value of a link is of the kind the table it links
to is keyed by: a whole number for an `int` or `bigint` key, text for any other. A card added on
the board is given each value `only` names alone (`"state": "open"`, not a list), so it is on the
board; where the table's own rules refuse that value for a new row, the add is refused and the
board says why. A role that may not read a column `only` names (it is
not among the role's `readable` columns, or it is personal data the role may not read) gets
neither the cards nor the figures: the headers show no count and no total, never those of every
row. So name a column every role that opens the board may read.

The manifest is refused when `column` is not a link to `columnsFrom.table` (or, with no
`columnsFrom`, not an `enum`), when a name is not a column of the right table, when a total is not
a number or money column, when `only` names the board's own `column`, a column of another type
or a value its column cannot hold, when a `card` names a link that is no link, a person that is no
staff column, an amount that is no number or a day that is no date, when a `note` opens anything
but a path on this server, and on a page that is not a `page-board`. The install checks the
same against the tables as they really are: a board that cannot be built as named is not built as
another one. Its page is created empty and the install reports why (`PAGE_BOARD_INVALID`).
Without `board`, a board's columns are the values of the workflow column Adminium finds, as
described under
[A board with its own columns](/guides/apps/manifest-by-task/#a-board-with-its-own-columns).

**Links that open a list filtered.** A link in a layout (a metric card's `href`, the toolbar's
`link`) may open a records page on some of its rows: `/p/<page ref>?f.<column>=<op>:<value>`, with
one `f.` piece per column, up to 8. "Overdue" leads to
`/p/studio-invoices?f.status=eq:sent&f.due_on=before:today`, and the page shows a chip for each
piece.

| Piece | Rows it keeps |
|---|---|
| `eq:<v>`, `neq:<v>`, `in:<a,b>` | The value, not the value, or one of up to 50 values. |
| `gt:`, `gte:`, `lt:`, `lte:` | A number, or a day. |
| `before:<day>`, `after:<day>` | A date or time before or after that day. |
| `before:now`, `after:now` | A time before or after this moment. |
| `month:this`, `month:last` | A date or time in this or last month. |
| `set`, `unset` | Has a value, or has none. |

A day is `YYYY-MM-DD`, `today`, or a whole number of days from it: `today-30`, `today+7` (at most
3660 either way). Days are the venue's: on a time column a day is the whole day where the venue
is. `now` is for time columns only. The pieces are worked out on the server when the page opens,
so `today` is always the day it is read. A piece the column cannot take (an unknown column, a
personal column the reader may not see, `gt` on a yes/no, a value that is not a number) is left
out, and its chip says so; the page never fails.

**Updates.** A page nobody has edited is rebuilt when the app is updated. A page the operator
edited is left as they left it. Uninstalling an app does not delete its pages.

### Tab words, filters and bulk actions

A `page-crud` page bound to a table may say four more things in its `config`. A manifest that
uses `tabs` or `bulk` sets `compatibility.minAdminiumVersion` to `0.3.18` or later, and one that
uses `columns` to `0.3.47` or later.

```json
"config": {
  "tabs": { "receipts": { "empty": "Nothing received yet", "emptyBody": "A receipt shows here.", "noNew": true } },
  "filters": [{ "column": "status", "control": "any-of" }, { "column": "ordered_on" }],
  "columns": ["name", "status", "on_hand", "ordered_on"],
  "bulk": [{
    "id": "reorder", "label": "Reorder",
    "child": { "table": "reorder_requests", "via": "point_id", "form": ["note"] },
    "set": { "source": "list" },
    "where": { "column": "state", "eq": "low" },
    "confirm": { "title": "Reorder {count} items?", "body": "One request is made for each.", "columns": ["name", "on_hand"] },
    "done": "{count} requested"
  }]
}
```

| Key | Rule |
|---|---|
| `tabs` | Keyed by a child table: one with a foreign key to the page's table. `empty` and `emptyBody` are what the tab says while it holds no row; `noNew: true` takes its "New" away, for rows made elsewhere. It words a tab the page already has: it adds none and renames none. |
| `filters` | Up to 6 columns of the page's table, each once. `control` is `one-of` or `any-of` for a choice, `yes-no`, `record` for a link, `date-range` or `number-range`; left out, the column's type decides. A free text column and the key cannot be filtered. |
| `columns` | The columns the list opens on, in this order: 1 to 8 columns of the page's table, each once, never a secret or a code kept from staff. Every other column of the table is written after them, hidden, so the page's column settings offer each one to switch on. Left out, the list opens on the columns Adminium ranks first (on a table of prices, the prices). A page somebody has edited keeps its own columns on an update. |
| `bulk` | Up to 2 actions on the rows ticked in the list. Each adds one row of `child.table` per ticked row, linked through `via`, with `form` (up to 4 columns) typed once for all of them and `set` written on each. `where` keeps only the ticked rows that hold a value. `confirm.columns` (up to 8) are shown for each row before anything is made. |

A bulk action's `confirm.title`, `confirm.body` and `done` may name `{count}`, the number of rows,
and nothing else. Its `where` and `confirm.columns` never name a secret column or a code kept from
staff. A dashboard page's toolbar takes `layout.toolbar.links` in place of `link`: one or two
links of the same shape, at most one of them with `"tone": "primary"`.

**A link to the app's own staff side.** A toolbar link, or a card's `href`, may name `"@staff"`:
the app's staff screens, wherever the app placed them (inside the dashboard, or on their own
address in a new tab), as the sidebar's "Open the staff screens" opens them. `"@staff/<path>"`
opens one screen of them: `"@staff/approvals"` is `/a/<app key>/approvals` inside the dashboard,
or `approvals` under the side's own address. The path is a path under the side, as a
[`navLinks`](#navlinks) entry's is: plain segments of letters, digits, `.`, `_`, `~` and `-`,
with no query, no `#` and no `..`; the manifest is refused otherwise, and when the app has no
`staff` frontend. A link is drawn only when the side can be opened. `@staff/<path>` needs
Adminium 0.3.28 (an older release draws no such link).

```json
"layout": { "version": 1, "toolbar": { "links": [
  { "label": "Approvals", "labels": { "de-DE": "Freigaben" }, "href": "@staff/approvals", "icon": "clipboard-check", "tone": "primary" }
] }, "items": [] }
```

**A dashboard card of a part, and its column headings.** A card of an app's `page-dashboard`
(an entry of `layout.items`) may say which [part](#parts) of the app it belongs to with
`"module": "<id>"`: while that part is off the card is not drawn, for everybody, and the page
stays whole. A table card's columns (`config.columns`, as a `data-grid` heads them and a
`detail-key-value` names its rows) may give their heading in other languages with `labels`, keyed by tag as a page's `titles`
are: each reader sees the heading in their language, else `label`. Both need Adminium 0.3.28.

```json
{ "i": "unclaimed", "widget": "kpi-stat-card", "x": 3, "y": 3, "w": 3, "h": 3, "module": "inbox",
  "config": { "title": "Unclaimed enquiries", "binding": { "kind": "table-query", "source": { "name": "enquiries", "type": "table" }, "shape": "metric+delta", "aggregations": [{ "fn": "count", "alias": "n" }] } } }
```

A card's figures (`aggregations[].fn`) are the query descriptor's: `count`, `count_distinct`,
`sum`, `avg`, `min`, `max`, `median` and `percentile`. `median` (from Adminium 0.3.35) is the middle
value: the mean of the two middle numbers of an even count, the earlier of the two middle days of a
date column. `min`, `max` and `median` of a date or a time column answer the day itself (0.3.35),
in a single figure, a figure and its prior window, or beside a number in a ranking: see
[a figure is a number, or a day](/guides/pages/overview-widgets/#a-figure-is-a-number-or-a-day).

```json
"columns": [{ "name": "name", "label": "Rep", "labels": { "de-DE": "Verkäufer", "ar-EG": "المندوب" } }]
```

### navGroups

`navGroups` names the headings inside the app's sidebar section. Up to 12.

```json
"navGroups": [
  { "key": "manage", "label": { "en-US": "Manage", "de-DE": "Verwalten" }, "order": 1 },
  { "key": "records", "label": { "en-US": "Records", "de-DE": "Aufzeichnungen" }, "order": 2 }
]
```

Each group has a kebab-case `key`, a keyed [label](#conventions) (must include `en-US`) and an
integer `order`. A page whose `nav.group` is one of these keys is listed under that heading, in
`nav.order`. A page whose group is not declared (an Overview, say) is listed first, with no
heading.

### A page kept off the sidebar

An app with many tables has many pages, and its sidebar section need not list them all. A page
whose `nav` says `"offRail": true` is left out of the sidebar and is a page in every other way:

```json
{ "ref": "crm-stages", "template": "page-crud", "title": { "key": "mft.crm.page.stages", "fallback": "Stages" },
  "nav": { "group": "selling", "icon": "milestone", "order": 1, "offRail": true },
  "bindings": { "rows": "stages" } }
```

It opens at its address (`/p/crm-stages`), a record of its table opens on it, and search, the
command palette and the assistant's "where is" find it, for whoever may view it
(`page:@crm-stages:view`). Somebody who may not view it finds it nowhere, as with any page: the
key hides a page from the menu and from nobody's reach. A heading of the section whose every page
is kept off the sidebar is not drawn. The only value is `true`; leave the key out for a page on
the sidebar. An owner who edits the page keeps their edit and this key stays the app's to say.
Needs Adminium 0.3.28.

### navLinks

`navLinks` adds entries to the app's sidebar section that are not pages. Up to 24. An entry does
not write an address: it names one of a closed list of places, and Adminium writes the address.

```json
"navLinks": [
  { "ref": "approvals", "label": { "en-US": "Approvals", "de-DE": "Freigaben" },
    "nav": { "group": "selling", "icon": "badge-check", "order": 7 },
    "to": { "side": "staff", "path": "/approvals" } },
  { "ref": "rules", "label": { "en-US": "Rules" },
    "nav": { "group": "setup", "icon": "workflow", "order": 1 },
    "to": { "screen": "automations" } }
]
```

| Field | Required | Rule |
|---|---|---|
| `ref` | yes | kebab-case, up to 60 characters, used once. |
| `label` | yes | A keyed [label](#conventions) (must include `en-US`). Shown in the reader's language. |
| `nav` | yes | `{ "group", "icon", "order" }`, as a page's: the entry sits among the pages of its group, in `order`. |
| `to` | yes | Where it opens: `{ "screen": … }` or `{ "side": "staff", "path"? }`, below. |
| `module` | no | The [part](#parts) of the app the entry belongs to. It leaves the sidebar while the part is off. |

| `to` | Opens | Shown to |
|---|---|---|
| `{ "screen": "automations" }` | The dashboard's Automations, showing only the rules this app brought (`/automations?app=<key>`). | Whoever may manage automations. |
| `{ "screen": "email-templates" }` | The dashboard's Emails, showing only the documents this app brought (`/email-templates?app=<key>`). | Whoever may manage settings. |
| `{ "screen": "settings" }` | The app's own page in the console: its parts, its sample data, its add-ons. | Whoever may manage apps. |
| `{ "side": "staff" }` | The app's staff side: its first screen, or the screen at `path`. Inside the dashboard for a side shown there, else on its own address in a new tab. | Whoever may open the staff side (`app:@:staff`), while the side is served. |

`path` is a path under the side: `/` then plain segments (letters, digits, `.`, `_`, `~`, `-`),
with no query, no `#` and no `..`. An entry is listed only to somebody who can open what it opens;
nobody else is told it exists. The two narrowed screens show a line saying what is shown, with a
way back to everything, and they only narrow: nobody sees a rule or an email there that the whole
screen would not list for them. An entry to the staff side needs a `staff` frontend. Needs
Adminium 0.3.28.

## Frontends

`frontends` declares the app's own screens: a **staff** side, a **customer** side, a **mobile**
side (a phone app), or any of them together. At least one is required, and each side may appear
once. The Adminium dashboard itself is always
there and is not declared.

```json
"frontends": [
  { "side": "staff", "kind": "spa", "entry": "index.html",
    "routes": { "pos": "/" }, "placement": "external" },
  { "side": "customer", "kind": "spa", "entry": "index.html",
    "routes": { "book": "/", "manage": "/manage" } }
]
```

| Field | Required | Rule |
|---|---|---|
| `side` | yes | `staff`, `customer` or `mobile`. |
| `kind` | yes | `spa`, `electron` or `none`; `expo` for the `mobile` side, and for it alone. |
| `entry` | no | The frontend's entry file (`index.html`). |
| `env` | no | The environment variables the frontend reads, each `{ "required": boolean, "example"?: string }`. |
| `routes` | no | The views this side owns, from a view name to a path. |
| `placement` | no | Staff side only: `internal` opens the screens inside the dashboard, `external` on their own address (a till). The operator can change it. Absent means `internal`. |
| `enabled` | no | Whether the side starts switched on. Absent means on. |
| `records` | no | Staff side only: where a record opens on this side, from a table ref to a path with one `{id}`; see [Where a record opens](#where-a-record-opens). Needs Adminium 0.3.28. |
| `instances` | no | `true`: the side reads its instance base and sends the `X-Adminium-Install` header, so every copy of the app (one per database) opens it. Without it, only the first copy's screens open; a later copy brings its pages, tables, roles and rules, and says its screens open for the first install only. See [An app on several databases](/self-hosting/apps-per-database/#screens-of-a-later-copy). Needs Adminium 0.3.49. |
| `embed` | no | Customer side only: the screens a website on "Your websites" may show in a frame, as `{ "paths": [...], "modes": ["inline", "button", "floating"] }`. A path is `/book`, or `{ "path", "label", "choose" }` where `choose` names a query and a table's two shown columns for the snippet maker. See [An app's screens on your website](/guides/apps/on-your-website/). Needs Adminium 0.3.71. |

| `offline` | no | Staff side only: the routes that open again without a signal, as `{ "routes", "reads", "hours", "rows" }`; see [Pages that open without a signal](#pages-that-open-without-a-signal). Needs Adminium 0.4.17. |

### Pages that open without a signal

A page may open again on a phone that has no signal. An app says so on its staff side, an add-on
on a page of its own ([`addOn.pages`](#add-ons)):

```json
{ "side": "staff", "kind": "spa", "entry": "index.html",
  "offline": { "routes": ["/my-tours"], "reads": ["departures", "guests"], "hours": 36, "rows": 500 } }
```

| Field | Rule |
|---|---|
| `routes` | Staff side only, and required there: 1–8 paths under the side. A route covers what lies below it (`/my-tours/42`). An add-on's page has no `routes`. |
| `reads` | 1–12 of the package's own tables, by short name. Rows of any other table are never kept. |
| `hours` | 1–36: how long rows are shown after the server last answered. |
| `rows` | 1–500: the most rows kept, all of the page's reads together. |

`reads` may not name a table that is `special` or `private`, or one with a `readLog`: their rows are
never on a phone. The word needs `compatibility.minAdminiumVersion` `0.4.17` or later. What a phone
keeps, when it throws it away, and how a screen is built for it:
[Pages that open without a signal](/guides/apps/without-a-signal/).

### Where a record opens

Adminium gives people links to records: a notice in the bell, the button of the notice's email, a
search hit. Each opens the dashboard's record page. An app whose staff side has a screen of its
own for a record says where, per table:

```json
{ "side": "staff", "kind": "spa", "entry": "index.html", "placement": "external",
  "records": { "deals": "/deals/{id}", "quotes": "/quotes/{id}", "companies": "/companies/{id}" } }
```

Each key is one of the app's table refs. Each value is a path under the side: `/`, then plain
segments (letters, digits, `.`, `_`, `~`, `-`), and `{id}` as one whole segment, exactly once. It
has no query, no `#`, no `..` and no host: the address can only be a screen of this side. `{id}`
is the record's key as the dashboard's record page takes it (a key of several columns is their
values as a JSON list), written as one segment whatever it holds.

Who gets the app's address is decided for each person. Somebody whose roles open the staff side
(`app:@:staff`) gets it, while the app is on, the side is switched on and the table's part is on.
Everybody else keeps the dashboard's record page. Then:

- **A notice** (`GET /api/v1/me/notifications`) carries the address in `actionUrl`
  (`/apps/<key>/staff/deals/12`; `/a/<key>/deals/12` for a side shown inside the dashboard) and
  `opens: { "appKey", "path" }` with the path under the side (`/deals/12`), which the app's own
  screens route on. It is asked again each time the list is read, so a role given or taken later
  moves a notice already written.
- **The notice's email** carries the same address in its button: on the host mapped to the staff
  side when there is one, else under the server's public address.
- **A search hit** (`GET /api/v1/search`) carries `opens: { "appKey", "path", "url" }`. A table
  with an address is searched for somebody who reads it and opens the staff side, even with no
  page of the dashboard to land on; `pageSlug` is then empty.

Somebody who is signed out and follows the address is sent to sign in and brought back to it. The
way back is followed only to a path of the same address, and on the dashboard's own address only
into an app's screens. Only the staff side takes `records`. A table left out with its part takes
its address with it.

A `mobile` side is `{ "side": "mobile", "kind": "expo" }` and nothing more: it is a phone app in
`apps/<key>/mobile/`, which Adminium serves to nobody and no package carries, so it has no entry,
routes, placement or switch. What it has is a key of its own kind for the public API, made at
install beside the customer key: see [A phone app for an app](/guides/apps/phone-app/). A
manifest with a `mobile` side needs the Adminium that knows it or a newer one
(`compatibility.minAdminiumVersion`); an older one refuses the whole manifest.

Adminium serves each web side at `/apps/<key>/<side>/`. The staff side needs a signed-in user; the
customer side is public and calls the [public API](/guides/public-api/endpoints-and-keys/) with the
app's `customer` browser key, which the install creates. A staff side can be handed a second key
for a screen of its own; see [publicKeys](#publickeys). Each side reads its `surface-config.json` at boot: the real table
names, the app's settings and, for the staff side, the connection, the venue's time zone and
currency, who is signed in, the language they chose in Adminium (`locale`, as a tag such as
`ar-EG`, with its `dir`), and `access`: which of `read`, `create`, `update` and `delete` they
hold on each of the app's tables, and the app's roles they hold. A staff screen uses it to leave
out a button whose write would be refused; the data API still checks every write. The staff
side's config also carries `kit`, the address of Adminium's own larger parts for a screen that
draws one itself (see [Adminium's own parts on an app's screen](/guides/apps/kit-parts/)), and
`maps`: whether maps are on, the map server's address, and whether routes along roads are on.

## Whose a row is

A role can be held to some rows of a table (see [Whose a row is](/guides/apps/whose-a-row-is/)).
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
table's [`indexes`](#tables): a limited list is as fast as an unlimited one with the index, and
several times slower without it.

**On an add-on's table** the same words are read from Adminium 0.4.14 (`compatibility.minAdminiumVersion`):
a staff column, `belongs` with every way above, and `rows` in the add-on's own roles. A way names the
add-on's own tables and nothing of an app's; `private` and `readLog` stay an app's. See
[Rows that are somebody's](/guides/add-ons-with-tables/#rows-that-are-somebodys).

**`access`**, on a table, with the one value `"named"`: only a role that names the table reaches it. A role that
may use every table (Viewer, Editor and Admin among them) reads nothing of it, in lists, search, exports, the
activity log or the assistant, and lifts no limit another role sets on it. A Super Admin still does. The mark stays
when the package is uninstalled and its table is kept. An add-on's table takes it from Adminium 0.4.17: see
[A table only named roles read](/guides/add-ons-with-tables/#a-table-only-named-roles-read).

**`private`**, on a table, with a `belongs` of plain staff columns only (no `via`, `through` or
`person`): its rows are read by their own people and by nothing else. No other table's rows are
reached through a private table but by those same people (below), nothing is copied out of it,
no total of its rows is kept elsewhere, and it is not exported, imported, reported on a schedule,
drawn into a document, read by a rule or handed to an owner's code. An update of the app is the
only thing that sets or removes the mark.

For what the law protects most, see [Special data](#special-data).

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

**`rows`**, in a role's [`limits`](#roles) for a table, says which rows its read, update and
delete reach, each on its own:

```json
"limits": { "deals": { "rows": { "read": { "reach": "team", "unowned": true }, "update": { "reach": "own" } } } }
```

`reach` is `own`, `team` or `all`; `unowned: true` adds the rows nobody belongs to (a row linked to a
colleague who has no account yet is that colleague's, not nobody's); `while`
(`{ "column", "in": [...] }`) holds the reach to rows whose column has one of those values now,
and `all` is written only with a `while`. An action left out reaches every row. The table must
declare `belongs`. A manifest is refused when a role holds a limit on a table of which another
table keeps a stored total (a [`rollup`](#column-rules)), unless that table is reached `via` the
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
0.4.0-rc.16 (`rows.listedWhile`). See [Quizzes](/guides/apps/quizzes/#grading-a-listing-that-says-who-grades).

An action may name **several reaches**, as a list of one to four: any one of them is enough, and
each is its own whole test (its `while`, `unowned` and `by` hold for it alone), as two roles'
reaches are. An account manager reads every won deal, and an open one only while he is listed on
it:

```json
"limits": { "deals": { "rows": { "read": [
  { "reach": "all", "while": { "column": "state", "in": ["won"] } },
  { "reach": "own" } ] } } }
```

No reach of the list is written twice, and the checks above hold for each. A private table's
reach stays `{ "reach": "own" }` alone. A list needs Adminium 0.3.28.

A row of a table reached through its parent (`via`) is hung, by a writer held to some rows of it,
only under a parent their reach of THAT table reaches: a parent that is theirs (or somebody's
they lead, with `team`), or nobody's when the reach takes `unowned` rows. Reading the parent is
not enough: the account manager above reads every won deal and comments only on a deal he is on
(403, reason `parent-not-theirs`). A row a staff column of its own names them in (a stamp of
its maker, say) is theirs whatever its parent, unless every reach of theirs on the table leaves a
listing out (`notThrough`, above); a table that also lists people `through`, or reads a person
from a linked row, is not judged this way.

Apart from any limit, **the columns that decide whose a row is** (the staff columns the table's
own `belongs` names) are changed only by somebody the stored row names in one of them, or who
leads that person where the role's reach is `team`. Somebody who reaches the row another way (a
helper listed on it, a cover, the owner of its parent) works on the row and cannot give it away
or take it. A record's `handOver` button frees whom the row may go to, not who may hand it over.

Where such a column is kept as a copy of the row's parent (`copy` with `mode: "always"`), the
person is decided by the link: a writer held to some rows sets that link only to a parent that
names them there (or somebody they lead, with `set: "team"`), and is refused 403 with reason
`parent-not-theirs` otherwise. And the person column of a table that another table's `belongs`
reads `through` takes only somebody who reads at least one of those tables (422, the field
marked `cannot-open`), whoever writes: a person on the dashboard, a bulk edit, an import (by
somebody nothing limits too), a rule's write step, the row an effect moves, a timed move, and
the owner's code. Every one of them is judged on the row as its rules leave it, a person's own
change and new row included (from 0.3.35), so a stamp that puts a person into such a column (its
writer, or a person copied from another column) is held to the same. See
[Whose a row is](/guides/apps/whose-a-row-is/).

**`handOver`**, on one of a table's [`states.actions`](#states), marks the one write in which a
person limited to their own rows may name a colleague: the button asks for a staff column and
sets it to anybody.

```json
{ "id": "hand-over", "label": { "en-US": "Hand over" }, "set": {}, "in": ["open"], "ask": ["owner_id"], "handOver": true }
```

Anybody, that is, who can work the row: an active person whose roles read and change the table,
with a reach that holds the row in the state it is in (an account manager who reaches a deal
once it is won is not given an open one). Anyone else is refused 422, the field marked
`cannot-open`. A writer held to some rows who names somebody by a plain change, in a column
whose `belongs` way says `set: "anyone"`, is held to the same: the button is not the only door
to the column.

**`carries`**, beside `handOver`, moves the old person's child rows to the new one in the
hand-over's own write: a deal handed over takes its owner's booked visits and open follow-ups
along, and leaves a visit already made, and a colleague's rows on the deal, where they are.

```json
{ "id": "hand-over", "label": { "en-US": "Hand over" }, "set": {}, "in": ["open"], "ask": ["owner_id"], "handOver": true,
  "carries": [
    { "table": "site_visits", "via": "deal_id", "column": "rep_id", "where": [{ "column": "state", "in": ["booked"] }] },
    { "table": "follow_ups", "via": "deal_id", "column": "owner_id", "where": [{ "column": "done", "eq": false }] } ] }
```

| Key | Meaning |
| --- | --- |
| `table` | A table of the app with a foreign key to this one. |
| `via` | That foreign key. |
| `column` | The child's staff column (`rules.staff`) that moves: only rows where it names the row's OLD person move, and they are given the new one. |
| `from` | The staff column of this row the person is read from: one of the columns the button `ask`s for. Left out when the button asks for one staff column. |
| `where` | 1–8 conditions on the child row, as a move's `requires.where` writes them (`eq`, `in`, `isNull`, `gt`…): every one must hold. |

One to eight carries, each table and column once, on a button with `handOver: true`. Each carried
row is changed as its own update, inside the hand-over's transaction: its rules and hooks run,
it is written to the audit log, its live frame is sent and the rules and the outbox that watch
its table are told. The person handing over must hold the child table's update and reach each
row moved (else `403`, and nothing moves); the column itself is the button's to write, as the
columns it sets are, whatever the role's `writable` says. Each row is judged as a hand-over
judges its own row: the new person works the child table, and a child that is a listing lists
them only against rows they can open (`422`, the field marked `cannot-open`). A child table that
takes a resource for a time ([`occupies`](#a-resource-and-a-time) or [`booking`](#booking)) has
each carried row placed as a single change places it, under its day's lock: a visit the new person
is already busy for refuses the hand-over (`409 BOOKING_TAKEN`). One refusal refuses
the whole hand-over. A hand-over that carried rows offers no Undo. Needs Adminium 0.3.35
(`states.carries`).

### Special data

**`special`**, on a table, is for what the law protects most: health, belief, a doctor's letter. Its rows
are opened one at a time through one logged door, and are in nothing that is made from rows. See
[Health questions and other special data](/guides/apps/health-questions/). Needs Adminium 0.4.9.

```json
{ "ref": "health_consents",
  "special": { "subject": "person_id" },
  "belongs": [ ... ],
  "columns": [ ... ] }
```

| Field | Required | Rule |
|---|---|---|
| `subject` | yes | The column naming whose record a row is. The read log says it beside who opened the row. |
| `proof` | no | One file for one row of another table. See [below](#a-proof-for-one-row). |

The mark brings the read log and named access with it, so a table carries neither beside it, nor
`private`. It is set and removed by an update of the app or the add-on alone.

A special table takes only `ref`, `label`, `labelPlural`, `columns`, `unique`, `indexes`, `module`,
`belongs`, `appGrants` and `special`, and its columns only the rules `addOnLink`, `personal`, `file` and
`staff`: nobody writes it by hand, so nothing is worked out in it. Every other word is refused on it, and
so is every other place in the manifest that names it: another table's link, copy, lookup, total, formula or
`belongs`, a page, a widget, a public entry, a rule, a document, a mail, a seed or a sample row.

- **`belongs`** names its people outright: a staff column, or a listing's staff column (`through` with
  `user`). Not `via`: whoever another table's row is given to later would read these rows too.
- **A role** may be given `read`, `read_pii` and `delete`, each only as its own rows:
  `"limits": { "health_consents": { "rows": { "read": { "reach": "own" } } } }`. The owner needs no role. A
  role an admin makes by hand with every row of the table reaches none. Read through a listing with `while`, the role may not itself
  set that column to a value that counts on a row that does not.
- **On an add-on's table**, `appGrants` gives an app's role `read` and no more; the role reaches the
  rows through the app's own (`host`), again as its own.

A list of a special table is asked for by its key and its `subject` alone, never by what a row says.

#### A proof for one row

```json
{ "ref": "proof_files",
  "special": {
    "subject": "person_id",
    "proof": {
      "file": "file", "for": "request_id", "person": ["payer_id", "person_id"],
      "open": { "column": "state", "in": ["open"] }, "from": "created_at", "days": 30 } },
  "columns": [
    { "ref": "id", "type": "id", "role": "pk" },
    { "ref": "request_id", "type": "fk", "references": "requests", "unique": true },
    { "ref": "person_id", "type": "fk", "references": "people" },
    { "ref": "file", "type": "text", "maxLength": 64, "nullable": true,
      "rules": { "file": { "accept": ["pdf", "jpeg", "png"], "maxBytes": 5242880,
        "upload": { "kinds": ["pdf", "jpg", "png"], "maxBytes": 5242880 } } } } ] }
```

| Field | Rule |
|---|---|
| `file` | The table's file column: one file, with an `upload` rule. |
| `for` | The table's link to the row the file is for. Unique: one file a row. |
| `person` | A column of that row naming who may give the file, or up to three: the first that is filled. Each links to the people who sign in, the same table as `subject`. |
| `open` | A choice column of that row, and the values while a file is taken and kept. Not every value of it. |
| `from`, `days` | A moment of that row, and for how many days from it (1–90) a file is taken. |

The person hands the file in through their own session (`client.proofs`). It is deleted, bytes first, the
moment the row holds another value or is gone.

## Roles

`roles` declares roles the app brings, such as a cashier and a manager. Each is installed as
`<key>-<role key>` (`pos-cashier`) and belongs to the app.

```json
{
  "key": "cashier",
  "name": "POS cashier",
  "screensOnly": true,
  "permissions": ["table:@tickets:read", "table:@tickets:create", "page:@pos-menu:view", "app:@:staff"]
}
```

| Field | Required | Rule |
|---|---|---|
| `key` | yes | kebab-case. The full `<key>-<role key>` must fit in 40 characters. |
| `name` | yes | 1–80 characters. The English name. |
| `names` | no | The name in other languages, keyed by BCP 47 tag (`{ "de-DE": "Kassierer" }`), each 1–80 characters. A reader sees their own language until the owner renames the role; a renamed role is shown as the owner wrote it, in every language. Needs Adminium 0.3.28. |
| `modules` | no | 1–16 ids of the [parts](#parts) of the app the role belongs to. The role is offered while any of them is on. Needs Adminium 0.3.28. |
| `permissions` | no | Grants, in the forms below. |
| `cloneFrom` | no | The key of another of this app's roles, whose grants this role also gets, and its `limits`. |
| `screensOnly` | no | `true`: people with this role open the app's own screens and never the dashboard. |
| `secondFactor` | no | `true`: the role grants nothing but opening the app's staff screens to a person who has not set up a second factor; they are asked to (below). Only an app's role. Needs Adminium 0.4.0-rc.17. |
| `limits` | no | Per table ref, what the role's `update` there may change, what its `read` there shows, and which [rows](#whose-a-row-is) its read, update and delete reach. See below. |

A manifest cannot know the real table names or page ids, so it grants through placeholders:

| Grant | Actions |
|---|---|
| `table:@<table ref>:<action>` | `read`, `create`, `update`, `delete`, `export`, `import`, `read_pii`, `history` (only on a table whose [history is named](#who-reads-a-rows-history)) |
| `page:@<page ref>:<action>` | `view`, `edit` |
| `app:@:staff` | Open the app's staff screens. |
| `addOn:<add-on key>:settings` | Edit that add-on's non-secret settings (the letterhead of an invoicing add-on). Only an add-on the app requires or suggests in [`addOns`](#add-ons). A holder who does not manage add-ons finds a row for it in the rail's Library group, opening `/add-on-settings/<add-on key>`: the add-on's own settings control (its `settings.add-on.panel` fill, such as the closed-days picker of Holiday Calendars) above the generated fields. Needs Adminium 0.3.47. |
| `page:@<add-on page or panel id>:view` | See a page or a record panel of an add-on the app requires or suggests (`page:@customiser-line:view`). The id starts with the add-on's key. `view` only. Needs Adminium 0.3.44. A page of an add-on made only for certain apps (one whose `attaches` does not name the dashboard) is on the dashboard while one of those apps has it connected and switched on, at `/add-ons/<add-on key>/<page ref>`, from 0.3.47. A screens-only role that holds the grant fetches the files shipped beside that page (`/api/v1/add-ons/<add-on key>/pages/<page ref>/files/…`, a starter font its panel draws with), not the page itself. |
| `privacy:@:people` | Find, download and erase a person's data, on the dashboard's privacy page (`/studio/privacy?tab=person`). See below. Needs Adminium 0.3.47. |
| `legal:@:edit` | Write and publish this install's own [legal texts](#legal-texts) and its business identity, in Admin → Legal texts (`/studio/legal`); never another install's, and never the server's own set, which needs the privacy settings permission. Only an app's role, and only in an app with a `legal` block. The install check names each role that holds it, and an update that gives it to a role asks first. Needs Adminium 0.3.86. |
| `holds:@:enrol` | Make the rows a public entry's [`holds`](/guides/apps/course-gates/#enrolling-the-source-door) reads (an enrolment, a credit, an accepted application, a class place), and move the columns it reads, from the dashboard, a bulk edit, an undo or an import. Without it such a write answers `403`. Only an app's role, and only in an app with an entry that holds by `rows`. Needs Adminium 0.4.0-rc.16. |
| `answers:@:note` | Note an answer a customer gave in person to something a [status page](#answers) asks. The role also reads all of that page and may change its row. Only an app's role, and only in an app with a page that has `answers`. Needs Adminium 0.4.14. |

`privacy:@:people` is given as the console key `system:privacy:people`: the role may search what
the app keeps about one e-mail address, download it for the person, and erase them, past every
role's table and row limits. It is how a shop's owner answers a customer's request without being
the Super Admin. It reaches only the installs whose roles give it to the person, never another
install of the same app on the server (from 0.3.84; one app installed on two databases is two
businesses): those installs' people tables, the copies they declare (with the add-on rows those copies' links reach) and their
outboxes, the consent rows about those rows, and what Adminium keeps about them (campaign mail,
documents, payments, rule runs, notifications and files of those rows). Never another app's people,
never the do-not-email list or a forms add-on's answers (the server's), never a store that only
names the address, and never an address that is a staff account's: that is refused (403
`STAFF_ADDRESS`), since erasing it would rewrite the audit log. The erasure deletes the downloads
the holder made, not other people's. Whoever holds `system:privacy:manage` reaches everything, as
before. It never opens the privacy notice, the
websites or how long things are kept (`system:privacy:manage`, the Super Admin's). The privacy page
opens on "A person's data" alone for such a role. The install check names every role that would
hold it before anyone agrees. The plan refuses it on a `screensOnly` role (the privacy page is the
dashboard's) and on an add-on's role. A version that drops it takes it back. Like every app
grant it is given once: an owner who takes it away keeps it away.

```json
{ "key": "owner", "name": "Owner", "permissions": ["table:@customers:read", "privacy:@:people"] }
```

A new version that gives `privacy:@:people` or an add-on's settings (`addOn:<add-on key>:settings`)
to a role whose running version did not have it — a new role too — is updated only when whoever
updates allows it: the update's check marks each such grant (`added`), the dashboard's update
dialog shows it, and an update sent without `"roleGrants": true` is refused (422
`ROLE_GRANTS_ADDED`) before anything moves. A `screensOnly` role that clones (`cloneFrom`) a role
holding `privacy:@:people` is refused as if it named it. From Adminium 0.3.47.

An add-on's page or panel is given as the role's [`tables`](#a-role-on-an-add-ons-tables)
are: while that add-on is installed in the same database, attached to the app and switched on.
It is taken back when that stops, and given again when the add-on is back. An owner who takes
it away from the role keeps it away. The install's check refuses an id the add-on has neither as
a page nor as a panel. A record panel also needs the role's grant on the panel's table (its
`tables` entry) and on the record's own table.

`read_pii` shows the table's personal columns in clear. Without it they read as `null`, listed in
the row's `_masked`. A lookup into another table needs `read_pii` on that other table. See
[Personal data](/guides/apps/roles-and-staff-access/#personal-data).

The plan refuses a `system:` grant, a wildcard, and a reference to a table or page the manifest
does not declare. Grants are given once: an update adds what a new version asks for, and an
operator's narrowing of an app role survives it.

`limits` narrows the role's `update` on a table to some columns and, for some of those, to some
values. The names are the ones [public access](#public-access) uses:

```json
{
  "key": "clinician",
  "name": "Clinician",
  "permissions": ["table:@appointments:read", "table:@appointments:update", "app:@:staff"],
  "limits": {
    "appointments": {
      "writable": ["status"],
      "writableValues": { "status": ["roomed", "with_clinician", "ready"] },
      "writableFrom": { "status": ["checked_in", "roomed", "with_clinician"] }
    }
  }
}
```

| Field | Required | Rule |
|---|---|---|
| `writable` | no | The columns the update may change, at least one. |
| `writableValues` | no | For a column in `writable`, the only values it may set (1–32, each a value of the column). Needs `writable`. |
| `writableFrom` | no | `{ "<column>": [1–32 values] }`: the update reaches a row only while that column of the row holds one of these values. Any column of the table, in `writable` or not. Needs `writable`, and `minAdminiumVersion` 0.3.19 or later. |
| `readable` | no | The only columns the role's read of the table shows, 1–200, each once. The key is always read; a link to another row is read only when it is listed, as any column (0.3.35; before, every link was read). Needs the role's `table:@<ref>:read`. |
| `creatable` | no | The only columns a new row the role creates may be given; the rest take their defaults or what Adminium decides. Needs the role's `table:@<ref>:create`. |
| `creatableValues` | no | For a column in `creatable`, the only values a new row may be given (1–32). Needs `creatable`. A column left out is judged as if its default had been sent (0.4.29): see below. |

A limit names `writable`, `readable`, `creatable`, or any of them.

**A limited column that is left out** (Adminium 0.4.29 and later). A new row that leaves out a
column of `creatableValues` takes that column's default, so the default is judged as if it had been
sent. When it is not one of the values, the save is refused `422` `VALIDATION_FAILED`, with
`details.fields.<column>.code` `choice-needed`, and the form says so at the field. A column with no
default stays empty and passes, and so does the state column at its table's first state. An import
cannot make the choice, so a role that may not give the default cannot import into the table
(`403` `COLUMN_FORBIDDEN`), and a button that makes such a row is not offered unless its `set` or
its `form` names the column. A public entry's `writableValues` are judged the same way on a create.
A dry run (a price asked for before every choice is made) is answered with the default, on both sides;
only the save asks for the choice. A value that is sent is judged in a dry run as in a save.
A form's answer is refused only when a question the visitor was shown fills the column and was left
blank. A form that has no question for it goes on with the default, and its builder says that a
question is missing.

A column whose value Adminium works out (`copy`, `default`, `sequence`, `format`, `code`,
`formula`, `perNight`, `lookup`, `linkBy`, `band`, `rollup`, `stamp`, `customerKey`) takes that value
after the limit was asked, so the limit would not be kept. A manifest that names one in
`creatableValues`, or in the `writableValues` of an entry that creates rows without filling the
column itself (`defaults`, `requires`), is refused when it is installed, updated or checked. An app
that is installed already goes on running.

The table must be one the app declares, and the role must grant `table:@<ref>:update` itself or
through `cloneFrom`. Someone who also holds a role with an unlimited update on the table is not
limited. Creating rows is not limited by `writable`; `creatable` limits it the same way, on the
create itself, a row added from a parent's form, and an import (which may not bring in a column
outside `creatable`, nor one whose values are limited). A value left empty, and the state column at
its first state, are no choice and always pass. Every install and update writes the
manifest's current limits.

`writableValues` says what a column may be moved **to**; `writableFrom` says what a row may be
moved **from**. It is judged on the row as it is stored, never on what the request says of it, and
whatever the update changes: a clinician who may move a visit along from `checked_in`, `roomed` or
`with_clinician` cannot change a visit that is already `seen` at all — not its status, not another
column, not a line under it sent through the visit's form. The refusal is `403 COLUMN_FORBIDDEN`
with `reason: "update-from"`, the column and the values. It holds on a single change, a bulk
change (one row out of reach refuses the whole batch), a row-by-row change (that row only) and a
record's own action. Roles add up here too: a role with an unlimited update lifts it; of two
limited roles, a column only one of them judges by is not judged, and where both do, a value either
lists is enough. A create is not held by it: a new row under a parent is the child table's create. See [Edits limited to some columns](/guides/apps/roles-and-staff-access/#edits-limited-to-some-columns).

`readable` limits what the role **reads** the same way: housekeeping reads a stay's room and dates,
and none of its guest or its money.

```json
"limits": { "stays": { "readable": ["room_id", "arrive", "depart", "late_checkout", "status"] } }
```

Every staff read of the table holds to it: lists and records, links and lookups, search, exports,
imports, dashboard cards and their live updates, documents, the audit log, files kept in a hidden
column, and the page assistant. Selecting, filtering or sorting by a hidden column is refused `403`
`COLUMN_FORBIDDEN` with `details.reason: "read-limit"`; a lookup into one reads as masked. A
refusal never repeats a hidden value, and the desk's limit counts and nightly lines are refused
when the rule reads a hidden column. A hidden column is not written through the role either,
creates included, unless `writable` names it. Roles add up: two limited roles read the union of
their columns, one unlimited read of the table reads it all, and a Super Admin is never limited.

A role that signs in a staff-bound browser key (a check-in tablet; see [publicKeys](#publickeys))
must be `screensOnly`, with no `cloneFrom` and no grant but `app:@:staff`.

### A role that needs a second factor

A role with `"secondFactor": true` (a teacher, the office, finance: whoever reaches minors or
money) grants nothing but its app's staff screens (`app:@:staff`) to a person who has not set up
a second factor: every read and write it would allow answers `403` until they have, and it holds
no kiosk key and no add-on's settings. They can still sign in and set one up
(`POST /api/v1/auth/2fa/enroll` with their `password`, then `/activate`), and the next call is
granted. The enrol reply holds the `secret`, the `otpauthUrl`, and `qrSvg`: that address drawn as an
SVG by this server, for a phone to scan (null when the address is too long to draw). The sign-in reply and `GET /api/v1/auth/session` say `twoFactorSetupRequired: true`,
and the staff screens' config says `secondFactorNeeded: true`, so the app's screens can send them
there first. Once set up, they may not turn it off while they hold such a role. The flag follows
the manifest on every update; the owner (Super Admin) and roles without it are never asked.
An API key acting with such a role is not asked: a key has no second factor.

The install-wide **Require two-factor authentication** setting stays what it is: advisory, a
flag on the reply and no barrier. Needs Adminium 0.4.0-rc.17 (the word `roles.secondFactor`).

### A role on an add-on's tables

An app's role may reach tables of an add-on the app names in [`addOns`](#add-ons), with `tables`.
A manifest that uses it sets `compatibility.minAdminiumVersion` to `0.3.18` or later.

```json
"tables": [
  { "addOn": "inventory", "table": "transfers", "actions": ["read", "create", "update"],
    "limit": { "creatable": ["from_place_id", "to_place_id", "note"], "writable": ["status"] } },
  { "addOn": "inventory", "table": "stock_points", "actions": ["read"],
    "limit": { "readable": ["id", "item_id", "place_id", "on_hand"] } }
]
```

Up to 24 entries, one per table (more than 12 needs `minAdminiumVersion` `0.3.47`): enough for a shop's owner who reads a designer's tables, a stock add-on's, a carrier's and a calendar's together. `addOn` is the
add-on's key and `table` its own name for the table. `actions` are `read`, `read_pii`, `create`,
`update`, `delete` and [`history`](#who-reads-a-rows-history), never an export or an import. `read_pii` shows the table's personal columns
in clear (a design's words), and needs `read` in the same entry; `delete` removes rows (a version's
files, made again). Either needs `minAdminiumVersion` `0.3.47`. Neither is given on a ledger's
receipt table, and `delete` never on a table a ledger's code writes; `create` and `update` there
only where the add-on's `appGrants` allows them.

```json
{ "addOn": "customiser", "table": "design_versions", "actions": ["read", "read_pii", "create", "update"],
  "limit": { "creatable": ["app", "design_id", "version", "values"], "writable": ["proof_file"] } },
{ "addOn": "customiser", "table": "version_files", "actions": ["read", "create", "update", "delete"] }
```

`limit` is the object a role's [`limits`](#roles) hold for one table, and narrows only an action
the entry gives: `readable` needs `read`, `writable` needs `update`, `creatable` needs `create`.
The grant is live while the add-on is connected to the app; the add-on's table and column names
are checked then. An add-on's own roles grant its tables through `permissions`, not `tables`.

`limit.rows` holds the role to some of the rows. Where the add-on says whose a row is
([`belongs`](#whose-a-row-is)), `reach` may be `own` or `team`, with `unowned`, `while`, and `by` or `notBy`
naming one of the table's staff columns the add-on lets an app read:

```json
{ "addOn": "deliveries", "table": "stops", "actions": ["read", "update"],
  "limit": { "rows": { "read": { "reach": "own" }, "update": { "reach": "own" } } } }
```

A driver of the app then reads the stops of their own runs, on every door, whatever way the add-on says a
stop is somebody's. `via`, `notThrough` and `listedWhile` name a link or a listing inside the add-on and are
taken only in the add-on's own roles. An add-on that does not say whose its rows are gives such an entry
nothing: the role holds no row of the table, never all of them, and the install check says so
(`skipped: "no-people"`). Needs Adminium 0.4.14.

A reach on an add-on's table may also go **through the app's own rows** (`host`): the rows the app's rows
link to, of those the person reaches. `host.table` is one of the app's tables and `host.column` its
link to the add-on's table (`rules.addOnLink`), or, with `via`, to the add-on table this table's
`via` column links to. The reach is judged on the app's rows, and nothing else goes beside it:

```json
{ "addOn": "forms", "table": "forms", "actions": ["read", "update"],
  "limit": { "rows": { "read": { "reach": "own", "host": { "table": "assignments", "column": "form_id" } } } } }
```

A forms add-on's quizzes, and the answers to them, are reached only this way (or by the Super
Admin), and for each action on its own: a role that reaches them through `host` for `read` alone
reads and makes a quiz but changes none, whatever Forms role the person also holds (the add-on's
own roles reach no quiz). To let a teacher publish and key the quiz they made, give the update the
same reach (`"update": { "reach": "own", "host": { … } }`), as far as the add-on's `appGrants`
let an app's role update its forms. Needs Adminium 0.4.0-rc.16 (`rows.host`). From 0.4.0-rc.18 the same reach also reaches a
form no row of `host.table` links yet, for the person who made it. See [Quizzes](/guides/apps/quizzes/#who-reaches-a-quiz-through-the-apps-own-rows).

The add-on may say how far an app's role goes on each of its tables
([`appGrants`](#what-an-apps-role-may-hold-of-an-add-ons-table)). An entry is then cut to it: an
action or a column past it is left out, and an entry that asks for every column is given the
add-on's columns, never all of them. Nothing past it is ever written. The install check lists each
role's hold with its columns, and says what was asked for and not given. An update whose roles
would hold more than the running version's (a new action, a new column, a column list that becomes
every column, more rows) is refused with `ROLE_TABLES_WIDER` until the update is sent with
`"roleTables": true`. The update's check in Admin shows what is new, and pressing Update sends it.

## Settings

`settings` declares values the operator sets for the app, such as a business type or a currency.
They appear on the app's settings page, and the app reads them, with their defaults, from
`surface-config.json`.

```json
{ "key": "business_type", "type": "enum", "enum": ["restaurant", "retail"], "default": "restaurant",
  "label": { "key": "mft.pos.setting.businessType", "fallback": "Business type" } }
```

Every setting has a snake_case `key`, a `type`, and optionally `required`, `secret`, a `label` and
a `help` sentence shown under the field (both i18n messages). By type:

| `type` | Extra fields |
|---|---|
| `string` | `default` (string) |
| `number` | `default`, `min`, `max` (numbers), `unit` (up to 20 characters) |
| `boolean` | `default` (boolean) |
| `enum` | `enum` (at least one value, required), `default` (string) |
| `file` | `accept` (a list of accepted types) |
| `json` | `default` (any JSON) |

A setting marked `secret` is never sent to an app's screens. In this release an app's settings page
does not show or store secret settings; they are used by add-ons.

## Add-ons

`addOns` names the add-ons an app needs, the ones it works better with, and the features that stop
without one.

```json
"addOns": {
  "requires": [{ "key": "invoices", "range": ">=1.1.0",
                 "reason": { "en-US": "Invoices, quotes and receipts are made by this add-on." } }],
  "suggests": [{ "key": "holiday-calendars", "range": ">=1.1.0", "checked": true,
                 "reason": { "en-US": "Marks public holidays as days off." } }],
  "features": [{ "id": "capacity-holidays", "label": { "en-US": "Holidays in Capacity" },
                 "requires": ["holiday-calendars"] }]
}
```

| Field | Required | Rule |
|---|---|---|
| `requires` | no | 1–8 add-ons the app cannot run without: `{ "key", "range", "reason" }`. |
| `suggests` | no | 1–16 add-ons offered with the app: the same, plus `checked`, whether the offer starts ticked. More than 8 needs Adminium 0.4.17. |
| `features` | no | 1–16 `{ "id", "label", "requires" }`: a part of the app that works only with some add-ons. `id` is kebab-case, up to 40 characters; `requires` lists 1–4 add-on keys, each one the app requires or suggests. |

`key` is an add-on's key. `range` is a semver range over its version (`>=1.1.0`, `^1.1.0`), up to
120 characters. `reason` and `label` are keyed [labels](#conventions), with `en-US` among them. An
add-on is named once, in `requires` or in `suggests`, and never the app itself.

What each list does:

- **Required.** The install check shows each required add-on, where its version comes from and its
  own install plan. Installing the app installs, updates or connects every required add-on first,
  before the app's own tables, so a table [built on its shape](#tables-built-on-an-add-ons-shape)
  and a foreign key into its tables resolve. One that cannot be had, or is out of range and not
  ticked to update, refuses the install before anything is written. An add-on an installed app
  requires cannot be removed or switched off: that is refused `409` `ADD_ON_REQUIRED_BY`, naming
  the apps. Nor can it be updated to a version outside the app's `range`: that is refused `409`
  `ADD_ON_RANGE`, and the app is updated first.
- **Suggested.** Offered on the install check, ticked when `checked` says so. The operator may
  leave it out.
- **Features.** A [page](#pages) that names a feature in `feature` leaves the sidebar while the
  feature's add-ons are not all installed and switched on for the app. A
  [document](#documents) may name one too, and so may a [part](#parts) of the app.

If a later step of the app's install fails, the add-ons it installed stay: another app may already
rely on them. Uninstalling the app keeps them too; only their link to the app goes, and the
uninstall preview lists them. Only a required add-on's settings may be read by the app's rules (see
[Values from elsewhere](#values-from-elsewhere)); a role may be given any named add-on's settings
(see [Roles](#roles)).

### Binding an add-on to the app's rows

An app binds an add-on from its own side: a column of the app's table links into a table the
add-on keeps ([`addOnLink`](#column-rules)). The add-on never names a table of the app. An order
line names the shopper's design it was made from, filled only from the design's secret code the
shopper types (a [`lookup`](#typed-codes) into the add-on's table), never from a key the browser
sends:

```json
{ "ref": "design_code", "type": "text", "maxLength": 40, "nullable": true },
{ "ref": "design_id", "type": "int", "nullable": true,
  "rules": { "addOnLink": { "addOn": "customiser", "table": "designs" },
             "lookup": { "from": "design_code", "table": { "addOn": "customiser", "table": "designs" },
                         "column": "code" } } }
```

A public entry lists `design_code` among a line's `writable` columns, never `design_id`: the link
is Adminium's to fill, so a guest who sends another guest's design key is refused, a code that
finds no design is refused `unknown` and counts as a guess against the visitor's code tries (see
[Typed codes](#typed-codes)), and the right code, typed however a person types it, links the line.

The line's table is then one that hands the add-on rows, as a [posting](#postings) or a
[price rule](#a-price-an-add-on-lowers) makes it: the add-on's pages find it among their tables'
hosts, and a [tab](#a-tab-on-another-tables-record) declared `"on": "linked"` shows on its records.
An add-on's page reads such a table with the reader's own grant on it, and writes nothing there:
that is how it shows what the app charges for one of its rows (an option row that links to the
add-on's feature and holds its price). Give the app's role `table:@<ref>:read`, limited with
`readable` to the link and the price. See
[Reading an app's prices](/guides/add-ons-with-tables/#reading-an-apps-prices).

Two apps may require the same add-on at the same range (`^1.0.0`): both install against one
install of it, and an update of the add-on within the range is never blocked by either. The add-on
keeps the rows of both; its [entries](#an-add-ons-entry-on-each-apps-key) hold each app's key to
that app's rows.

## Documents

`documents` lists document profiles the app ships for its own tables: which columns make a printed
invoice, receipt or statement, drawn by an add-on that renders documents. Up to 16.

```json
"documents": [{
  "kind": "receipt", "addOn": "invoices", "table": "sales",
  "name": { "en-US": "Till receipt" },
  "mapping": {
    "number": { "column": "number" },
    "customerName": { "via": "customer_id", "column": "name" },
    "lines": { "collection": { "table": "sale_lines", "via": "sale_id", "orderBy": "position",
                               "columns": { "description": "name", "qty": "qty", "amount": "amount" } } }
  }
}]
```

| Field | Required | Rule |
|---|---|---|
| `kind` | yes | kebab-case: the kind of document (`invoice`, `receipt`, `statement`). One of each kind per table. |
| `addOn` | yes | The add-on that draws it. The app requires or suggests it. |
| `table` | yes | The app's table a document is drawn for, one per row. |
| `name` | yes | A plain string or a keyed [label](#conventions). |
| `mapping` | yes | From each of the add-on's slots (letters, digits and `_`, starting with a letter) to where its value comes from. See below. |
| `statement` | no | Makes the document a statement. See below. |
| `feature` | no | One of the app's [`addOns.features`](#add-ons). |
| `module` | no | The [part](#parts) of the app the document belongs to: it is not drawn while that part is off. Needs Adminium 0.3.28. |
| `requestValues` | no | 1–8 slots the app's own screen may fill when it asks for the document (a label sheet's `count`). Each must be a slot the entry does not map; when the add-on is attached, its outline must have the slot, with no default, holding a number or a text. See below. |
| `where` | no | `{ "column", "in": [...] }`: only rows whose column holds one of 1–16 values have this document (a `receipt` for `payments.kind` `taken`, not for money given back). Asked for another row, the render answers `409` `DOCUMENT_NOT_FOR_ROW`; an email that would carry it goes without it. |
| `options` | no | How it is drawn: `{ "locale"?, "paper"?, "formats"?, "prefix"?, "literals"? }`: its language tag, paper size, `html` and/or `pdf`, what a document number starts with (`INV-`, up to 20 characters) and up to 32 fixed texts by slot. The operator's to change afterwards. Needs Adminium 0.3.49. |
| `trigger` | no | `{ "event", "when"? }`: drawn by itself on `record.created` or `record.updated`, and with `when: { "column", "value"? }` (updates only) when that column changes, or changes to that value. Needs Adminium 0.3.49. |
| `deliver` | no | `{ "store"?, "emailSlot"? }`: a drawn document is kept, and emailed to the address a slot holds. The slot arrives empty, for the owner to choose. Needs Adminium 0.3.49. |
| `issuedTo` | when the table's rows are issued | `{ "via"?, "column" }`: the column that says whom an issued row is for, a person of the app or an address. Its [original](#the-one-original-of-an-issued-row) is handed to nobody else. Needs Adminium 0.4.29. |

The slots are the add-on's words (`number`, `issuedAt`, `items`): a shape's own profiles, in the
add-on's manifest, show the ones it draws. Each slot reads one of:

| Source | Reads |
|---|---|
| `{ "column", "form"? }` | A column of the row. |
| `{ "via", "column", "form"? }` | A column of the row a foreign key `via` of this table points at: the client's name on an invoice. |
| `{ "collection": { "table", "via", "of"?, "orderBy"?, "columns", "where"?, "unless"? } }` | A list of child rows, whose foreign key `via` points at this table, in `orderBy` order. With `of`, a foreign key of this table, they are the children of the row it points at, so `via` points at that row's table: the invoice's lines on a credit note (needs 0.4.33). `columns` maps the add-on's names for a line's values to the child's columns. `where` (`{ "column", "in": [1–16 values] }`) keeps only the rows whose column holds one of the values; a row whose `unless` column is true or set is left out (a voided line). |
| `{ "collection": { "nightly", "columns" } }` | The nights a [price by the night](#prices-by-the-night) of the row is made of, one line each, worked out when the document is drawn. `nightly` names the priced column; `columns` maps a line's values to a night's own `date`, `rate`, `base`, `qty` and `tags`, or to `<rate via>.<column>`, a column of the row the rate comes from (`room_type_id.name`). |
| `{ "collection": { "addOn", "table", "match": { "table", "row" }, "orderBy"?, "columns", "takenOff"?, "where"?, "unless"? } }` | Rows an add-on keeps for this row, found by the pair each stores: this table's stored name in `match.table` and the row's key in `match.row` (what Offers & gift cards applied to an order). `addOn` is one the manifest names; `table` and the columns are the add-on's own names. With the add-on away the list is empty. Rows of what an add-on took off an order print one row for each offer, code or voucher, its amounts added, named in the document's language. `takenOff` lists the line values printed as taken off: an amount kept as `4.85` reads `−4.85`, so a reduction can sit among charges. |
| `{ "collections": [1–6 sources] }` | One list from several sources, in order, each a table source, a nightly source or an add-on's rows as above: a folio's nights, then its extras, its charges, and what was taken off. |

A line's value in a table source may also be a list of names one level below the line, printed one
after another (a dish's options, "Farro · Grilled chicken · Avocado"):
`{ "list": { "table", "via", "column", "orderBy"? } }`, where `column` is a `text` or `enum` column
of the rows whose `via` points at the line. Such a list never names a secret, personal, code or
withheld column. `"form": "grouped"` prints a [code](#column-rules) column in groups of four
(`K7QX-M2PD`), as a person reads it out; only on a code column.

Some slots have a **default** in the add-on's outline, which fills the slot when nothing else
does: when it is not mapped, and when the column it is mapped to is empty on this row (a draft
with no issue date yet).

| Default | Fills the slot with |
|---|---|
| `now` | The moment the document is made; a date slot takes that day on the venue's clock. A document drawn again (after an edit, in another language) is the same document and keeps the day it was first made. |
| `connection` | The document's currency: what the record is paid in, as its payable says; else the row's own `currency` column; else what a payment for it was made in; else the connection's. A receipt takes that of the record it is for. Where none is known, the slot stays empty, amounts are plain numbers with two decimals (the renderer is handed `''` as the currency; one that throws on it is asked once more with `USD`), and staff are told why beside the document. A slot that is `required` stops the document instead, with that reason. |
| `sequence` | The number the document prints. |
| `setting` | Nothing on the server: it is one of the add-on's own settings, which the add-on reads itself. A required slot with this default still needs a mapping. |

A required slot that nothing fills makes the document fail, naming the slot ("unmapped or empty").

A **statement** is drawn for one row (a client) over a period. It lists the documents and the
payments that point at that row, with a running balance, so it names two sources rather than one
list:

```json
"statement": {
  "documents": { "table": "invoices", "via": "client_id", "date": "issued_on", "amount": "total",
                 "number": "number", "where": { "column": "status", "in": ["sent", "void"] } },
  "payments":  { "table": "payments", "via": "client_id", "date": "paid_on", "amount": "amount",
                 "unless": "voided" }
}
```

Each source is `{ "table", "via", "date", "amount", "number"?, "where"?, "unless"? }`: a table whose
foreign key `via` points at the document's table, its date and amount columns, and optionally its
number. `where` is `{ "column", "in": [1–16 values] }`, only rows whose column holds one of them
(sent invoices, never drafts); a row whose `unless` column is set is left out (a voided payment).

The period is chosen when the statement is drawn, never as dates: `all` (the default), `year`
(from 1 January) or `12m` (the last twelve months). What came before the period is carried in as
the opening balance, and rows dated after today are left out. A statement is issued on the day it
is drawn, on the venue's clock: that fills its issue date (`issuedAt`) unless the profile maps a
column to it.

A profile is the app's. It is made with the real table names when the app is installed, changed in
place by an update so documents already issued keep pointing at it, and removed when the app is
uninstalled. A profile whose add-on is not installed is skipped, with a reason on the install
reply. An operator's own profile is never changed. A document of a kind the attached add-on does
not draw yet waits for the add-on's update; see [below](#a-kind-the-add-on-does-not-draw-yet).

When a table is [built on an add-on's shape](#tables-built-on-an-add-ons-shape), the shape's own
profiles are made for it at install. An app entry of the same kind on that table does not make a
second profile: its slots are added to the shape's mapping (the app's slot wins on the same name,
so an invoice can print the client's address from the app's own `clients` table), and its `name`
replaces the shape's.

The app's staff screens ask for a document by the app's own names:
`POST /api/v1/apps/<key>/documents/render` with `{ "kind", "ref", "pk", "period"?, "locale"?, "values"? }`,
where `ref` is the table's short ref and `pk` the row's key. `values` fills the slots the entry
lists in `requestValues`, by slot id, typed by the add-on's outline (`{ "count": 12 }`); a value for
any other slot, for one a value typed into the profile fills, or one its type cannot hold is `400`
`DOCUMENT_VALUE_REFUSED`, naming the slot, and nothing is drawn. A document drawn with values
lists the slots they filled under `requestValues` in its subject, is never emailed on its own
(`pending-review`, as a stranger's is), and a later draw of the same row takes nothing from it. The document is drawn now, or the one
already drawn is handed back while the row is unchanged, with `contentUrl` for its bytes and
`printUrl` for a copy to print. The caller must be signed in and able to read every table the
document reads, a statement's sources included. An app, kind, row or table they cannot reach is
the one `404`; an add-on that is detached, or a feature switched off, is `409` `FEATURE_OFF`; a
document that cannot be drawn (a required slot left empty) is `422` `DOCUMENT_NOT_DRAWN`.

### The one original of an issued row

A document is drawn from its row each time the row has changed. For an issued invoice an add-on can
say otherwise (the provider's `originals()`, `document-render@1`): when the row is issued, its document
is made once as **the original**, and that file is handed out from then on, also after a payment, a new
address or in another language.

- It says what the records said at that moment. Whichever way the row was issued (a screen, an app's own
  page, the data API, a rule, an import), Adminium keeps what the document is made of in the same save
  and makes it right after; no trigger is needed. A customer renamed a minute later keeps the old name
  on it.
- Whether a row has an original is decided then, once, by the add-on's settings as they stand at that
  moment. Switching originals on or off, or changing the day they start from, changes nothing for a row
  that was issued before: it opens and prints as it did, and never gets an original afterwards. That goes
  for rows issued before an update of Adminium or of the add-on, while the add-on was off, and for rows
  written by SQL of your own. For an invoice that needs one after all, cancel it and issue another.
- While it is being made, asking for it answers `409` `DOCUMENT_BEING_MADE`, and on the public door
  `PUBLIC_DOCUMENT_BEING_MADE`: ask again in a few seconds. An email about the row waits for it up to
  five minutes, then goes and says that the document will follow behind the link.

- Which rows: those of a table [built on a shape](#tables-built-on-an-add-ons-shape) with `books`, or of a table
  the app itself says it of ([`books.invoices`](#an-apps-own-invoices)), in the state that is called sent there (or void, for a cancellation) and with a number. A document that reads
  a table with a [`withhold`](#withheld-columns) rule has no original, and neither has one drawn with `values`.
- It is drawn whole and in the language the app's outbox writes to the customer in. The office
  may open it as any document.
- On a customer's page, by a guest's link and in an app's email it is handed to nobody but the one the row
  was **issued to**, and your app says who that is: `issuedTo` on one of the table's documents names the
  column that holds the customer, or their address.

  ```json
  { "kind": "invoice", "issuedTo": { "column": "client_id" }, … }
  { "kind": "invoice", "issuedTo": { "via": "order_id", "column": "email" }, … }
  ```

  The column is a foreign key to one of your app's [`people`](#people), or a text column with
  `"semantic": "email"`; with `via` it stands on the row a foreign key of the document's row points at.
  All documents of a table name the same one. Without `issuedTo` it is the `claimedBy` column of the
  public entries that hand out the table's documents, when each of them has the same one: an app whose
  customers sign in and see their own invoices needs nothing more. An app that names nobody, on a table
  whose rows are issued and have a document, is refused at its install and its update. One whose
  `minAdminiumVersion` is below 0.4.29 is not: it installs as before, and nobody but the office opens
  the originals of such a table.
- Nothing else on the row counts: not another address (a gift, a colleague), not a name, not who else is
  linked. What the column held when the row was issued is compared with what it holds when somebody asks:

  | `issuedTo` names | an account opens it | a link opens it | an email carries it |
  |---|---|---|---|
  | a person | that person's own | when it goes to that person's address | to that person, or to their address |
  | an address | when it has proved that address, by the emailed code or sign-in link | when it goes to that address | to that address |

  A link that is kept without an address opens it as long as it has the code the row was issued with. An
  address typed in by the office on an account proves nothing, and an app whose customers sign in without
  a code or a link cannot prove one.
- Where the entry opens the kind [only in some states](#a-document-only-in-some-states) of the row, both
  must hold: it was issued to them, and the row stands so or once did. An email carries it in any state.
- They keep it after a payment, after a change of the person's own details, and after an update of the app
  that changes the entry's filters, as long as the page shows them the row. **When the column was empty, or
  holds anything else by now, the original stays with the office**: asking answers `404` as for any document
  that is not theirs, no copy is drawn either, as one number would then name two people, an email that was
  to carry it fails and says why, and the owners get a notice. If the row went to somebody else, cancel the
  invoice and issue another. If it is the same person and only the address was corrected, open the original
  yourself, on the record in Adminium, and send that file to the customer.
  The owners get the same notice when somebody asks by the row's own link and that link goes to another
  address, or to none.
- A person's [data](/guides/email/privacy/) holds the originals issued to them, whoever else is on the
  row and whoever it names by now.
- The cancellation names the person the invoice was issued to, whoever the row names by then, and is
  theirs; so does a copy the office draws. When the invoice itself was never made, because a detail was
  missing, the cancellation waits until the row is given back to them.
- Its number belongs to its row for good, also once the row was deleted: another row of the table that
  comes with the same number is refused with the words `DOCUMENT_NOT_DRAWN` carries. An add-on may say
  which number it prints (`number` in its answer); the document then has that one everywhere. Taking
  out the app's sample data frees the numbers of the sample's documents.
- `"copy": true` on the render call draws the row as it stands today beside the original, for the office
  and for the person the original belongs to. Without an original it changes nothing.
- An answer carries `original` (`{ "format", "profile", "madeAt" }`, or `null`) and `copy`.
- **The XML as a file** (needs 0.4.33). An add-on whose kind says `"data": ["xml"]` can hand over an e-invoice's
  XML beside the PDF of an original. It is kept with it, as long and as safely. An answer then says
  `"hasXml": true`, and `?format=xml` on the document's `content` address gives the file, always as a
  download: `/api/v1/documents/<id>/content?format=xml` for the office,
  `client.documents.contentUrl(id, 'xml')` on a customer's page. Adminium shows a button for it on the record. An
  email that carries the document carries the PDF and the XML, or the one of them the add-on chose for
  this customer. A copy has no XML, and neither has a document that is no original. An original made before
  Adminium 0.4.33 has none either, and gets none later: it stays the file that went out.
- A PDF or a page an add-on draws may have 25 MB, an XML 10 MB. A document has at most 5,000 lines, which
  come to a few megabytes as a PDF and to about six as an XML. For a larger file nothing is kept, and the
  document fails with `TOO_LARGE`.
- When the add-on holds it back (the customer has no address, say), nothing is handed out: the call
  answers `422` `DOCUMENT_NOT_DRAWN` in the caller's language with the `reasons`, the email that was to
  carry it fails with the same words, and the owners get a notice when nobody of the staff was asking.
  `POST /api/v1/apps/<key>/documents/check` with `{ "kind", "ref", "pk" }` asks for those `reasons`
  beforehand, also on a draft, and draws nothing. The answer also has `hints` (needs 0.4.33), of the same form:
  they hold nothing back and are worth showing to whoever is about to issue it, such as a customer's name in
  letters the PDF does not have.
  For a row that is not saved yet, send its `values` in place of `pk`, and the rows below it as `children`, both as a
  create takes them (needs 0.4.33). Adminium tries the save with the caller's own rights, asks the add-on about the row
  as the save would leave it, and takes all of it back: nothing is stored, no number is used, no rule or hook runs.
  Whoever may not create the row gets the same `403`, and what a create refuses is refused here with the same words.
- **Nothing is issued before its document can be made** (needs 0.4.33). Where the add-on says `askFirst` of the kind in
  `originals()`, it is asked while the row is being issued. If something would hold the original back, the save
  is refused with `422` `DOCUMENT_HELD_BACK`: the message says why in the language of whoever saves, `reasons`
  carries it in every language, the row stays a draft that can be put right, and a number
  without gaps that this save would have given is not used. This is for a person in the
  dashboard or in the app's staff pages, and for an API key, on a table with `states`. A payment, a customer, an
  automation or an import issues the row all the same, and the original is held back.
- While an original is held back, the row stays issued. The empty columns that the add-on names in `fill` may be
  filled in on the row itself, although it is locked; `held.open` on the failed document lists them. A column that has a value
  stays locked, and once the original is made they all are. Once the missing detail is filled
  in, the original is made within the hour, or as soon as somebody asks: only what was empty when the
  row was issued is taken from the records as they are then. What was filled stays as it was; if that
  was wrong, cancel the invoice and issue another. An add-on can say what belongs together (`together` in
  `originals()`: street, postcode and town): when the customer has moved since, the town of the new address
  is not added to the old street, and the invoice stays held back. An address that was only taken apart, from
  one field into street, postcode and town, is still the same one.
- There is one per row and number, whatever else of the row changes, its day too.
- When [an older backup of Adminium's own database was put back](/self-hosting/archive/#invoices-sent-after-the-backup-was-made),
  a row issued since has no original any more. It is drawn as an ordinary document. The add-on is asked
  whether there should be one (`original.missing` on `check()`), with `notBefore`, the latest day before
  which the row was not issued: taken from a `created_at` column and from a `stamp` of `now` on the move
  to the sent state. If there should be, the document carries `originalMissing`, the add-on's words in
  every language, and the owners get a notice, at most one a day for each app. A table with neither
  column is asked nothing.
- It is kept until the end of the eighth year after the year it was made. Deleting the row, erasing the
  customer, uninstalling the app and `retention.documentsDays` leave it until then.

To cancel an issued invoice, move its row to the void state; declare the cancellation as an entry of its
own with a `where` on that state. The original of the invoice stays what it was.

**A credit note on a part of an invoice** (needs 0.4.33) is a row of its own, in the table built on the part the shape's
`books` names in `credits`. An add-on that makes originals of such rows says `{ "kind": "credit-note", "when": "credited" }`
in `originals()`. The row is issued as soon as it has its number:

- The original has the number of its own row. Two rows never share one, not even when two servers make them at the same moment: a credit note that says the number of a
  cancellation, or of another record's document, is held with that reason.
- Whom it names, and whom it belongs to, is whom **the invoice's original** was issued to, not whom the invoice's row
  names today. Its own mapping need not read them; what it reads of the customer besides, and the invoice's original does
  not say, is left out. Where the invoice has no original, only the mapping says whom the credit
  note is for: map the customer's details for it as well, by the same names as for the invoice.
- The invoice's original is made first. While that one is held, for an address that is missing for example, the credit
  note waits too, and says so.
- The add-on is told of the invoice's original in `original.others`, so the credit note can name its number.
- `of` (above) lists the invoice's lines, and the other credit notes on it.
- Map the customer's name on the credit note too. Where the invoice has no original and the credit note maps nobody,
  Adminium prints whom the invoice names now. A customer who asks for it is not given that: such a credit note is not drawn
  for them, and the refusal says which detail to map. A copy of a credit note names whom its own original names.
  If the invoice's row went to somebody else before a held credit note could be made, it waits until the row is given back.

```json
{ "kind": "credit-note", "addOn": "invoices", "table": "credit_notes", "name": "Credit note",
  "mapping": {
    "clientName": { "via": "invoice_id", "column": "customer_name" },
    "lines": { "collection": { "table": "invoice_lines", "via": "invoice_id", "of": "invoice_id", "orderBy": "position",
                               "columns": { "description": "description", "amount": "net" } } }
  } }
```

### A picture in a document

An add-on's outline may have a `picture` slot (Adminium 0.3.35): the document then shows a picture
the row keeps, such as a customer's drawn signature on a signed copy. Map it to a column of the
document's own row that holds one file, a `text` column with
[`"rules": { "file" }`](#column-rules) and no `maxCount`, whose `accept` lists `png` or `jpeg`:

```json
"mapping": { "signer": { "column": "signed_by" }, "signature": { "column": "signature" } }
```

The add-on never reads the file store: Adminium reads the file each time the document is drawn
and hands the add-on the picture, or nothing. It hands it only when the file is the row's own
(attached to that very record, alive, not a file of another row written into the column by hand),
a PNG or a JPEG by its own bytes, no larger than the column's `maxBytes` and 5 MiB, and at most
8192 pixels a side; what a camera writes beside a picture (the place, the device) is taken out. A
file that is none of that leaves the slot empty, and a required picture slot is then a slot left
empty ("unmapped or empty"). The picture is read as the column is: a staff member whose role does
not read the column, or the row, is drawn nothing at all, as for any column a document prints; a
column withheld from a guest is empty for them, and so is the picture. A secret column gives no
picture. A value typed into the profile, or sent by a request, never fills a picture slot.

A picture slot mapped through a link (`via`), to a column that holds no file, a list of files, or a
file column that takes no PNG or JPEG is refused when the app is installed, naming the slot. A
picture is never a column of a `collection`.

The add-on receives the slot's value in `subject.fields` as `{ "mediaType", "dataUrl", "width",
"height" }`: `mediaType` is `image/png` or `image/jpeg`, `dataUrl` is
`data:<mediaType>;base64,<bytes>` (an HTML page puts it in an `<img>`; a PDF writer decodes the
base64 after the comma and embeds the PNG or JPEG as it is), and `width` and `height` are the
picture's pixels. `@adminium/add-on-contracts` exports the slot type (`OUTLINE_SLOT_TYPES`), the
value's type and schema (`DocumentPictureValue`, `documentPictureValueSchema`) and, for an add-on's
own tests, `SAMPLE_DOCUMENT_PICTURE`. The documents register keeps what was printed without the
bytes: a picture is stored as `{ "mediaType", "width", "height", "sha256" }`, and the document's own
file holds it as drawn.

### A kind the add-on does not draw yet

An app may name a document `kind` that the add-on attached to it does not draw yet: the app was
released for the add-on's next version, and the installed one is older. The install and the update
go through all the same (Adminium 0.3.35; an older release refused them). That document is left
off, and so is the attachment a message makes of it: a template whose `attach` is `optional` goes
without it, and one whose `attach` is not fails as for any document that cannot be drawn. The reply
of `POST /api/v1/apps/install` and the `app` of `POST /api/v1/apps/<key>/update` say which documents
wait, in `documents.waiting` (`[{ "kind", "table", "addOn", "addOnName", "name", "reason" }]`), and
the console shows it on the install's last screen and under the update's notice. When the add-on is
updated to a version that draws the kind, the document is made then, with nothing to do in the
app. A profile already made for it is kept meanwhile.

### A list of an add-on's rows

A `collection` may list rows of an add-on's table that belong to the document's row. The add-on's
table has no foreign key into the app, so the rows are found by the pair the add-on keeps: the
stored name of a table and a row's key. A manifest that uses it sets
`compatibility.minAdminiumVersion` to `0.3.18` or later.

```json
"applied": { "collection": { "addOn": "offers", "table": "applications",
                             "match": { "table": "source_table", "row": "source_row" },
                             "orderBy": "id", "columns": { "label": "label", "amount": "amount" } } }
```

`addOn` is an add-on the manifest names in [`addOns`](#add-ons). `table`, `match`, `orderBy`, `where`,
`unless` and the columns are the add-on's own short names; `match.table` is a column that carries
`"rules": { "tableRef": true }` and `match.row` a text column. Only plain columns are listed, none
read through a link. While the add-on is absent, detached or switched off the list is empty and
the document is drawn without it. The rows are the row's own, so whoever may draw the document
needs no grant on the add-on's table. Keep a [money code](#documents-that-print-a-money-code) out
of a table listed this way.

### Documents that print a money code

A money code is a code worth something to whoever holds it, a gift card's: a `code` column of
which another column of the same table keeps the last four. A document that prints one, from its
own row, a row it links to or the rows listed under it, is drawn when it is asked for and kept
nowhere: no row in the documents register, no stored file, and it cannot be drawn again from the
register. Whoever made the code prints it from the page that made it, once, with the ticket the
create answered (see the `once` block in the [REST API](/reference/rest-api/)).

A signed-in person reaches the documents of their own rows through a [public entry's
`documents`](#public-access).

## Emails

An app declares the emails it sends with two blocks: `outbox`, which names one of its tables as
the outbox and says what queues rows in it, and `emailTemplates`, the templates those rows are
sent with. For a walk-through, see [Emails](/guides/apps/emails/).

The outbox table is the log. Every email is a row in it, queued by a producer below, by the app's
own screens or by the operator. Adminium sends queued rows and records the outcome on each:
`sent` once the message is handed to the mail queue, `skipped` when there is nothing to send to
("No email on file", or a reserved example address), and `failed` with a reason. A row already
there for the same kind and source is what stops a second send.

### outbox

```json
"outbox": {
  "table": "messages",
  "columns": { "kind": "kind", "status": "status", "to": "to_address", "language": "language",
               "due": "due_at", "sentAt": "sent_at", "error": "error" },
  "links": { "appointment": "appointment_id", "patient": "patient_id" },
  "recipient": { "via": "patient_id", "table": "patients", "email": "email", "name": "name",
                 "language": "language", "optIn": "reminders",
                 "fallback": { "via": "appointment_id", "email": "new_email", "name": "new_name" } },
  "settings": { "table": "settings", "enabled": "emails_on", "name": "practice_name", "phone": "phone" },
  "pages": { "manage": "/my-visits", "booking": "/" },
  "kinds": { "confirmation": "clinic-confirmation", "reminder": "clinic-reminder" },
  "producers": [
    { "kind": "confirmation", "link": "appointment_id", "gate": "enabled",
      "onCreate": { "table": "appointments" } },
    { "kind": "reminder", "link": "appointment_id", "gate": "enabled", "optIn": true,
      "before": { "table": "appointments", "at": "starts_at",
                  "lead": { "via": "patient_id", "table": "patients", "column": "reminder_hours",
                            "fallback": { "table": "settings", "column": "reminder_hours" }, "max": 72 },
                  "where": { "column": "status", "eq": "booked" } } }
  ]
}
```

| Field | Required | Rule |
|---|---|---|
| `table` | yes | One of the app's tables: the outbox. |
| `columns` | yes | The outbox's columns. `kind` is an enum of the kinds. `status` is an enum holding at least `queued`, `sent`, `failed` and `skipped`, and `held` when a producer holds. `to` is `text`, the address. Optional: `language` (`text`), `due` (`timestamptz`, required by a `before` producer and by one with `hold` or `due`), `sentAt` (`timestamptz`) and `error` (`text`), and the columns of [held messages](#held-messages): `skipReason` (`text` or `enum`), `subjectOverride`, `bodyOverride`, `approvedBy` and `effectError` (`text`), and `effectAt` (`timestamptz`). `repeatKey` (`text` of at least 43 characters) keeps which value a `repeatBy` producer sent for; `was` (`text`, unbounded or at least 1000 characters) keeps a `was` producer's values from before the change. |
| `links` | no | The outbox's foreign keys, by the name a template reads them under: `{ "appointment": "appointment_id" }` gives a template `appointment.*`. Names are snake_case. Every foreign key of the outbox table that the outbox names must be nullable: not every email is about one. |
| `recipient` | yes | Who the email goes to. See below. |
| `settings` | no | The app's one-row settings table: `{ "table", "enabled"?, "name"?, "phone"? }`. Templates read it as `practice.*`. `enabled` is a bool that pauses producers with `gate: "enabled"`. `name` is a `text` column the app's emails are signed with, the [emailed code](#public-access) included; without it, the server's name is used. `phone` is a `text` column: when it holds a number, the notice sent to a person's old address after a change of email tells them to ring it; without one, the notice says to contact you. `replyTo` is a `text` column: when it holds one plain address, every message the app sends carries it as its Reply-To, so a guest's reply reaches the house rather than the no-reply sender; empty, or anything but one address, adds none. |
| `pages` | no | `{ "manage"?, "booking"? }`: paths on the app's customer side (`/my-visits`) that a template's `manage_url` and `booking_url` lead to. Up to 120 characters. Default: the side's front page. |
| `kinds` | yes | Each value of the kind column, and the key of the template it is sent with. Every value must be one of the enum's, and every template one of `emailTemplates`. |
| `classes` | from 0.3.38 | Each kind's class, `marketing` or `service`; see [Marketing or service](#marketing-or-service). Needs Adminium 0.3.38, and from that floor every kind has one. |
| `purposes` | no | Each kind's consent purpose, `newsletter` or `surveys`; see [A kind's purpose](#a-kinds-purpose). Needs Adminium 0.3.40. |
| `surveyLinks` | no | The kinds whose template prints `{{survey_link}}`: a forms add-on's survey invitations; see [A survey's link](#a-surveys-link). Needs Adminium 0.3.40. |
| `reviewLinks` | no | `{ "kinds", "link", "page" }`: the kinds whose template prints `{{reviewLink}}`, a link that reviews one row; see [Bookings in a calendar](/guides/apps/booking-calendars/). Needs Adminium 0.3.71. |
| `producers` | no | Up to 96 rules that queue rows by themselves (more than 24 needs Adminium 0.3.62, more than 32 needs 0.4.0-rc.19, more than 64 needs 0.4.9). See below. |
| `channels` | no | `{ "<kind>": "sms" }`: the kinds sent as [texts](#texts). A kind not named is email. Needs Adminium 0.3.76. |
| `waiting` | no | The text kinds a customer is waiting for right now, which may go outside the sending hours; see [Text kinds in the outbox](#text-kinds-in-the-outbox). Needs Adminium 0.3.76. |

**`recipient`** is `{ "via", "table", "email", "name"?, "language"?, "optIn"?, "phone"?, "fallback"?, "bounced"? }`. `bounced` is a nullable moment column of the person's row that Adminium stamps when a message to the address the row holds is not delivered (from Adminium 0.4.0-rc.17).
`phone` is the mobile number a [text](#texts) kind goes to (Adminium 0.3.76), and an outbox whose
every kind is a text may leave out `email`.
`via` is the outbox's foreign key to the person, `table` the person's table, and the rest are its
columns: `email`, `name` and `language` are `text`, and `optIn` is a bool the person sets (false
means nothing from a producer that asks `optIn`). `language` may instead be `{ "column" }`, a `text`
column of the row the message is about: an order placed in German is written to in German, whatever
the person's own row says. The row every producer's message is about must have that column. It is
used only when it holds one usable language tag that fits the outbox's `language` column (which
must be named); otherwise the person's language is. `fallback` is `{ "via", "email", "name"?, "language"? }`: where the address
comes from when `via` is empty. Its `via` is another foreign key of the outbox, and its columns
belong to the table that key points at; a first visit by someone not yet on file carries their
details on the visit itself.

**Producers.** Each has a `kind` (a key of `kinds`) and a `link`, the outbox's foreign-key column
that points at the row the message is about and must be one of `links`. Optionally `module`, the
[part](#parts) of the app the email belongs to (nothing is queued while it is off), `gate` and
`optIn: true` (needs `recipient.optIn`: a person who opted out gets nothing). `gate: "enabled"`
pauses the producer while the settings row's `settings.enabled` bool is false;
`gate: { "setting": { "table", "column" } }` pauses it while that bool of the settings row is false,
so each notice can have its own switch; `gate: { "feature": "<id>" }` sends only while one of the
app's [`addOns.features`](#add-ons) is on (a receipt, while Invoices & Receipts is attached);
`gate: { "feature": "<id>", "setting": { "table", "column" } }` queues only while both hold: the
feature is on AND that bool of the settings row is true (a receipt, while Invoices & Receipts is
attached and the manager's switch is on). Each half is checked as it is alone. Every gate is judged
when the message is queued: a message already waiting (held, or due later) still goes when the
gate closes after it was queued, unless its `dropWhen` drops it. A message of the kind sent from a
[new link](#a-rows-own-link) or a "Send it again" is judged by the same gate, and a kind held for
approval (`hold: true`) cannot be sent from a link at all. Then exactly one of:

| Producer | Shape | Queues a row |
|---|---|---|
| `onCreate` | `{ "table", "via"?, "where"? }` | When a row of the table is created. |
| `onChange` | `{ "table", "via"?, "column", "to", "where"? }` | When the column changes to `to`, a value or a list of 1–16 values. A column a total moves after the save is heard only as a formula over it marked `"announce": true` (any other is refused, for both forms): a learner's progress moves the enrolment's count, and nobody saves the enrolment. Such a formula may read a copy that [follows a total](#copies-that-follow-a-total) of another row too. |
| `onChange` | `{ "table", "via"?, "columns", "changed": true, "where"? }` | When any of 1–8 columns changes, compared with the row as it was stored (a stay's dates, whatever they became). Numbers compare as numbers and dates by day. |
| `onDelete` | `{ "table", "where"? }` | When a row of the table is removed, by anyone: one message for each removal, written once the row is gone. See [A row that is removed](#a-row-that-is-removed). Needs Adminium 0.3.28. |
| `before` | `{ "table", "at", "lead", "where"?, "madeAt"? }` | A lead time before `at`, a `timestamptz` of the row: a reminder. `lead.at` (`"HH:MM"`) sends it at that wall time on the venue's day the lead reaches: 24 hours before a 20:00 show, at 09:00, is 09:00 the day before. |

With `via`, the source is a **child** row and the message is about the row its foreign key `via`
points at: a version posted to a deliverable makes a message linked to the deliverable, and
addressed through it. `link` then points at that parent's table.

#### A reminder, and a row made late

Whoever books this evening for tomorrow morning gets "Booked" at once, and the reminder of a day
ahead is due already: "See you tomorrow" would follow in the next minute. `madeAt` names the
columns that say when the row was made, or when its time was last set: 1 to 4 `timestamptz`
columns of the table. Where the newest of them is after the reminder's own moment, or within the
hour before it, no reminder is sent for that row at that time. Moved to a later time, it is
reminded of the new one.

```json
{ "kind": "day-before", "link": "booking_id",
  "before": { "table": "bookings", "at": "starts_at",
    "lead": { "via": "program_id", "table": "programs", "column": "remind_hours", "max": 168, "at": "17:00" },
    "where": { "column": "state", "eq": "booked" },
    "madeAt": ["booked_at", "time_set_at"] } }
```

An empty column says nothing, so a row that names no time at all is reminded as without the word.
Needs Adminium 0.4.17 (the word `outbox.beforeMadeAt`). An app that must run on an older one says
nearly the same with a formula column, and asks it in `where` (`{ "column": "reminds", "eq": 1 }`):

```json
{ "ref": "reminds", "type": "int", "nullable": true,
  "rules": { "formula": { "if": [{ "gt": [{ "hoursBetween": ["booked_at", "starts_at"] }, 24] }, 1, 0] } } }
```

#### By the clock

`every` queues a message on a schedule instead of on a write: every day at `at` (`"HH:MM"` on the
venue's clock), or once a week on `day` (`monday` … `sunday`), one message about each row of
`table` that meets `where` then; with `each` or `staff`, one to each of the people reached.

```json
{ "kind": "guardian-week", "link": "link_id",
  "every": { "table": "guardian_links", "day": "monday", "at": "08:00", "where": { "column": "state", "eq": "active" } },
  "each": { "from": "id", "through": [{ "table": "guardian_links", "from": "id", "to": "guardian_id" }] } },
{ "kind": "questions-waiting", "link": "course_id",
  "every": { "table": "courses", "at": "08:00", "where": { "column": "has_questions", "eq": 1 } },
  "staff": { "from": "id", "through": [{ "table": "course_staff", "from": "course_id", "to": "staff_id" }],
             "user": { "table": "staff", "column": "user_id" } } }
```

The moment is kept in the outbox's `due` column (the outbox names one), so each row, and each
person, gets one message each time however often the minute scan runs. A moment that passed while
the server was away is sent within the day after it, never later. A digest's figures are columns
of the row the message is about (a course's total of questions waiting, a rollup; `has_questions`,
a formula of it that is 1 or 0, for `where`), read by the template as any other. Every row that meets `where` gets its
message, however large the table: 5000 are written in one look, and the next minute goes on with the rest. It takes
none of `due`, `batchMinutes`, `holdSeconds` and `repeatBy`. Needs Adminium 0.4.0-rc.19 (the word
`outbox.every`).

From Adminium 0.4.14 (the word `outbox.everySetting`) `day` and `at` may each be read from the app's settings row, so the
business picks them: `"day": { "setting": { "table": "settings", "column": "weekly_day" } }`, an enum column of the seven
days, and `"at": { "setting": { … } }`, a text column holding `08:00`. A setting that is empty or cannot be read sends
none. A day or a time changed after this week's message went does not send that week's again.

#### Mail that holds only what its reader may read

A mail reads the database itself, so it can print what a page would refuse: a post of a group the reader has left, a
draft hidden a minute ago. From Adminium 0.4.14 a producer and a list are judged by a public entry, as the page is.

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

A table whose rows [expire](#rows-that-expire) (an add-on's) is never held by its messages either,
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

| Field | Rule |
|---|---|
| `hold` | `true`: its rows are written `held` and sent only once a person approves one. See [Held messages](#held-messages). |
| `dailyCap` | 1–10,000: the most messages of this kind one install lets go in a day, on the venue's clock, from Adminium 0.3.86 (a receipt anyone may ask for by typing an address). Past it the message is still written, `held`, its `error` saying "Not sent: the daily limit for this message is reached", and goes once a person releases it (held → queued). What the visitor is answered does not change. The outbox's status column offers `held`. |
| `due` | `{ "date", "days", "at"? }`: when the message comes due, `days` after `date` (a `date` or `timestamptz` of the row it is about), at `at` (`"HH:MM"`, 09:00 by default) on the venue's clock. Not on a `before` producer, which is due by its lead. Since Adminium 0.4.14, when `date` is a time [counted before another](#moments) (`minus`: the evening before a show) and that day has come, a waiting message is held back instead of going late, unless a person queued it or it asks for a payment (a `dropWhen` with the reason `paid`). Is the date moved ahead again (it was typed wrong), the message is timed by it; otherwise it is skipped as `no-longer-needed` once the day after it was due is over. |
| `supersede` | A group name (kebab-case, up to 40 characters). When a message of the group comes due for a row, the earlier ones not yet sent are skipped as overtaken, so an invoice never has two reminders ready at once. Needs `due`. |
| `dropWhen` | 1–4 conditions on the row the message is about: `{ "column", <one test>, "reason" }`, the test being `eq`, `in`, `isNull`, `lte` or `gte`. While one holds, its waiting messages are skipped with the `reason`: `paid`, `void` or `no-longer-needed`. Only a message that waits (`hold`, or `due`) can be dropped. |
| `recipient` | `{ "setting" }`: send to the address a setting holds (a studio's own `reply_to`), never to the person the row links. The setting is `{ "table", "column" }` of the settings row, or `{ "addOn", "setting" }` of a required add-on, or of one the producer's part needs (see [An add-on a part needs](#an-add-on-a-part-needs-in-the-outbox)). Or `{ "column", "name"?, "language"? }`: send to the address a `text` column of the producing row holds (the friend a ticket is offered to), with that row's `name` column as the name and its `language` column as the message's language. |
| `replyTo` | `{ "staff": column }`: a reply to the message goes to the person a [staff column](#whose-a-row-is) names, at the address they sign in with. The column is one of the row the message is about (`owner_id`), or of the row one of its links names (`deal_id.owner_id`: the owner of a quote's deal). See [A reply to the rep](#a-reply-to-the-rep). Needs Adminium 0.3.28. |
| `each` | `{ "from", "through" }`: one message to each person the links reach from the row's `from` column, through 1–3 link tables (`{ "table", "from", "to", "where"? }`), the last giving keys of the recipient's table: a class's members, and their active guardians. Each person their own message, once; past 2000 people nobody is told. On a producer of a create, a change, a reminder (`before`) or by the clock (`every`), never a removal and never with `recipient`. On a reminder or by the clock it needs Adminium 0.4.0-rc.19 (`outbox.eachByClock`). See [People of a school](/guides/apps/school-people/#one-message-to-each-member). Needs Adminium 0.4.0-rc.17. |
| `staff` | `{ "from"?, "through"?, "user": { "table", "column", "where"? } }`: to staff instead of the outbox's recipient. Each person who signs in here that the app's staff rows name (`user.column`, a [staff column](#whose-a-row-is) of `user.table`) gets their own message at their own sign-in address, read when it is written; a person removed, suspended or only invited gets none. Reached from the row the message is about: its `from` column links a staff row, or, with `through` (1–3 link tables as in `each`), leads there (a course's teachers through `course_staff`). With no `from`: every staff row meeting `user.where` (`[{ "column": "kind", "in": ["office"] }]`). Past 200 people nobody is told. Not with `each`, `recipient`, `hold`, `due` or `optIn`, nor on a removal. Needs Adminium 0.4.0-rc.19 (`outbox.staff`). |
| `holdSeconds` | 1–3600: the message waits this many seconds before it may go, so a move taken back at once (an order marked ready by mistake) drops it by `dropWhen` before anyone is told. A message dropped so does not stop the next one of its kind. Needs the outbox's `due` column; not on a `before` producer, nor with `hold`, `due` or `batchMinutes`. |
| `repeatBy` | A column of the row the message is about: one message for each value it holds, not one for the row for ever (a ticket offered again, its link made afresh, is emailed again). A message for an earlier value not yet sent is skipped as overtaken. Needs the outbox's `repeatKey` column; not on a `before` producer, nor with `batchMinutes`. |
| `repeat` | `true`: one message for each change it hears of, not one for the row for ever ("Resend tickets" twice is two messages). Only on an `onChange` producer, and not with `repeatBy` or `batchMinutes`. |
| `was` | 1–8 columns of the changed row kept as they were before the change (a stay's old dates, its old total), read by the template as `{{was.<column>}}` in every form the column has. On an `onChange` producer, and on an `onDelete` producer, where they are the removed row's own values; needs the outbox's `was` column. Never a secret, personal, code, share-code, withheld or typed-code column. |
| `batchMinutes` | 1–240: one message per linked row in each window of this many minutes. The first event opens a message due at the window's end; every event while it still waits is taken in by it (five versions posted in ten minutes make one email). The window's end is its due, so it takes no `due`; it may still be dropped (`dropWhen`) or overtaken (`supersede`) while it waits. Not on a `before` producer. |
| `onSent` | `{ "table", "via"?, "set" }`: a change made once the message has gone. Without `via`, `table` is the row the message is about; with it, `via` is that row's foreign key to `table`. `set` maps columns to values (`null` empties a nullable column). |
| `payments` | `on` or `off`: queued only while the app takes payments online for the row the message is about, or only while it does not. See [Mail that follows payments](#mail-that-follows-payments). Needs Adminium 0.3.62. |

#### Mail that follows payments

A producer with `payments: "on"` is queued only while the app takes payments online for the row the
message is about — what [`GET /public/payments/available`](#paying-from-the-apps-own-customer-screens)
answers its customer, for that row's table: the app's payable switched on, a payment service live,
the pay address reachable, payments not paused or switched off by the operator. `payments: "off"`
is queued only while it does not. It is judged when the message is queued, beside `gate`, `module`
and `optIn`; a message already waiting (`holdSeconds`, `due`) is not judged again, and its pay
blocks follow `{{pay_url}}` when it goes.

Two producers of one event, one `on` and one `off`, each with its own template, send one mail
whichever way the shop is set, each with its own subject and preheader:

```json
"producers": [
  { "kind": "order-unpaid",   "link": "order_id", "onCreate": { "table": "orders" }, "payments": "on", "holdSeconds": 3600,
    "dropWhen": [{ "column": "status", "eq": "paid", "reason": "paid" }] },
  { "kind": "order-received", "link": "order_id", "onCreate": { "table": "orders" }, "payments": "off" }
]
```

- A mail that only makes sense with payments on ("Your delivery quote is accepted — pay online")
  is `on` alone: with payments off nothing is sent.
- A preheader that follows payments ("You owe {balance}" with them on, "{balance} still to settle"
  with them off) is two kinds, each with its template.
- The row is one of the app's payable tables, or a child row whose `via` points at one. Never on an
  `onDelete` producer.
- A row someone who manages payments is [rehearsing](/guides/take-payments/#try-an-app-as-a-customer)
  counts as on: its mail goes to them, marked TEST, with the row's own link and a test pay link
  (Adminium 0.3.63).

`due.days` is one of:

| `days` | Days after the date |
|---|---|
| a number, 0–3650 | That many. |
| `{ "byColumn", "values" }` | One number per value of a column of the row (`ladder`: gentle 7, firm 1). Every value of the column needs its days. |
| `{ "setting", "byColumn"?, "index"? }` | Read from a setting when the message is made, and again whenever its inputs move: a number, a list (`index`, 0–9, picks one), or, with `byColumn`, lists per value of that column (`{ "gentle": [7, 21, 45], … }`). |

A due that cannot be worked out (no date yet, a value with no days, a setting that is not there)
is left empty. A held message with no due waits for a person: it is never ready and overtakes
nothing. A queued message with no due goes at once, so give a producer that queues for later a
date it always has.

`where` is one condition on the source row: `{ "column", "eq" }`, `{ "column", "in": [values] }`
or `{ "column", "isNull": true|false }`, exactly one of the three. It may also be a list of 2–4
such conditions, all of which must hold (needs Adminium 0.4.0). `before.lead` is
`{ "via", "table", "column", "fallback"?, "max" }`: the number of hours before, read from `column`
(an `int`) of the row that `via` points at, else from the settings `fallback`, and never more
than `max` hours (1–336). `max` is also how far ahead Adminium looks. A reminder is queued with
its moment in `columns.due`.

A source row produces each kind once, unless its producer says `repeat` or `repeatBy`. A reminder
is produced again only when its moment moves; a batched message, once its window has closed. An
undo of a change is heard by the producers of `"changed": true` alone, so the dates it puts back are
mailed; a `{ "column", "to" }` producer never fires on an undo. Sample data and imports fire no
producer when they are written. A sample row never has a message at all. An imported row is a real one, so the
minute's look-over still makes its `before` reminder when the moment comes, and a held producer's
messages for it (an imported sent invoice gets its reminders).

A message row an import or an undo brings back never goes by itself: nothing here made it and
nobody approved it. One that arrives `queued` comes in `held` for a person to approve, or `failed`
with a sentence saying why where the outbox has no `held` (queue it again to send it); one that
says it went, with a sent time and no error, comes in `sent`.

### A reply to the rep

A message about a quote is sent by the business, and the customer's reply should reach the person
who owns the quote. A producer says so with `replyTo`:

```json
{ "kind": "quote-sent", "link": "quote_id", "replyTo": { "staff": "deal_id.owner_id" },
  "onChange": { "table": "quotes", "column": "status", "to": "sent" } }
```

`staff` is a [staff column](#whose-a-row-is) of the row the message is about, the one the
producer's `link` names: `"owner_id"`. One link further is allowed: `"deal_id.owner_id"` on a
quote is the owner of the quote's deal. The validator refuses any other column: a text column that
holds an address is not one, and there is no way to type an address here.

When the message goes, Adminium reads who the column names and looks up the address that person
signs in with. The address is read then, not when the message was queued, and it is kept nowhere
in the app's tables. The message carries it as its Reply-To.

Sometimes there is nobody to reply to: the column or the link is empty, the person has been
removed or suspended, has not accepted their invitation yet, or is a sample person. Then the
message carries the house's own address (`settings.replyTo`) if the outbox has one, and no
Reply-To otherwise. It is sent either way: a missing rep never holds a message back.

The customer sees the rep's sign-in address in the reply field of their mail program. Use
`replyTo` only where that is what you want.

### Marketing or service

Mail to a contact is marketing or service. **Marketing** (a newsletter, a thank-you that gives a
code for the next order) is not sent to an address on the install's do-not-email list, and carries
an unsubscribe link. **Service** (a quote, a booking confirmation, a receipt, a sign-in link) is
always sent: a person who said no to marketing still gets their receipt.

An outbox says each kind's class in `classes`, beside `kinds`:

```json
"kinds":   { "quote-sent": "crm-quote-sent", "referral-thanks": "crm-referral-thanks" },
"classes": { "quote-sent": "service",        "referral-thanks": "marketing" }
```

A rule's e-mail to an address of its record (`to: { "kind": "field" }`) says it with `class`:

```json
{ "kind": "email", "templateKey": "crm-note", "to": { "kind": "field", "column": "email" }, "class": "service" }
```

From `minAdminiumVersion` `0.3.38` every kind, and every rule's e-mail to an address of its record,
must say which: the validator refuses a gap and names the kind or the rule. That is every kind
written to somebody outside the business: the outbox's person, a supplier, an address somebody
typed (a friend a ticket is offered to, a copy of a signed sheet), and a kind sent only by hand. A
kind whose every producer writes to the house's own address (`recipient: { "setting" }`) is mail to
staff: it needs no class, and one it says is taken. A manifest with an
older floor says no class, and all its mail is read as service, as it was sent before. A class
needs the floor `0.3.38`.

### A kind's purpose

A kind may say the consent purpose it is sent for, in `purposes` beside `classes`:

```json
"classes":  { "invite-marketing": "marketing", "invite-service": "service" },
"purposes": { "invite-marketing": "surveys",   "invite-service": "surveys" }
```

A **marketing** kind with a purpose is judged by the person's latest answer for that purpose in the
consent log, not the newsletter's. A **service** kind with a purpose is still sent to an address on
the do-not-email list (service mail is never stopped by it), but is skipped for a person whose
latest answer for that purpose is "no", by their address or by their row: a survey invitation sent
as service mail never reaches someone who said no to surveys. Both are asked again right before
the mail is handed to the mail server. A kind with no purpose is judged as before. Needs the floor
`0.3.40`.

### A survey's link

A forms add-on that keeps invitations (`addOn.forms.invitations`) names the kinds whose template
prints `{{survey_link}}` in `surveyLinks`. Every producer of such a kind reads the invitations table
itself (no `via`), so the message's link names the invitation. Adminium fills the link when the
mail goes, and only then:

- a **named** survey's link carries a new one-use token; the invitation keeps only its SHA-256
  (`token_hash`) and when it stops (`expires_at`, the invitation's `invited_at` plus the survey's
  "stop taking answers N days after each invitation"). The token is in the sealed mail and nowhere
  else; a mail sent again makes a new token and the old link stops working;
- an **anonymous** survey's link is its open address, with no token, and nothing is written;
- the mail is not sent, and its row says why, when the invitation was answered already, when its
  days are over, when the survey is not live, when the mail would go to another address than the
  invitation's, and while the server has no public address (`system.publicOrigin`).

The link is `{public address}/x/forms/<slug>?t=<token>`. Only an add-on that declares forms with
invitations may say `surveyLinks`. Needs the floor `0.3.40`.

Opening the link spends nothing (a mail scanner opens every link it is sent): the page greets the
invitee by first name, where the survey links answers to names, and says what the survey is about,
by the name of the record the invitation names (`record_table`, `record_key`). The answer sent with
the token spends it, once: a second send is told the survey was answered already; an unknown token,
or one past its days, does not work; a named survey with no token is not there. The answer keeps
`invitation_id` and the invitee's address and name, or none of the three while "Link answers to
names" is off. A named survey whose answer becomes a row fills that table's link columns that the
app's `forms` entry opens and that point at the invitation's record (the job a feedback row is
about), from the invitation and never from a question; when such a column is unique and the record
has its row already, the answer is "already answered" and nothing is written.

Mail to staff has no class and is never stopped: a rule's e-mail to [the person on the
row](#the-person-on-the-row) (`staff`) or to [the people listed on the row](#the-people-listed-on-the-row)
(`listed`), a [summary](#a-summary-for-each-person) and a notice. `class` on such a step is refused.
`mailClassOf(manifest, { outboxKind } | { step })` in `@adminiumjs/manifest` answers `marketing`,
`service` or `staff` for one mail.

What a marketing kind or step meets when it is sent:

- **Who it skips.** An address on the do-not-email list; a person whose latest answer in the
  consent log for the newsletter is not a yes (unless the owner turned "existing customers" on for
  their table, the row carries the app's opt-out mark and the person is a customer, and they never
  said no); and, for a rule's second or later mail, a person staff marked "Replied" since the run
  began. The message is written `skipped` with the reason (a rule's step says it in its log), and
  is not tried again.
- **When it is refused.** While the sender has no postal address, sends from a free mailbox
  (Gmail, Outlook), has no DMARC record or no published Adminium signing key (DKIM) for its
  domain, or the server has no public address for the unsubscribe link. An outbox kind is then
  written `skipped` with the reason and the people who manage e-mail are told once; a rule's step
  fails with the reason.
- **What it carries.** The unsubscribe link and the one-click `List-Unsubscribe` headers, a footer
  with the postal address and "Unsubscribe from …" in the reader's language, which the template
  cannot remove, and Adminium's DKIM signature.

A permanent refusal from the mail server while a contact's mail of either class is sent (a `550`
for the address, from your own mail server rather than one of the large mail services) puts the
address on the do-not-email list; a `4xx` is tried again.

### Held messages

A producer with `hold` writes its messages `held`, each with its own due moment, and nothing is
sent until a person approves one. An invoice's three reminders are made when it is sent, each due
some days after its due date; "ready" means held and due.

```json
{ "kind": "invoice-rung-1", "link": "invoice_id", "hold": true,
  "onChange": { "table": "invoices", "column": "status", "to": "sent" },
  "due": { "date": "due_on", "at": "09:00",
           "days": { "setting": { "addOn": "invoices", "setting": "ladders" }, "byColumn": "ladder", "index": 0 } },
  "supersede": "rungs",
  "dropWhen": [{ "column": "balance", "lte": 0, "reason": "paid" },
               { "column": "status", "eq": "void", "reason": "void" }],
  "onSent": { "table": "projects", "via": "project_id", "set": { "status": "paused" } } }
```

#### An add-on a part needs, in the outbox

A producer of a part (`module`) whose feature needs an add-on, or one gated by such a feature
(`gate: { "feature" }`), may read that add-on's settings — its `due.days.setting` (an invoice's
ladder) and its `recipient.setting` — while the app only suggests the add-on: the producer queues
nothing while the part is off, so the setting is there whenever it is read. Any other producer
reads only the settings of an add-on the app requires. Needs Adminium 0.4.3 (the word
`outbox.settingInPart`).

The part's mail may carry the add-on's document through the outbox's link to a table of the part
(the invoice an "invoice sent" mail attaches): the link, and so the document, are there only while
the part is. Installed without the add-on, the part is left out with the link, and a template that
no kind sends any more loses its `attach` (and its `calendar`) and the blocks said only beside the
document. A template that a kind outside the part still sends keeps its document unless it may go
without it (`attach.optional`): such a message would lose the document it is for, so the install
without the add-on is refused. Needs Adminium 0.4.3 (the word `emailTemplates.attachInPart`).

What a person may do to a message, through any screen or the data API:

- **Approve** a held one: it becomes `queued`. They may rewrite it first: `bodyOverride` is sent
  in place of the template's blocks, as plain paragraphs, and `subjectOverride` in place of its
  subject. `approvedBy` records who approved it. One approved before its day, or with no day
  worked out, goes at once.
- **Skip** a held or queued one: it becomes `skipped`, with the reason `by-hand`.
- **Queue again** a failed one.

Only Adminium marks a message `sent` or `failed`, and a sent message stays as it was sent. A new
row a person makes starts `queued` or `held`.

Once a minute Adminium looks over waiting messages: it re-dates any whose date inputs moved (a new
due date, a changed ladder), skips those `dropWhen` no longer needs, and skips as `overtaken` the
earlier messages of a `supersede` group once a later one has come due. It also makes a held
producer's message for a watched row in the state that has none of that kind yet (after a crash
between a write and its producer, or for an imported sent invoice). It judges all of this again
just before it sends. `skipReason` records why a message was skipped: `overtaken`, `paid`,
`void`, `no-longer-needed` or `by-hand`.

A held message is made even with no address on file (never for a person who opted out of a
producer that asks `optIn`): the address is looked up again when it is approved and when it is
sent.

An `onSent` change is made after the message's status is saved, as an ordinary write of that
row, and is never a reason to send the message again. It is held to the row's rules and
[states](#states) like any write, made by Adminium itself, which holds no role: a move kept for
some `roles` is refused to it. `effectAt` records when it was made, or `effectError` why it was
refused.

### emailTemplates

Up to 64 templates (32 before Adminium 0.3.91). Each is stored as the app's: an operator can edit it, and an edited template
is kept as they left it across updates and uninstalls. A template a new version no longer ships is
removed if nobody edited it.

```json
{
  "key": "clinic-reminder",
  "name": { "en-US": "Visit reminder", "de-DE": "Terminerinnerung" },
  "vars": ["recipient.first_name", "appointment.starts_at.relative_day", "manage_url"],
  "locales": {
    "en-US": {
      "subject": "Your visit {{appointment.starts_at.relative_day}}",
      "blocks": [
        { "block": "email.text", "data": { "text": "Hello {{recipient.first_name}}, see you {{appointment.starts_at.relative_day}} at {{appointment.starts_at.time}}." } },
        { "block": "email.button", "data": { "label": "Manage your visit", "url": "{{manage_url}}" } }
      ]
    }
  }
}
```

| Field | Required | Rule |
|---|---|---|
| `key` | yes | kebab-case, 2–80 characters, starting with the app's key and `-` (`clinic-reminder`). Unique in the manifest. |
| `name` | yes | A plain string or a keyed [label](#conventions). |
| `vars` | no | Up to 60 variable names the template reads, for the editor's list. |
| `mustCarry` | no | 1–20 block ids (from Adminium 0.3.86) every copy of the mail carries, whoever edited it: the legal lines an order's confirmation owes its customer. A copy an operator edited that leaves one out, or keeps its id and no longer reads what the app's block reads, is sent with the app's own block added at the end, in the copy's language (else US English); the stored copy is not changed. Each id names a block of every language. |
| `locales` | yes | The template in each language it ships, keyed by BCP 47 tag. `en-US` is required. |
| `attach` | no | `{ "kind", "link", "optional"? }`: a document the email carries, drawn by an add-on for the row the outbox link `link` names (a receipt for a sale). `kind` is a document kind (see [Documents](#documents)); `link` is one of the outbox's `links`. A message whose document cannot be drawn fails rather than going without it. With `"optional": true`, a message goes without the document while the add-on that draws its kind is not attached and switched on for the app, and every block marked `"data": { "withAttachment": true }` is left out with it ("Your receipt is attached"). Any other failure to draw it still fails the message. |
| `kind` | no | `template` (the default: the outbox or a rule sends it) or `campaign` (the owner sends it to an audience). A template the outbox or a rule sends is never a campaign. Needs Adminium 0.3.49. |
| `category` | no | What the mail is for: `transactional` (the default), `lifecycle` or `marketing`. Needs Adminium 0.3.49. |
| `brand` | no | The mail's own `{ "name", "mark", "accent", "fromName", "fromEmail" }`, in place of the server's: `mark` one of the twelve shipped marks or `logo`, `accent` a six-digit hex colour. The sender is checked against the configured senders when it sends; a saved app's sender arrives empty, for the owner to fill in. Needs Adminium 0.3.49. |
| `attachments` | no | 1–20 files of the package the mail carries, each `{ "file": "<relative path>" }` (`emails/terms.pdf`). Kept in the Files library, and let go when no mail names them. Needs Adminium 0.3.49. |

Each language is `{ "subject", "preheader"?, "blocks", "footer"? }`: a subject and a preheader of
up to 200 characters, 1–40 blocks, and a footer of up to 1000. A block is
`{ "block", "id"?, "label"?, "data"? }`, where `block` is an email block kind such as `email.text`,
`email.heading` or `email.button`. `email.html` is refused: its variables are not escaped, and an
app's emails show values a stranger typed. The install's check step refuses a block kind the
renderer does not know, or data of the wrong shape.

A template reads variables as `{{name}}`: each link by its name (`appointment.*`, and one foreign
key further, such as `appointment.clinician.*`), `recipient.name` and `recipient.first_name`,
`practice.*`, `appName`, `manage_url` and `booking_url`. A time has the forms `.date`, `.time`,
`.day_month` and `.relative_day` ("tomorrow"), in the recipient's language and the venue's zone. A
number has `.number`, `.percent` and `.money`, written exactly as stored in the message's language
(`{{order.tax_rate.percent}}` is "8.25%" on every engine, never "8.250"); a choice has `.label`,
its label in the message's language (`{{order.paid_method.label}}` is "Card", not "card"); a `text`
column of up to 8 characters holding a time of day has `.time`, in the reader's clock ("3:00 PM" in
the US, "15:00" in Britain); a yes/no (`bool`) column reads "Yes" or "No" in the message's language
("Ja", "Oui", "Ano", "نعم"…), in its text and in a list's rows, never `true` or `1` (Adminium 0.3.35;
a rule's e-mail reads it the same way); a [code](#column-rules) column has `.grouped` (`K7QX-M2PD`) and `.qr`
(see [Emails that list rows](#emails-that-list-rows)). A row whose table keeps the legal texts it
was placed under ([`legalVersion`](#column-rules), from Adminium 0.3.86) has `.legal.terms`,
`.legal.privacy`, `.legal.withdrawal_info`, `.legal.legal_notice`, `.legal.version` and
`.legal.accepted_at` (`{{order.legal.terms}}`): that version's texts as it was published, never one
published since. A row that names no version reads them empty, so a block shown only with them
(`showWhen`) is left out; one that names a version the install does not hold reads a fixed line
saying the business keeps the texts and sends a copy on request. An app that keeps its texts with
Adminium (`legal`) also gives every mail `{{legal.<kind>}}` and `{{legal.version}}` (the texts as
published now) and `{{legal.business.name}}`, `.address`, `.email` and `.phone`. A `{{was.<column>}}` reads a
[`was`](#outbox) column as it was before a change, or as a removed row held it, in the same forms. A
staff column (`rules.staff`) has `.name`: the person it names, by the name the people list gives
them (`{{visit.rep_id.name}}`, `{{was.rep_id.name}}`, `{{row.rep_id.name}}` in a list), and nothing
else of them, never their address. Somebody suspended, only invited or removed, and an id that is
nobody's, read empty, so a block sent `onlyWith` the name is left out; such a template needs
Adminium 0.3.28 (an older release fails the message). A
date has `.day_month` and `.days_since` only: a template asking a column for a form its type does
not have (`{{invoice.due_on.date}}` on a `date` column) is refused at install and on update with
`EMAIL_TEMPLATE_INVALID`, naming the template and the variable.
The guide lists [every variable](/guides/apps/emails/). A message whose email names a variable
nothing fills (a secret column, a personal column of a linked row, a link the row does not have, a
misspelt name) is not sent: it is `failed`, and its error names the variable. `recipient.name` and
`recipient.first_name` are always filled, empty when the recipient has no name on file.

The code a shared link opens a row with (a `claim: { "by": "token" }` column, a project's
`share_token`) opens a page to whoever holds it, so an email carries it only to the person it belongs
to: the message goes to the address the `recipient` row keeps, and the row with the code is that
person's row or links to it by the recipient's `via` column where it has one (`project.client_id`),
else by every link it has to the recipient's table, all naming them. Any other `code` column (a
booking's reference) is printed like any other value.
A message addressed by hand to another address, or one linking one client and another client's
project, is `failed` with a sentence naming the code. A person or an API key making a message (by
hand, or by an import they started), or queueing a held or failed one to go, may link it only to
rows they can read.

Templates are sent through an outbox or by a rule's own `email` or `digest` step, so a manifest
with no `outbox` is refused when it has a template no rule sends. The install's check step warns when the server cannot send email.

#### Emails that list rows

An `email.rows` block lists the rows of a child table that link to the row an outbox link names,
one line each: an order's dishes, an order's tickets with a QR code each.

```json
{ "block": "email.rows",
  "data": {
    "from": { "link": "order", "table": "order_items", "via": "order_id", "orderBy": "position",
              "unless": "voided", "limit": 50 },
    "joins": { "options": { "table": "order_item_options", "via": "order_item_id", "column": "name",
                            "orderBy": "position", "separator": " · " } },
    "row": { "title": "{{row.qty}} × {{row.name}}", "meta": "{{row.options}}",
             "amount": "{{row.line_total.money}}" },
    "empty": "Nothing on this order." } }
```

| Field | Rule |
|---|---|
| `from` | `link`, one of the outbox's `links`; `table`, the child table, and `via`, its foreign key back to the linked row; then `orderBy`, `where` (`{ "column", "in" }`), `unless` (a bool column that leaves a row out) and `limit`, at most 50 rows. |
| `joins` | 1–2 lists one level further down, gathered into one text per row under their name (a dish's options): `{ "table", "via", "column", "orderBy"?, "separator"? }`. `column` is a `text` column, never a secret, personal, code, share-code or withheld one. |
| `row` | The text of each line: `title`, `meta`, `amount`, `note`, reading `{{row.<column>}}` in every form the column has, `{{row.<link>.<column>}}` through one of the row's own links, and a join by its name. `image` is a QR code of a code column, `{{row.<column>.qr}}`, and nothing else; without it the line has no image cell. |
| `empty` | Said when there are no rows. Without it, the block is left out. |

`{{row.…}}` is read only inside an `email.rows` block, and every language of a template lists the
same rows (`from` and `joins` are the same in each). A message that lists rows is never sent
without its list: when its table or link can no longer be read (after a rename), the message is
`failed` ("Not sent: the email lists rows from a table or link that is not there"). An empty list
still sends.

A QR code is the whole value of an image: an `email.image` block's `qr`, written
`{{<link>.<column>.qr}}` (80–200 pixels across, `size`), or a row's `image`. It is drawn when the
message is delivered, only of a code column, and only for a code of at most 64 bytes. A code the
[withhold](#withheld-columns) or share-code rules keep from the message's recipient is printed
empty, in every form, its QR code included.

An `email.image` block may show the picture a row keeps in a [file column](#files-in-a-column):
`"fileId": "{{<link>.<column>}}"`, the whole value, for a row one of the outbox's links names (or
`<link>.<base>`, a row it points at). The column is a `text` column whose `file.accept` takes a
picture (`png`, `jpeg`, `gif`, `webp`), and is never secret, personal (marked, or guessed from its
name) or withheld; `{{row.…}}`, a placeholder beside other text or with a backup, and a row the
message does not read are refused. Each message checks the file against the row (an upload that
row has claimed, not in the bin, a picture, at most 2 MB) and sends only a file that passes, as an
inline image weighed again at delivery. One that does not is left out, or, with
`"required": true` on the image, the message fails and says why. See
[Pictures from a row](/guides/apps/emails/#pictures-from-a-row). Needs Adminium 0.3.45
(`email.rowPicture`).

#### Blocks sent only with a value

A block's `data` may carry `onlyWith` or `onlyWithout`, the name of one variable the template
reads (`"onlyWith": "card.balance"`). With `onlyWith` the block is sent when the variable holds
something; with `onlyWithout`, when it does not. Empty means missing, blank, or held back from
this reader. The block is dropped before the message is checked, so a variable read only inside a
dropped block may stay empty, and the HTML and the plain text drop the same blocks. A manifest
that uses either sets `compatibility.minAdminiumVersion` to `0.3.18` or later. A template with
such a block is sent by the outbox only, never by a rule the manifest [ships](#automations).

#### A value that is missing

A variable may carry a backup after a bar: `{{recipient.first_name|guest}}` writes "guest" when
the value is missing or blank, and `{{recipient.first_name|}}` writes nothing. The backup is plain
text with no braces. A name written with a backup everywhere need not be filled.

A block may be tied to a value beside its `block` and `data`: `"showWhen": { "var": "stay.note" }`
sends it only when that variable holds something, and on an `email.text` or `email.heading` block
`"otherwise"` is the text sent in its place when it does not. Unlike `onlyWith`, both are read by
the renderer itself, so a template that uses them may be sent by a rule too. A manifest that uses
either sets `compatibility.minAdminiumVersion` to `0.3.22` or later.

#### An add-on's links into an app

An add-on has no customer side of its own. Its outbox may name routes of whichever app it serves:

```json
"pages": { "app": { "balance": "giftCard" } }
```

`app` maps a kebab-case name of the add-on's own to the key of a route an app declares on its
customer side. A template reads it as `{{app_url.balance}}`: the address of that route in the
first app, by key, that names the add-on, has it connected and switched on, declares the route and
has a customer address. With no such app the variable is empty, so put the button that uses it in
a block marked `onlyWith`.

#### Rows of an add-on's table in an email

An `email.rows` block may list an add-on's rows for the row a link names, found by the same
[pair](#a-list-of-an-add-ons-rows) a document uses:

```json
"from": { "link": "sale", "addOn": "offers", "table": "applications",
          "match": { "table": "source_table", "row": "source_row" }, "orderBy": "id", "limit": 20 }
```

While the add-on is absent, detached or switched off the list is empty and the message still goes
(the block's `empty` text is said, or the block is left out). A `match` column the add-on's table
no longer has fails the message with a reason.

## Texts

An app can send text messages (SMS) through the business's own Twilio or Telnyx account. Every word
below needs Adminium 0.3.76 or later: a manifest that uses one sets
`compatibility.minAdminiumVersion` to `0.3.76`, and an older server refuses it with a message that
names the word. For what the business sees, see [Set up texts](/guides/texts/).

A text is a template of its own, never an email template with fields left empty. One outbox kind
has one channel, so "email and text" is two kinds. A text kind is queued, logged and sent through
the same outbox as an email, and the send path checks consent, the do-not-text list, the country,
the words, the length, the sending hours and the daily limit for every text.

```json
"textTemplates": [
  { "key": "clinic-reminder-text", "name": { "en-US": "Visit reminder", "de-DE": "Terminerinnerung" },
    "locales": {
      "en-US": { "body": "{{practice.name}}: your visit is at {{appointment.starts_at.time}}." },
      "de-DE": { "body": "{{practice.name}}: Ihr Termin ist um {{appointment.starts_at.time}}." } } },
  { "key": "clinic-ready-text", "name": "Doctor ready",
    "locales": { "en-US": { "body": "{{practice.name}}: the doctor is ready for you now." } } }
],
"outbox": {
  "recipient": { "via": "patient_id", "table": "patients", "email": "email", "phone": "mobile" },
  "kinds":    { "reminder_text": "clinic-reminder-text", "ready_text": "clinic-ready-text" },
  "channels": { "reminder_text": "sms", "ready_text": "sms" },
  "classes":  { "reminder_text": "service", "ready_text": "service" },
  "waiting":  ["ready_text"]
},
"textReplies": "off"
```

In a project folder, `textTemplates` and `textReplies` are written in `manifest/emails.json`, beside
`outbox` and `emailTemplates`.

### textTemplates

Up to 32 templates.

| Field | Required | Rule |
|---|---|---|
| `key` | yes | kebab-case, up to 80 characters, starting with the app's key and a dash (`clinic-`). Unique, and never also an email template's key. |
| `name` | yes | One text, or one per language. |
| `locales` | yes | Each language's `{ "body" }`, `en-US` always among them. A body holds 1 to 1,000 characters, with placeholders as an email's (`{{appointment.starts_at.time}}`, `{{name\|there}}`). |

Do not write the opt-out line. Adminium adds it after the placeholders are filled, in the template's
language: "Reply STOP to opt out." from a number that can take replies, or "To stop these texts,
contact" and the business's phone or e-mail otherwise: the outbox's `settings.phone`, else its
`settings.replyTo` address. With neither, a text from a sender that cannot take replies is not
sent. A template that says
STOP itself gets no second line, and from a sender name its "Reply STOP" sentence is taken out.

A template is refused at install, on save and again at every send when it:

- reads a sign-in link, a link made for one person (`survey_link`, `reviewLink`, a stop link, an
  object link, a calendar link), a column the app declares as a code, a QR value, or a placeholder
  whose name ends in `code`, `otp`, `pin`, `password`, `token` or `secret` (`postal_code`,
  `country_code` and other harmless codes are allowed);
- asks the person to reply YES, in any of the eight languages;
- lists rows (`{{row.…}}`), or holds a broken placeholder.

A placeholder with no value stops the text unless it has a backup. A text over 6 segments is never
sent; see [the length counter](/guides/texts/templates/#the-length-counter).

The install marks each row as the app's, with a hash of what it shipped. An owner's edit survives
the app's updates and its removal. An update removes the app's unedited rows of a template it no
longer ships.

### Text kinds in the outbox

| Field | Rule |
|---|---|
| `outbox.channels` | `{ "<kind>": "sms" }`: the kinds sent as texts. A kind not named is email. A text kind's template (`kinds`) is one of `textTemplates`. It may name no `purposes`, `surveyLinks` or `reviewLinks`, and its producers no `recipient` or `replyTo`. |
| `outbox.recipient.phone` | A `text` column of the person's table that holds their mobile number, marked personal (`"rules": { "personal": true }`). Required when any kind is a text. An outbox whose every kind is a text may leave out `recipient.email`: a person known only by phone. |
| `outbox.recipient.fallback.phone` | The number on the row the fallback link points at, for a person not yet on file. Needs `recipient.phone` too. |
| `outbox.waiting` | Up to 16 text kinds a customer is waiting for right now ("your order is ready"). They may go outside the business's sending hours. Only a `service` text kind can be one. |
| `outbox.recipient.textPhone` | `{ "via": "<outbox column>", "column": "<text column>" }`: text kinds go to the number on the row `via` links (an order's `mobile`, the number the person typed with the order's box), instead of the person's own. Consent and the stop list are judged for that number. A row that holds none: the person's own number. Needs Adminium 0.3.76. |
| `outbox.columns.textReason` | A `text` column (40 characters or more) that Adminium fills, beside the sentence in `error`, with one code for each text row: `queued`, `waiting`, `sent`, `unknown`, `no-number`, `not-set-up` (no provider, no sender, or texts switched off), `no-consent`, `stopped`, `opted-out`, `unconfirmed-consent`, `daily-limit`, `sample`, `rehearsal`, and the other reasons a text is not sent. Read it instead of the sentence. Needs Adminium 0.3.76. |
| `outbox.settings.textName` | A `text` column of the settings table: the name automatic texts give the business by (the "not read" answer, a STOP's confirmation, a country's opt-out line), such as a neutral name for a clinic. Empty: the sender name set in Admin → Texts, else the business's name. The name the emails are signed with (`settings.name`) is never used in a text. Needs Adminium 0.3.76. |

Every text kind has a class in `classes`, `service` or `marketing`. A `service` text needs the
person's yes to service texts, a `marketing` one their yes to marketing texts. See
[Consent, STOP and the do-not-text list](/guides/texts/stop-and-consent/).

A row with a number and an empty address is a person who can be texted. A text kind on a row with no
number is skipped with "No mobile number on file". The language follows the outbox's own rules: the
row's or the person's `language`, else the install's.

An add-on's outbox sends email only: an add-on may not use `channels`, `waiting` or a phone.

### textReplies

`"on"` or `"off"`: whether staff read the texts customers send back to this app. Absent means `on`.

With `off`, a reply is not kept at all, and the sender gets one fixed answer: "This number is not
read. Contact us:" and the business's phone or e-mail, in the business's language, at most once in 30
days. Use it for an app whose customers may write what nobody should hold in a shared inbox, such as
a clinic's patients writing symptoms. It is where the switch starts: the owner can turn it either way
after the install, and their choice stands across updates. See
[Conversations and replies](/guides/texts/conversations/).

### Conversations for an app's roles

A customer's reply can say anything, so nobody but the Super Admin reads conversations until given
the right. An app's role can be given its own app's conversations:

```json
"roles": [{ "key": "front-desk", "name": "Front desk",
            "permissions": ["table:@guests:read", "texts:@:read", "texts:@:reply"] }]
```

| Grant | What it allows |
|---|---|
| `texts:@:read` | Read this app's conversations. |
| `texts:@:reply` | Read and answer them, and text the number on a record of this app the person can open. |

`@` is this install: a role reads its own install's conversations, never another install's of the
same app (from 0.3.84 a text, its conversation and the grant name the install, as
`texts:<key>~<slug>:read` for a later one). The grants need Adminium 0.3.76 or later. Every read and
answer is audited. An API key never reads or answers a conversation.

## Status pages

`statusPages` gives each row of a table a page that whoever holds the row's private link opens, with
no account ("is my bike ready?"). Adminium draws and serves it, for an app and an add-on alike. See
[A status page by private link](/guides/apps/status-pages/) for an example and for what staff do
with the links. It needs `"compatibility": { "minAdminiumVersion": "0.4.14" }`.

| Field | Meaning |
| --- | --- |
| `id` | The page's name in this manifest, kebab-case |
| `table` | The table one row of which a link opens. Not one that is private, read by the people it names, read-logged or special |
| `title` | The page's heading, one text a language |
| `steps.column` | The choice column that says how far the row is. `steps` may be left out where `lines.steps` says it |
| `steps.path` | One to ten steps in order: `in` (the values that mean this step), `label`, and `at` (a day or a moment column: when it was reached). From 0.4.16 a step that was passed and has no time in its `at` is left out: nobody reached it. One without `at` is ticked |
| `steps.stopped` | Up to six ways it ends otherwise, spelled the same: cancelled, not delivered |
| `show` | Up to 16 values: `column`, `label`, `to` (the end of a window that starts in `column`), and `personal: true` for a column that holds personal data |
| `lines` | Rows of a child table under it: `table`, `via` (its link to the page's table), and `show`, up to five columns. `steps`, spelled as the page's own on columns of that table, says how far each line is. At most 100 rows are drawn |
| `language` | The column that holds the reader's language |
| `answers` | Something sent that its reader says yes or no to, line by line. See [below](#answers) |
| `pay` | `table`, one of the app's [payable](#payments) tables, and `via`, its link to the page's table: what is due is shown, with a button to the pay page |
| `person` | The link to whose row it is. The page's link stops when the row becomes somebody else's |
| `until` | `after`: a day or moment column that may be empty. The link works until `days` days (1 to 365, 30 when left out) after it is filled, and never for more than a year from when it was made |

A manifest declares at most four. A secret, a code, a staff column, a file, a link to another row
and a `json` column are never shown. A column holding personal data without `personal: true` is
refused.

`outbox.statusLinks` names the kinds of message that carry the link: `{ "kind": "job_ready", "page":
"repair" }`, up to 96. The kind's template prints `{{status_link}}`, and no other template may. The
outbox needs a link to the page's table (`outbox.links`); where it has several, `link` names the
one. A kind sent as a text may carry it when the page has no `personal` entry. `"orWithout": true`
sends the message with `{{status_link}}` empty where strangers cannot reach the server, and its
`error` column says so beside `sent`; for any other reason, or in words that
[need the link](/guides/apps/status-pages/#a-message-that-may-go-without-its-link), it is not sent.

### Answers

`answers` on a status page asks the reader for a yes or a no to each line of something that was sent.
The guide [explains it with an example](/guides/apps/status-pages/#ask-for-an-answer).

| Field | Meaning |
| --- | --- |
| `table`, `via` | What was sent, and its link to the page's table or to the table of the page's `lines`. The link is never empty |
| `title` | The card's heading, one text a language |
| `state` | `column`, `open` (the states it waits for an answer in) and `to` (the state an answer moves it to). The table's [`states`](#states) allow the move, lock each of these states and lock the lines. Nothing else in the manifest may lead to `to` |
| `version` | A number or text column that says which version it is |
| `seal` | A text column with a `hashOf` [stamp](#stamps), made as the row enters an `open` state, over every column the page shows of it and of its lines, except the pictures |
| `validUntil` | A day (it still counts, on the business's clock) or a moment. Empty means no end |
| `while` | `column` and `in`: the states of the row it hangs from in which it is still answered |
| `show` | Up to six values above the lines, as in the page's own `show` |
| `lines` | `table`, `via`, `orderBy`; `title` and `note` (texts), `marks` (up to three choice columns), `pictures` (a file column that takes only pictures); `gross`, and `net` with `tax`; `choose.unless`: the lines that only say something. At most 60 are answered |
| `before` | An amount on the row it hangs from: what was agreed to earlier |
| `button` | `orderWork` or `acceptQuote`: which words the button that makes the contract carries |
| `say` | `call`, `question`, or both |
| `upTo` | An amount in a settings table: what a link may agree to under one row, all its answers together. Over it the page asks for a call. An empty setting means no limit |
| `terms` | A text in a settings table: the `https` address of the business's terms, linked above the button |
| `record` | `table`, `row` (its link to the row the answer hangs from), `of` (its link to what was answered, may be empty), and `lines` with `table`, `via` and `of` |

The record's two tables have these columns, by these names, and may have worked-out ones beside them.
No role, public entry, rule, import or seed may write them, and none of these columns has a rule that
fills it (a `formula`, a `copy`, a `stamp`). Where the app has [`people`](#people), its `copies` name
`name`, `question` and `sent_to`, so that they go when the person is erased.

| Record | Type |
| --- | --- |
| `kind` | enum: `answered`, `call`, `question` |
| `channel` | enum: `link`, `counter`, `phone`, `message` |
| `said_at` | moment |
| `version`, `seal` | as on what was answered; `seal` is a text of 64. Both may be empty |
| `net`, `tax`, `gross` | money or decimal, may be empty |
| `currency` | text of 3 or more, may be empty: what the amounts were in |
| `lines_yes`, `lines_no` | int, may be empty |
| `button` | text of 120 or more, may be empty: the very words that were pressed |
| `language` | text of 10 or more, may be empty |
| `question` | text of 500 or more, may be empty, marked `personal` |
| `sent_to` | text of 80 or more, may be empty, marked `personal`: the address the link was last sent to, most of it hidden |
| `copied_at`, `copied_by` | moment, and text of 36 or more, may be empty: who copied the link last before the answer |
| `noted_by`, `name` | texts of 36 and 120 or more, may be empty: which member of staff noted it, and whose word it was (`name` is marked `personal`) |
| `once` | text of 64, unique |

| Record line | Type |
| --- | --- |
| `chosen` | bool |
| `title` | text of 200 or more |
| `net`, `tax`, `gross` | money or decimal, may be empty |

## People

`people` says which of the app's tables hold people (or companies), and where. E-mail to contacts
reads it for an audience, a person's data (find, export, erase) for where a person is, and the
consent log for the column it keeps in step. One entry per table, up to eight:

```json
"people": [
  { "table": "contacts", "kind": "people", "email": "email", "name": "name",
    "company": "company_id", "language": "language", "firstName": "firstWordOfName",
    "consent": { "column": "may_email", "purpose": "newsletter" },
    "customer": "won_deals", "optOutMark": "opt_out_offered_at",
    "copies": [
      { "table": "quotes", "column": "sent_to_email", "holds": "email", "via": "sent_to_contact_id" },
      { "table": "sign_offs", "column": "signer_name", "holds": "name" }
    ] },
  { "table": "companies", "kind": "companies", "name": "name" }
]
```

| Field | Required | Rule |
|---|---|---|
| `table` | yes | One of the app's tables, declared once. |
| `kind` | yes | `people`, or `companies`. |
| `email` | for `people` | A `text` column: the address. From Adminium 0.3.76 a `people` entry may name `phone` instead. When the outbox's `recipient.table` is this table, it is `recipient.email`; when a [public entry](#public-access) on this table claims by an emailed code or link, it is that claim's `email`, unless `signIn` is. |
| `name` | no | A `text` column that names the person. Default: the table's `keyField`; a table with neither is refused, and so is a name that is the address column. A name kept in parts (`first_name`, `last_name`) is named by a [formula](#formulas) column that joins them. |
| `signIn` | no | On `people`: a second `text` column, for the address a person signs in with, where it is not the one their letters go to. A family shares one address for letters and one of them signs in with their own. `email` stays where every mail goes, and may then be written on several people's rows; the [public entry](#public-access)'s `claim.email` names `signIn` instead. Only the address a person signs in with opens anything: what is kept under it, in every app, is theirs. An address in `email` was only typed in, so it finds the row it stands on and nothing else. On the Privacy page an address that stands for several people names each of them, with their app, and you pick one; the others stay as they are. Keep the column unique, so a sign-in opens one row. Needs Adminium 0.4.17. |
| `phone` | no | A `text` column with the person's mobile number, marked personal: for [texts](#texts), the do-not-text list and an erasure by phone. A `people` entry that names it needs no `email`: a person may be known by their number alone. When the outbox's `recipient.table` is this table, it is `recipient.phone`. Needs Adminium 0.3.76. |
| `company` | no | A link (`fk`) to the company the person works for. It may not point at a table declared as `people`. |
| `language` | no | A `text` column of the table with the language the person is written to in. An app that keeps the language only on an order adds one, filled when the person is made (`identity.fill`); rows without one read the install's language. |
| `firstName` | no | `{ "column" }`, a `text` column, or `"firstWordOfName"`: what a mail's `{{first_name}}` reads. |
| `consent` | no | `{ "column", "purpose" }`: a `bool` column that mirrors one purpose of the consent log, `newsletter` or `surveys`. With none, the consent log alone holds consent. The two stay in step: a save that changes the column adds a row to the log in the same write (a staff member's tick in their name, a file brought in as an import, a rule or an API key as the system), and a change that starts in the log (an unsubscribe, "Record consent", a [public tick](#a-consent-tick)) writes the column and its stamps without a save, so no rule runs on it. "Delete my details" that empties the column first records the person's withdrawal. |
| `copies` | no | Up to 32 columns on **other** tables that hold a copy of the person's address, name or phone number: `{ "table", "column", "holds": "email" \| "name" \| "phone", "via"? }`. `column` is `text`; `via`, when there is one, is that table's link (`fk`) back to this table. A copy is found and exported with the person and blanked when they are erased, except on a table [kept by law](#kept-by-law). A row is the person's when one of their copies on it links to them, holds their address, or holds one of their phone numbers (the phone columns of their own rows, a leading 0 or a country code aside); on a row theirs by a link or the address, every copy of theirs on it with no link goes too, and, when no copy links to somebody else, every column of the row marked `personal`. A row found by a phone number alone loses that number and nothing else, since a number may be shared. Needs Adminium 0.3.39 for a phone copy with no link, and for the personal columns. A copy may sit on a table of an add-on the app [requires](#add-ons): `{ "addOn", "table", "column", "holds", "via" }`, where `via` is the app's own link into that table as `"table.column"` (`"order_lines.design_id"`), on a table that reaches the person: this table, one of the entry's own copy tables, or a table with a link (`fk`) to one of those (a line to its order). The add-on's rows that the person's rows name through it are theirs: the copy is found, exported and blanked with them, and nothing else of such a row. Needs Adminium 0.3.43. A copy may also hold other details of theirs (`"holds": "details"`), in a `text` or a `json` column (the words of a design they made, `{"line1": "Mum & Dad 1985"}`): it finds nobody, and goes with a row that is theirs. A `json` column holds only details; its value is downloaded as it is held, on every engine, and erased to `null`, or to an empty `{}` or `[]` where the column may not be empty. Needs Adminium 0.3.43. A copy on an add-on's table may reach rows one or two links further into the add-on with `"from"`: the copy table's own links (`fk`), followed back to the table the app's `via` names. A design's versions are the person's because their design is (`{ "addOn": "customiser", "table": "design_versions", "column": "values", "holds": "details", "via": "order_lines.design_id", "from": ["design_id"] }`), and a version's files because their version is (`"table": "version_files", "column": "file", "from": ["version_id", "design_id"]`). Links that do not lead there find nothing. A copy column that holds files (`rules.file`), on any table, is emptied and the files it named are deleted with the person. Needs Adminium 0.3.44. A file such a column held before and let go (a proof made again: the one it replaced, in the bin) goes too, when the audit log shows it in that column; a file attached to the row and removed, never in a column, and a file the column names that another row or the Files library holds, stay. Needs Adminium 0.3.50. A copy declared `"evenIfKept": true` is erased with the person even on a table [kept by law](#kept-by-law): a detail the record does not need (a phone number kept for the carrier); the rest of the kept row stays. Needs Adminium 0.3.74. On a table of the app's own, `via` may be a chain of two or three links instead of one, read in order: the copy table's link to its parent row, then that row's link onward, the last to this table. `"via": ["order_id", "customer_id"]` makes an order line the person's because its order is; `["return_id", "order_id", "customer_id"]` reaches a return's line through the return and its order. Each is a link (`fk`) of the table the one before points at; a table is passed once, and this table only at the end. A row is theirs when its chain leads to one of their rows: a parent link that is empty (a guest's order, a line with no order) or that names somebody else's row finds nothing. Such a row names nobody by itself, so only the chained copies on it go, never its other columns, those marked `personal` included. The search, the download, the erasure's preview and the erasure read the chain alike; a row removed while its parent was theirs loses the copy in the removed-row history too, and "delete my details" reaches it as it reaches a copy with a link of its own. Needs Adminium 0.3.83. `{ "posting" }` names one of the app's [postings](#postings) instead of a column: see [below](#people-handed-to-an-add-on). Needs Adminium 0.4.17. |
| `customer` | no | A `bool` or number column that says the person is a customer (a count of won deals): "existing customers" counts them. |
| `optOutMark` | no | A `timestamptz` column that is a strict [stamp](#stamps) (`"strict": true`). Declaring it says the app's staff screens show the line "you can say no to our mail" where they take the address. Only a signed-in staff member's save on such a screen sets it (or a carry, below); never a public page, an import, a rule, an add-on, an API key or sample data. Only marked rows may be mailed as existing customers. The screen says it showed the line with `"optOut": { "shown": true }` beside the row's values (the [data API](/reference/rest-api/)'s create or change): the mark is set to now on a create, or on a change of the address, when the row has an address. The stamp's own `on` is never fired; write `{ "set": "now", "on": { "columns": ["email"] }, "strict": true }`. `{ "column", "carryFrom": { "table", "column" } }` also names the mark of the row a person is made from (a claimed enquiry's, itself a strict stamp on another table): the save that makes them sends `"optOut": { "from": "<that row's key>" }`, and the mark comes with them when that row's address is theirs. |
| `carry` | no | Up to 4 things an app update carries over once: `{ "stopList": { "column" } }` puts the address of every row whose column holds a value on the do-not-email list (an old "unsubscribed" mark); `{ "consent": { "from", "via", "column", "latest" } }` writes each person's newest answer on a linked table (`via` links it to this table, `column` is its `bool`, `latest` a date, moment or number that orders the answers) into the `consent` column, as a yes with no record that the first send's review asks about (an answer with no `latest`, an order never confirmed, is none; a person the consent log already holds an answer from keeps it; a person with no address is left alone). It runs on the update that brings it. A carried column is declared in the same manifest: keep it one more release, and drop it in the next. A second update adds nothing. |

`consent`, `customer`, `optOutMark` and `carry` are read to mail the table's people, so an entry
with no `email` names none of them. The `consent` column is not the outbox's `recipient.optIn`:
that is a switch for service mail (a reminder), and the two may differ. A [part](#parts) left out takes its tables' entries and the copies
kept on them with it. Needs Adminium 0.3.38.

### People handed to an add-on

A [posting](#postings) may hand a person over: an order becomes a stop on a van's round, and the
add-on's row then holds the customer's name and address. Two lines say so, one on each side.

The app names the posting among the copies of the person:

```json
"people": [{ "table": "customers", "kind": "people", "email": "email", "name": "name",
  "copies": [
    { "table": "orders", "column": "email", "holds": "email", "via": "customer_id" },
    { "posting": "van" }
  ] }]
```

The add-on says, on the [action](#ledgers), which of its rows hold them:

```json
"holdsPeople": {
  "stops": ["name", "email", "phone", "line1", "postcode", "town", "note"],
  "handovers": ["to_name", "left_where"],
  "tries": [],
  "proofs": "delete"
}
```

- The posting's table is this entry's table, one of its copy tables, or a table that links (`fk`) to
  one of those. `"table"` is added only when two tables have a posting of that id.
- Adminium finds the add-on's rows by the receipts of the person's own rows, of every round, and
  from there by the add-on's own links. Among the rows this posting made, it also finds those that
  hold the person's address, or name the person's row (`"<name>_table"`, `"<name>_row"`), so a copy is
  found when the order behind it was deleted. A stop typed in by hand is not found this way: whoever
  keeps the add-on's rows empties that one.
- Somebody else may be on the row: Ben's order with Lea's address on it. Then only what came from
  her columns, or holds her address, is Lea's. Ben's name, door and photos stay, and Lea's download
  holds none of them. Where the order is gone and the name on the row is not hers, an erasure empties
  the row, and a download holds only what is surely hers.
- An add-on may put a second customer's order into a row it already has. The row is found for both,
  and let go of with the last of its orders. While the other order is there, an erasure takes only the
  person's own name, address and number off the row, and the door stays for the other delivery. What
  else the add-on wrote on it about them, in words of its own, stays until the last order goes, so a
  row for each is better.
- A search and a download hold those rows; an erasure empties the columns and leaves the rest of the
  row, or deletes the row where the table says `"delete"`. It does so while the add-on is switched
  off for the app too, and when the law keeps the app's own row.
- A listed table is one the action adds rows to, or links to a listed table that is reached. One
  with nothing of the person on it is listed with no column (`[]`) when another is reached through it.
- A column is one an erasure can empty: never a key, a link, the row's state or a worked-out value;
  a date is nullable. A column of a listed table that is marked `personal` has to be listed.
- A table that says `"delete"` is one nothing links to and nothing adds up.
- A table with [`holders`](/guides/add-ons-with-tables/#rows-a-person-holds) says itself who is on its rows, and when they may lose them. It is
  listed here with no column, as the way to what links to it, or not at all: so each row is found once.
- When the app's row is gone, by its [record class](#what-an-app-keeps-and-for-how-long) or because somebody deleted it,
  what the add-on lists goes by the period of a class of that table whose rows are deleted
  (`"then": "delete"` or `"bundle"`), counted from the day the row was last handed over. Nothing is
  announced beforehand: the audit log says how many went (`copiesAtAddOns`). While the app's row is
  there, the add-on's stays as it is, and so does a row that is linked to one that goes but was made
  of an order that is still there.
- While somebody is on hold, such a row goes only when it is certainly somebody else's. The person is
  looked for by the key of their row, by their address and their number, and by whom the deleted row
  had named, as the audit log and the removed-row history kept it. A row nobody can place stays until
  the hold is lifted: **Record keeping** says how many there are and in which tables, and never whose.

An app whose posting carries people is not installed, connected or updated together with an add-on
whose action says nothing of them (`PEOPLE_NOT_REACHED`): erasing somebody would leave their details
there. The add-on is updated first. One that is switched off doesn't hold up the app's update, since
nothing is handed to it; switching it on again is refused until it is updated.

Three limits. A copy left in an add-on from the time it said nothing of them is not found later: once
the add-on is updated, an erasure reaches the people removed from then on, and what stayed of somebody
removed before is emptied by hand. "Delete my details" on the app's own pages reaches the add-on's rows where the entry
says `"forget": { "copies": true }`, by the receipts of the rows linked to the person. Without it the app
keeps its copies and so does the add-on. And an add-on that was removed with its tables kept is not
reached until it is installed again.

The owner can switch campaigns off for a table, or name another column for the address or the
name, on the table's e-mail sheet. That is the owner's word and stays theirs across updates.

## Staff accounts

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
| `identity` | yes | A [staff column](#whose-a-row-is) of `table` that is unique and nullable (a person has no account until they are invited), and that the table's `belongs` marks as who the row is about: `{ "column": "user_id", "identity": true }`. |
| `address` | no | A `text` column of `table`: the address an invitation is sent to. |
| `start` | no | `{ "table", "via", "column" }`: where the person's first day is kept. `column` is a `date` column of `table`, and `via` its link (`fk`) to the person's table. |
| `zone` | no | `{ "via", "table", "column" }`: where the person's time zone is kept. `via` is the person's link (`fk`) to `table`, and `column` a `text` column there holding a zone name (`Europe/Berlin`). Without it, or with an empty one, the company's zone is used. |

Two words on a [role](#roles) go with it, and each needs the block:

- `"invitedByApp": "before-start"` or `"from-start"`: the role an invitation gives, before the
  person's first day (counted in their zone) or from it. One role must say `from-start`, and each
  value is on one role at most. The invitation takes no role from the person who sends it.
- `"followsFrom": { "table", "column", "while"? }`: the role is held by whoever a staff column of
  that table names, and by nobody else (a team's manager). `while` (`{ "column", "in" }` or
  `{ "column", "isNull" }`) counts only the rows where another column holds some values. A
  column that is a [copy](#copies-that-follow) must say `"clearsWithLink": true`, so the role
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

## What an app keeps, and for how long

`recordClasses` groups the app's tables into classes, each kept for one period and then dealt
with one way: a person's documents kept two years from the day they left, then deleted. The owner
may change a class's period on the install; how it ends stays the app's.

```json
"recordClasses": [
  { "key": "personnel-file",
    "label": { "en-US": "Personnel file" },
    "tables": ["employee_documents", "employee_notes"],
    "person": { "employee_documents": "employee_id", "employee_notes": "employee_id" },
    "keep": { "n": 2, "unit": "years", "from": ["employee_id", "left_on"] },
    "then": "delete" },
  { "key": "payroll",
    "label": { "en-US": "Payroll" },
    "tables": ["pay_lines"],
    "person": { "pay_lines": "employee_id" },
    "keep": { "n": 10, "unit": "years", "from": ["paid_on"] },
    "then": "empty", "empties": ["note"], "law": "tax" }
]
```

| Field | Required | Rule |
|---|---|---|
| `key` | yes | kebab-case, at most 60 characters, once per app. |
| `label` | yes | A keyed label: the class's name on the owner's screens. |
| `what` | no | A keyed label: what the class holds, in a sentence. |
| `tables` | yes | 1–24 of the app's tables. A table is in one class at most. |
| `person` | no | For each of `tables`, the column linking a row to its person, so a hold on somebody keeps their rows. Left out: the class's rows belong to no person (below). |
| `keep` | yes | `{ "n", "unit", "from", "while"? }`: `n` (1–1200) `days`, `months` or `years` from `from`, a path of 1–4 steps read from a row: links (`fk`), and last a `date` or `timestamptz` column. A row whose date is empty is never due. |
| `then` | yes | `delete` (the row goes), `empty` (the `empties` columns are blanked and the row stays) or `bundle` (the class is one unit, judged from its first table, such as a leave year and what was counted in it, and removed whole). |
| `empties` | for `empty` | 1–64 columns to blank, each allowing no value on every table of the class. Only with `"then": "empty"`. |
| `law` | no | `tax`, `health`, `contract`, `safety` or `working-time` (since 0.4.17): the law keeps these rows, so an erasure leaves them until the period ends. See [Kept by law](#kept-by-law). |

A `delete` or `empty` class is swept table by table, so `from` must lead to a date from each of its
tables. Needs Adminium 0.3.80.

### When something still points at a row

A row that is due may still be named by another. From Adminium 0.4.14, a `delete` class deals with
it like this, and one row that stays never stops the others. The rule is that a kept record is kept
whole: a link is emptied only where nobody promised to keep the record that holds it, or where that
record is kept for no longer than the row it names.

| What points at the row | What happens |
|---|---|
| A link that may be empty (`nullable`): a note, a table the owner made | The link is emptied and the row goes. The record that held the link stays. Nobody is e-mailed, no rule runs and no history line is written because of it; the audit log says how many links of which tables were emptied. |
| A row of the same class | Its link is never emptied, or an answer would stand there as a question. It goes first, whatever order `tables` lists. If it is not due yet, or its person is on hold, the row waits for it. Rows that name each other go together, once all of them are due. If it has no date at all, it never goes: so the row stays for ever, and is shown and told like the ones below. |
| A row of a table with [`keep.law`](#kept-by-law), or of a class with `law` or `while` | Its link is never emptied: a payment says what it was for as long as the payment is there. The row stays with it, as in the two lines below. |
| An e-mail in the app's own outbox, whether it was sent or waits | Its link is emptied, however long the app keeps the outbox. The e-mail keeps its words; one that was still waiting is skipped. Only one to somebody on hold keeps its link. |
| A row of another class that is kept longer than this one | Its link is not emptied either. The row waits until that one has gone in its own time. |
| A link that can't be empty, or is not emptied, from a table of another class that deletes | The row waits until that one has gone in its own time. **Privacy → Records** shows how many rows wait and for which records. Nobody is told. |
| A link that can't be empty, or is not emptied, from a table in no class, or in one that only empties | The row stays, for ever as things are. **Privacy → Records** shows how many stay and which records need them, and everybody who may change the period gets one notice. |
| A link a record class follows in `from`, or names in `person` | It is never emptied, or its own row would never be due. The row waits until that one is gone. |
| Any link of a row that is somebody's on hold | It is left as it is until the hold is lifted, also in a table no class names, and the row it points at stays as long. |

So list a row's own lines in the same class: an order with its `order_lines`, a conversation with its
messages. Left out, they keep the order for good. Before 0.4.14 the first row something pointed at
stopped its whole class, every night.

A total ([`rollup`](#column-rules)) that counted the rows is added up again as they go, and the totals
above it. A total in a record that is kept for longer than its rows stays as it was, as does one in a
row of somebody on hold: an invoice goes on saying what it came to. Where such a total must go on
matching its rows, keep the rows as long as the record.

A record in no class at all is kept for ever and has no period to compare, so its totals **are** added
up again. A customer's balance that adds up old movements changes when those movements go. Where it
must not, leave the movements out of every class, or keep them as long as the balance is needed.

A row's files go to the bin with it, as those of any deleted row do, and a file goes when a class
empties the column that names it. Files whose rows were deleted by an earlier version are counted on
**Privacy → Records**; nothing deletes them by itself.

### What waits a week

Rows of a `delete`, `empty` or `bundle` class go in the night after their period ends, day by day and
without a word, once the class and its period have stood for a week. Everything else that is due is
said first and goes seven days later:

- everything the first week after an app is installed, or after a class or its period is changed;
- rows that should have gone before: an earlier version could not delete them, a file of old rows was
  read in, or what kept them is gone;
- in a class with [`while`](#rows-kept-while-something-holds-their-person), rows that all fall due in
  one night, if they are more than five and more than a tenth of the class.

A period that was changed and changed back counts as changed, also within a day.

**Privacy → Records** shows how many rows of which tables go on which day, the audit log has a line
(`privacy.records.counted`), and whoever may change the period gets a notice, but not for five rows or
fewer unless the class or its period is new. Until that day they can keep the rows longer or place a
hold. The day never moves, and only the rows that were said go on it. Rows that turn up meanwhile are
said next, once that day has come: at most one notice a week for each class. A night that failed or did
not run changes nothing: what was said still goes, and so does what fell due in the last seven days.

A class with `law` is never kept for less than its own `keep`: the page takes no shorter period.

### What the nightly deletion costs

Rows go a few at a time, with a pause after each few, so the server goes on answering. A night deletes
for an hour at most, and the next one goes on where it stopped. Of a class too large for one night,
each night says the part it found, still at most once a week. For each row the database looks up
what points at it, so the first night makes an index on each link to a table of a class where there is
none, on the tables Adminium made for the app. PostgreSQL makes it while others go on writing. SQLite
answers nobody for about a tenth of a second for each hundred thousand rows, and on a table with more
than 300,000 rows it makes none, and rows that table points at go more slowly. MySQL has these
indexes already.

### Rows kept while something holds their person

Staff's notes about a member may hold what nobody should keep once the member has left, and no column says when that was:
a membership ended, a pack ran out, a last class was attended. `while` lists what holds a person. Their rows stay as long as one of
them does, and go `n` after the last of it ended.

```json
{ "key": "notes",
  "label": { "en-US": "Notes about members" },
  "tables": ["notes"],
  "person": { "notes": "person_id" },
  "keep": { "n": 30, "unit": "days", "from": ["created_at"],
    "while": [
      { "table": "memberships", "person": "person_id",
        "open": { "column": "status", "in": ["pending", "active", "past_due", "paused", "ending"] }, "ended": "ended_at" },
      { "table": "order_lines", "person": "for_person_id",
        "until": { "via": "order_id", "from": "paid_at", "days": "valid_days" } },
      { "table": "bookings", "person": "person_id", "until": "starts_at",
        "open": { "column": "state", "in": ["booked", "attended"] } } ] },
  "then": "delete" }
```

Each entry reads as one of [`health.kept.by`](#health-questions). The period runs from the end of the last of them, or from `from` if
that is later: a row is never younger than the period when it goes. Somebody who comes back holds their rows again. It is asked every night, on the business's calendar. A row that names nobody
stays, and so does a row of somebody on hold (**Privacy → Records**).

- **Nothing goes on a guess.** Rows about somebody none of these ever held stay: their membership may only not be brought in yet. So do rows about
  somebody one of these stopped holding on no day it says. An app that adds its `ended` column in an update fills it for the rows that ended before, or their
  people's rows are never deleted. Rows about people who never had anything are for somebody to delete by hand.
- **Said first, deleted a week later**, as in [What waits a week](#what-waits-a-week). A row's day is the day the last of them ended, or its own
  if that is later. So a membership that ended thirty days ago lets the notes go that night, and one a script or an imported file ended on a day long
  past is said first, and can be put right. When more than a tenth of the class, and more than five rows, would go in one night, they are said first
  too: a script that ended everybody's membership by mistake looks like that thirty days later.
- **No copy is left.** There is no undo and no removed row's history, and the row's values are taken out of the audit log. The log still
  says who changed which row and when, and one line says how many rows went, never whose. A row somebody deletes by hand before then
  leaves its values in the log for the log's own time, so mark such a column [`personal`](#column-rules): the log never holds it.
- **What cannot be read deletes nothing.** A source that is not there any more fails the class for that night, and **Privacy → Records**
  says so.
- **The owner may change the period**, to a week at least.

A list that leaves something out deletes too soon, so the check refuses what it can know:

| Refused | Why |
|---|---|
| Less than 7 days | A membership that lapses over a weekend is paid on Monday. |
| The app's [memberships](/guides/memberships/) left out of `while`, or one of their running states left out of `in` | Somebody who is still a member would count as gone. |
| A value the column does not have, a table of other people, or the class's own table in `while` | A slip in a word would leave nobody held. |
| `law`, or a table with `keep` | What the law keeps is kept for the law's time. |
| A `money` column, a number without gaps, legal texts, a file | The books, or bytes that would outlive the row. |
| A table that payments, memberships, documents, a posting or any other rule names, that another table links to, or that a total is worked out from | Its rows count for something else. |

Needs Adminium 0.4.9 (the word `recordClasses.while`).

### Rows that belong to no person

A class without `person` keeps rows that are nobody's: a class's recordings, removed on their day.
They are swept as any class's, and no hold keeps them, since a hold is placed on a person. Such a
class neither bundles (`then: "bundle"` is a person's year) nor names a `law`.

```json
{ "key": "recordings",
  "label": { "en-US": "Recorded live classes" },
  "tables": ["recordings"],
  "keep": { "n": 1, "unit": "days", "from": ["remove_on"] },
  "then": "delete" }
```

Needs Adminium 0.4.0-rc.17 (the word `recordClasses.noPerson`); an earlier Adminium refuses a class
with no `person`.

## Health questions

`health` lets an app ask its people about their health, through a forms add-on that keeps the answers in a
[special](#special-data) table of its own. See
[Health questions and other special data](/guides/apps/health-questions/). Needs Adminium 0.4.9.

```json
"health": {
  "addOn": "forms",
  "consents": {
    "table": "health_consents", "person": "person_id", "answer": "answer_id",
    "version": "consent_version", "givenBy": "given_by_id", "confirmedAt": "confirmed_at" },
  "page": "/me/about-you",
  "age": { "born": "born_on", "own": { "table": "settings", "column": "consent_age" }, "alone": 18 },
  "kept": {
    "by": [
      { "table": "memberships", "person": "person_id",
        "open": { "column": "status", "in": ["active", "paused"] }, "ended": "ended_at" },
      { "table": "order_lines", "person": "person_id",
        "until": { "via": "order_id", "from": "paid_at", "days": "valid_days" } },
      { "table": "bookings", "person": "person_id", "until": "starts_at",
        "open": { "column": "state", "in": ["booked", "attended"] } } ],
    "days": 30, "months": 12 }
}
```

| Field | Rule |
|---|---|
| `addOn` | The forms add-on, named in `addOns.requires` or `addOns.suggests`. |
| `consents` | One of the app's tables, `special` with `subject` the same as `person`. `person`: a unique link to the people who sign in. `answer`: a nullable text column with `rules.addOnLink` to the add-on's table of answers, which roles reach the answers through (`host`). `version`: int. `givenBy`: a nullable link to the same people, the guardian who answered. `confirmedAt`: `timestamptz`. Any other column is nullable or has a default: Adminium alone makes and removes the rows. |
| `page` | Optional. The path on the app's customer side where a person sees their answers, such as `/me/about-you`: no query, no fragment. It is in the reminder's link, so a path that says `health` is refused. The [reminder](/guides/apps/health-questions/#the-reminder) leads there; without it, to the first page. |
| `age.born` | A `date` column of the people. |
| `age.own` | From which age a person has a say: 0–18, or an int column of the app's settings row. An empty setting counts as `alone`. |
| `age.alone` | From which age they decide alone: 13–21. |
| `kept.by` | 1–8 sources that hold somebody's answers. A row holds them while `open` says so, and stopped at `ended` (`timestamptz`). Or it holds them up to and including `until`: a `date`, the day of a `timestamptz`, or `{ "via", "from", "days" }`, so many days (a number, or an int column of the row) on from a moment of the row, or of the row its link `via` points at; an empty moment holds nothing. `open` beside `until` counts only the rows in those states. |
| `kept.days` | Days (1–90) after the last of them ended that the answers are deleted; with none, after they were given or last confirmed. Also how long answers wait for a second yes. |
| `kept.months` | Months (1–12) after they were last confirmed that the answers are deleted. |

A guardian answers through the links the key's [`guardians`](/guides/apps/school-people/) names. An app whose
key names none takes no answers for anybody under `alone`.

**The add-on's side.** A forms add-on names the table in its block, `"addOn": { "forms": { …, "health":
"health_answers" } }`, and lets its forms table's `kind` hold `health`. The table is
`"special": { "subject": "person_key" }`, with `"unique": [["app", "person_table", "person_key"]]` and
these columns, which Adminium alone writes:

| Column | Type |
|---|---|
| `form_id` | link to the forms |
| `app` | text, 80 |
| `person_table`, `person_key` | text, 64 and 200 |
| `given_by` | text, 200, nullable: the guardian's key |
| `language` | text, 10 |
| `asked`, `values` | json: the questions as they were asked, and the answers |
| `consent_wording`, `consent_version` | text, 2000, and int |
| `given_at` | timestamptz |
| `agreed_at`, `confirmed_at`, `reminded_at` | timestamptz, nullable |

## A row issued when another moves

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
| `when` | yes | `{ "table", "column", "to" }`: the watched table, its column, and 1–8 values. Heard from every door that saves, a [total worked out after the save](#formulas) (`announce`) included, and a row made already holding one. A column a total moves (a rollup, its balance, or a formula over one) is heard only as a formula over the total marked `"announce": true`: any other is refused, since nothing would ever be told of its move. An undo and a person's forgetting are never heard. |
| `where` | no | 1–4 `{ "column", "in" }`: more that must hold, a column of the watched row or `<link column>.<column>` of the row a link names, each a value among 1–8. Judged again when the row is made. |
| `make` | yes | The table a row is made in, another than the watched one. |
| `link` | yes, but with `per` | The made table's link (`fk`) to the watched table: it names the row each one is issued for. A watched row that one already names makes none. Adminium writes it. With `per`, it names the watched row that made the row first. |
| `per` | no | 1–4 columns of the made row, each given by `values`: one row per distinct value of them, in place of one per watched row. A member's course in a month (`["person_id", "course_id", "month"]`) is made by the first lesson completed and found again by the next. The made table keeps exactly these columns unique (a `unique` set), so two first rows at once make one. A key with an empty part makes none. Needs Adminium 0.4.1 (the word `issues.per`). |
| `values` | yes | Up to 16 columns of the made row: `{ "from": "<column>" }` or `{ "from": "<link column>.<column>" }`; `{ "today": true }`, the day on the business's calendar, in a date column; with `"months"`, so many whole months on (31 January and a month is 28 February), read from a whole-number column, and empty when that is empty (the column must allow no value); `{ "monthOf": "<column>" }`, the first day of the month a date or moment of the watched row falls in on the business's calendar, in a date column (Adminium 0.4.1, the word `issues.monthOf`). |

The made table's own rules do the rest, as on any save: its [code](#column-rules) (`rules.code`), its
[stamps](#stamps). The new row is announced as any is: the audit row, the app's emails on it (an
outbox producer `onCreate` of the made table), live screens and rules. A row its own table refuses
(a required column the values left empty) is logged and not tried again. A condition that needs
an OR (a course that needs a passed check, or none) is the app's own formula on the watched row,
which `when` then watches. Needs Adminium 0.4.0-rc.17 (the word `issues`).

## Legal texts

`legal` names the legal texts an app's customer side shows, so Adminium keeps them for each install
of the app. The owner writes them in **Admin → Legal texts** and publishes them as numbered
versions; the app reads the newest one from the public API. Needs Adminium 0.3.86. See
[Legal texts](/guides/legal-texts/) for what the owner sees.

```json
"legal": {
  "kinds": ["legal_notice", "privacy", "terms", "withdrawal_info"],
  "whenEu": ["withdrawal_info"],
  "eu": { "table": "settings", "column": "eu_on" },
  "identity": { "table": "settings", "name": "shop_name", "address": ["street", "city"], "email": "shop_email",
                "taxNumber": "tax_number", "vatId": "vat_id" }
}
```

| Field | Required | Rule |
|---|---|---|
| `kinds` | yes | 1–5 of `legal_notice`, `privacy`, `terms`, `withdrawal_info` and `accessibility` (the accessibility statement the EU Accessibility Act asks of a business selling online; Adminium 0.4.0-rc.16, `legal.accessibility`), each once: the texts the app shows. Each is needed: while one is empty, the owner is told so. Nothing is ever paused. |
| `whenEu` | no | Some of `kinds`, needed only while the app sells to consumers in the EU. Needs `eu`. |
| `eu` | with `whenEu` | `{ "table", "column" }`: a `bool` or `int` column of the app's one-row settings table that says the app sells to consumers in the EU. While it can't be read, or holds neither yes nor no, the `whenEu` texts count as needed, except in a column with a `formula` rule (Adminium 0.3.87 or later): there an empty value is the formula's no. The legal kit's `eu_on` is such a column: 1 while there is no country set, the country is in the EU or the owner says yes, empty otherwise. |
| `identity` | no | `{ "table", "name", "address"?, "email"?, "phone"?, "taxNumber"?, "vatId"? }`: the `text` or `enum` columns of the settings table that hold the business's name, its address (1–6 columns, one per line, in order), its e-mail and its phone. `taxNumber` and `vatId` (Adminium 0.4.34, `legal.identity.numbers`) are the two numbers the app's invoices name their seller by: see **On its documents** below. |
| `import` | no | Where an earlier version of the app kept its texts, copied in once. See [Texts kept before 0.3.86](#texts-kept-before-0386). |

What Adminium does with it:

- **Each install its own.** Every install of the app keeps its own texts, its own version numbers
  and its own business. A new install starts empty: it never shows another business's texts.
- **The server's set.** The server keeps a legal notice and a privacy notice of its own. An install
  shows one of them only while its owner has switched "Use this server's texts" on for that kind.
  Terms and withdrawal information are always the install's own.
- **One number per install.** A version holds every text the install shows, so an order names one
  number. A published version is never changed or deleted, and uninstalling the app keeps its
  versions (no page shows them any more).
- **The business.** The name, address, e-mail and phone the owner writes in Admin come first. While
  the owner has written none, the columns `identity` names are read live from the install's own
  settings. Never another install's business, and never the server's.
- **On its documents.** An invoice add-on prints the name, the address and the numbers typed in its
  own settings. What nobody typed there comes from the business: its name and address as above, its
  VAT ID from Admin or the column `vatId` names, its tax number from the column `taxNumber` names.
  A number typed for the add-on stands alone, so an invoice never names two businesses' numbers.
  The VAT ID is part of the business everybody reads (an EU legal notice has to say it). The tax
  number is printed on documents only, and no public read answers it.
- **Open on every surface.** `GET /public/legal` answers the install's newest published version,
  its texts by kind and its business, on every [customer surface](/guides/apps/building-a-side/#which-customer-surface-it-is)
  of the install: one that is closed, one for signed-in customers only, one switched off.
  `GET /public/legal/versions/{number}` answers an older one (404 for a number never published).
  Neither ever answers a draft. A surface that is switched off still serves the app's screens and
  its config, so the app can draw its legal pages there.

```json
{ "data": {
    "version": 4,
    "publishedAt": "2026-12-02T09:30:00.000Z",
    "texts": { "legal_notice": { "body": "## Who we are\n…", "source": "server" },
               "terms": { "body": "…", "source": "own" } },
    "identity": { "name": "Brindle Yarns GmbH", "address": "Lindenstr. 4\n10969 Berlin", "email": "hello@example.com" } } }
```

`source` says whose text it is: `own`, or `server` for a text the install takes from the server.
`version` is null while nothing is published. The texts are written in a small Markdown (headings,
paragraphs, lists, links); draw them as text, never as HTML. `parse` in
[`@adminiumjs/legal-kit`](/guides/legal-texts/#the-legal-kit) reads them.

Before the order, a checkout also says how the contract is made: its steps, whether the text is kept
and where the customer finds it, how to correct an entry, the languages and the codes of conduct
(§ 312i(1) Nr. 2 BGB, Art. 246c EGBGB). That block is no legal text the owner writes: the legal
kit's `contractSteps(kind, locale, facts)` words it from the app's facts (see
[Say how the contract is made](/guides/legal-texts/#say-how-the-contract-is-made)).

An app's role may hold `legal:@:edit` to write and publish its own install's texts and business
(see [Roles](#roles)). An order keeps the version its customer was shown with the
[`legalVersion`](#column-rules) column rule, and its e-mails print that version with
`{{order.legal.terms}}` (see [emailTemplates](#emailtemplates)).

### Texts kept before 0.3.86

An app that kept its legal texts itself names where in `import`, and the install or update that
brings it copies them into Adminium once. Two sources are read:

```json
"import": { "settings": { "table": "settings",
                          "columns": { "terms": "terms", "privacy": "privacy", "withdrawal_info": "withdrawal_info" } },
            "identity": { "table": "settings", "name": "shop_name", "email": "shop_email" } }
```

```json
"import": { "versions": { "table": "legal_versions", "number": "number", "publishedAt": "published_at",
                          "publishedBy": "published_by",
                          "columns": { "terms": "terms", "withdrawal_info": "withdrawal_info" } } }
```

| Field | Rule |
|---|---|
| `settings` | `{ "table", "columns" }`: columns of the settings row, by kind (`text` columns, each a kind of `kinds`). They become version 1. |
| `versions` | `{ "table", "number", "publishedAt", "publishedBy"?, "columns" }`: a table of numbered versions. `number` is an `int` or `bigint` column, `publishedAt` a `timestamptz` or `date` one, `publishedBy` a `text` or `enum` one. Each version is copied with its own number, date and publisher, so the record of what an old order was shown stays what it was. |
| `identity` | The same shape as `legal.identity`: the business named by columns the earlier version kept, copied into Admin while Admin names none. |

The copy runs once per install (Adminium remembers it), skips empty texts and can run again without
making anything twice. It never stops an install or an update: a failure is logged, shown in Admin
and tried again on the next update. If the owner already published texts in Admin, the earlier
texts become drafts instead, and only for kinds the owner has no draft of.

The copy runs after the update writes the starting rows (`seeds`) of the tables it brings, so a
table of versions that arrives with the same update is read with its rows. A copy that found
nothing (the table empty, the settings texts blank) runs again on the next update while the
install has no version in Adminium. From Adminium 0.3.87: before, the copy ran before the starting
rows and a copy that found nothing was never tried again.

## Books

`books` says which rows of an app are sales and which are money, for a business that keeps its books in another
service. Adminium reads the columns the app names, adds up each day and sends the day there as **one entry**. The app
names columns and nothing else: which account and which tax code a line goes to is matched by the business, and nothing
is sent before the owner switches it on. In an app folder it is its own part, `books.json`. Needs Adminium 0.4.22 (the
word `books`).

An app whose invoices are built on an add-on's shape says nothing for them: [the shape does](#books-in-a-shape). One that
keeps them in tables of its own can say what they are in [`invoices`](#an-apps-own-invoices).

```json
"books": {
  "takings": [
    { "id": "orders", "table": "orders", "number": "number",
      "sold": { "when": { "column": "status", "in": ["shipped"] }, "at": "shipped_at" },
      "kept": ["no_show"],
      "none": ["paying", "cancelled"],
      "total": "total",
      "parts": [
        { "as": "sales", "net": "goods_net", "tax": "goods_tax", "rate": "tax_rate" },
        { "as": "delivery", "amount": "shipping", "tax": "none" },
        { "as": "cards", "amount": "gift_cards" }
      ],
      "paid": { "column": "paid", "refunds": "taken-off" },
      "refunds": { "at": "made_at", "way": "method" } }
  ],
  "drawers": [ { "table": "shifts", "amount": "cash_over", "at": "closed_at" } ]
}
```

| Field | Rule |
|---|---|
| `takings` | 1 to 8 entries, one for each table of orders, tickets or purchases. The table is one of the app's payables, and its payments are rows (`payments.payables`): a day is proved by them. |
| `id`, `number` | A kebab-case id, and the column with the number people call the order by. |
| `sold` | `when`: the states in which it is sold. `at`: the moment that dates the sale, or `"paid"` for the payment that filled it. |
| `kept` | States without a sale in which money not given back stays with the business, such as a deposit after a no-show. |
| `none` | States in which nothing is booked. **Every state stands in one of the three lists, and in one only.** |
| `total` | What the order costs. Its parts add up to it. |
| `parts` | 1 to 6 parts: `sales`, `delivery`, `packs`, `memberships` or `cards` (gift cards sold). Each once, or once for each tax rate, see below (needs 0.4.25). |
| `ownRate` | `true`, where each order says its own tax rate in the `rate` beside its `net` and `tax`, see below (needs 0.4.33). |
| `money` | Only where the payable does not say enough: `amount`, `tips` and `less` (money given back that a payment keeps as a figure) of the payment, `tipNow` of the order, `minus` for payment rows that are money given back, and `undone` for payments that went back by themselves. |
| `paid` | The order's own sum of its payments, and whether money given back is still in it (`left-in`) or not (`taken-off`). It is checked against the payment rows. |
| `rest` | Money taken with no payment row: its `amount`, the `way` it was paid, and `at`. |
| `refunds` | Needed where the payable's refunds are rows. `at` is when one was made; `way` how it was given back. `done` (needs 0.4.23) is when the money of one that was only asked for went: it is booked on that day, and on `at` where `done` is empty. `beforeSale` says what one made before `sold.at` is, see below (needs 0.4.24). |
| `unentered` | `"ask"`, where a business may not enter every payment here (needs 0.4.23; not with `sold.at` as `"paid"`). The owner is asked before the first day goes. On a no, a sale is booked only as far as its money was entered, on the day it was, and the rest is named beside the month. |
| `drawers` | Cash counted less cash expected, of a drawer or shift that is closed. |

**A part says its tax in one of three ways.** `net` with its own `tax` and `rate` columns: the rate is read, never worked
out from the sums. `amount` with `"tax": "inside"`: the business says the rate when it matches the line. `amount` with
`"tax": "none"`. A part of gift cards has only an `amount`: whoever keeps the books says when its tax is due. `place`
beside `rate` names a state or a region, for a tax that comes on top of the price.

**A refund is split like its order**, unless it says more: its own `tax`, the parts it can ever give back (`only`), or a
link to the row that says what came back (`via`) with a sum for each part (`parts`).

**More than one tax rate on an order** (needs 0.4.25). Say the same part once for each rate, each with its own `net`, `tax`
and `rate`. Each rate is a line of its own in the books, one with no sales on the order is left out, and `total` is checked
against all of them. `back` beside a part names what a refund gave back of it: `net` and `tax`, or one `amount` with the
tax in it. They are columns of the refund's own row, or, with `refunds.via`, of the row it links to. Say it at each part of
the kind or at none; without it a refund is shared over the rates as the order has them. `refunds.tax` and `refunds.parts`
know one sum for a kind and not one for each rate, so they are refused there. The owner of such an app is not asked whether
each order has one rate.

```json
"parts": [
  { "as": "sales", "net": "food_net", "tax": "food_tax", "rate": "food_rate", "back": { "net": "food_net", "tax": "food_tax" } },
  { "as": "sales", "net": "drink_net", "tax": "drink_tax", "rate": "drink_rate", "back": { "net": "drink_net", "tax": "drink_tax" } }
],
"refunds": { "at": "made_at", "way": "method", "only": ["sales"] }
```

**Each order at its own rate** (needs 0.4.33). An app names the shop's one rate in `rate`, or the rate of the very order,
and only the app knows which. With `"ownRate": true` it is the order's own: the owner is not asked whether all orders have
one rate, and each rate in use is a line of its own. Where `rate` is empty and there is no tax beside it, the sum in `net`
has its tax inside, at the rate the owner matches the part's line with (older orders, say). An empty rate beside a tax stops
the day, with the order named.

**Money given back before the sale.** An order is paid in part, some of it goes back, and only then it is picked up. Does
the customer owe that money again? Then say `"beforeSale": "money"` in `refunds`: the order's `total` stands, and a refund
made (`at`) before the moment in `sold.at` is only money, whenever that money went. So 10.00 paid, 4.00 given back and
23.00 paid at pickup are a sale of 29.00. One made at the moment of the sale or after it takes its part of the sale with
it. Money given back that is only a figure on a payment (`money.less`) has no day: it takes nothing of the sale as far as
more was paid since than the `total`. Without the word every refund takes its part of the sale, which is right where the
order is settled as it stands: 30.00 paid, 5.00 given back and nothing owed is a sale of 25.00. A cancelled order that
keeps money (`kept`) is the same with the word and without.

**What stops a day.** An order that does not add up to its `total`, or whose payments are not what `paid` says, stops the
day it is in, with the order named. It is never corrected by a guess. Name no column with personal data: the check refuses it.

**A test payment is never booked,** and takes no real order with it: an order with real money in it, or money taken at the
door, is a sale. An order whose only money is a test payment is none, whatever state it is moved to. It stands among what
was left out, as `test-payment`, with its sum. Real money makes it a sale by itself; else the owner can say that it was a
real sale, and the books keep who said so and when. That can be taken back.

**Write the day of everything.** An order, a payment, a refund or a drawer without its day belongs to no day of the books.
It is listed beside the months until its day is entered. So fill `sold.at`, a refund's `at` and a drawer's `at` in the same
save as the rest, and give older rows theirs in an update of the app.

**What a person sees to by hand** (a change while corrections are off, a deleted sale, a row too far back) is closed with
their name, the moment and a note. It counts as entered: it never goes by itself later, and only what changes after it does.

### Gift cards an add-on sells

`takings` and `drawers` are an app's words. An add-on that sells gift cards on a page of its own says `books.cards`
instead, and nothing else (needs Adminium 0.4.23): one entry a day, of its own.

```json
"books": {
  "cards": {
    "table": "card_ledger", "amount": "amount", "at": "at", "source": "source_table",
    "way": { "column": "books_way", "money": ["cash", "card"], "other": ["corrected", "ended"], "elsewhere": ["app"] },
    "balances": { "table": "gift_cards", "amount": "balance" }
  }
}
```

| Field | Rule |
|---|---|
| `table`, `amount`, `at` | One row for each change of what is owed on cards: `amount` grows it or shrinks it. The table links to its card once. |
| `way` | How a row's money came. Every state of `column` stands in one of these lists: `money` (against that way of paying; a state for "paid another way" belongs here too, for money came), `other` (no money: a correction, a card that ended; all of it goes to one line), `elsewhere` (an app books it with its order) and `brought` (needs 0.4.24: value taken over from another system; the books hold it already, however old its row is and whichever table it names). |
| `source` | The column (`rules.tableRef`) that says which table a row came from. A row with no way that came from an app's table is that app's. |
| `balances` | What is left on each card. It gives the sum owed at the start, and proves every month: the start and everything booked since must be what is left. |

A row that says no way and comes from no app is named to the owner and never booked: nobody can tell where its money went.

### Books in a shape

An add-on says it once for every app built on its shape, as `books` beside the shape's `parts`. Every column is one of a
part of the shape. Such an invoice goes to the books by itself, with its payments, its credit notes and whom it is for.
The customer comes from the `customerName`, `customerLines`, `customerEmail` and `customerTaxNumber` the app maps for its
invoice document.

```json
"books": {
  "document": {
    "number": "number", "day": "issued_on", "due": "due_on", "currency": "currency",
    "when": { "column": "status", "in": ["sent"] }, "void": { "column": "status", "in": ["void"] },
    "net": "net", "tax": "tax", "total": "total",
    "lines": { "part": "lines", "net": "net", "tax": "tax", "rate": "tax_rate" }
  },
  "payments": { "part": "payments", "day": "paid_on", "amount": "amount", "method": "method", "unless": "voided" },
  "credits": { "part": "credits", "number": "number", "day": "issued_on", "amount": "amount" }
}
```

`document` has one `rate`, or `lines` with a rate each. `note` and a line's `exempt` say why there is no tax. An add-on
that says `books` in a shape needs Adminium 0.4.22 too.

`lines.taxBy` names a text column of the invoice (needs 0.4.33). Where it holds `rate`, the invoice's tax is worked out once
for each rate, from all its lines together ([`percentBy`](#totals-and-balances)), and the books take each rate's tax the same way. A
`note` with a tax of 0 takes the whole invoice out of tax, whatever rate its lines still say.

A credit note can say which tax rate it takes back: `rate` in `credits`, a percentage column of that part (needs 0.4.33).
It is then booked against the invoice's sales of that rate, and what is more than those come to is taken from the others.
Without `rate`, or where the column is empty, it takes its part of every rate, in proportion.

### An app's own invoices

An app that cannot build its invoices on an add-on's shape names its own tables in `invoices` (needs 0.4.33, the word
`books.invoices`). Its rows are then issued as a shape's are: [one original each](#the-one-original-of-an-issued-row),
refused while its document can't be made, credit notes with an original of their own.

```json
"books": {
  "invoices": {
    "table": "bills",
    "document": {
      "number": "number", "day": "issued_on", "due": "due_on", "currency": "currency",
      "when": { "column": "status", "in": ["sent"] }, "void": { "column": "status", "in": ["void"] },
      "net": "net", "tax": "tax", "total": "total",
      "lines": { "part": "bill_lines", "net": "net", "tax": "tax", "rate": "tax_rate" }
    },
    "credits": { "part": "bill_credits", "number": "number", "day": "issued_on", "amount": "amount" }
  }
}
```

- `document` and `credits` are the words of [a shape](#books-in-a-shape), and each `part` is a table of the app: it has one
  link to `table`. There is no `payments`: `payments.payables` says which payment is of which invoice.
- Give `table` and the `part` of `credits` their [`states`](#states): only then is the add-on asked before a row is
  issued. Without them an invoice or a credit note is issued all the same, and its original is held back until what is
  missing is there.
- None of the tables may be built on a shape: the shape says it already, and there is only one answer to what an invoice is.
- The app draws them with its own [`documents`](#documents), and one of those on `table` says in `issuedTo` whom a row
  is for.
- An invoice that was sent before the app said so stays as it is: it has no original and gets none.
- The books do not read `invoices` yet: only `takings`, and invoices built on a shape, are sent to the business's books.

## Points to check

`points` lists what an app or an add-on decided for everybody and a business should have checked in its own country: a
wording, a period, a tax left out. The owner reads them in **Admin → Points to check** and marks each one as checked.
Nothing waits for a mark. In an app folder it is its own part, `points.json`. Needs Adminium 0.4.14 (the word
`points`). See [Points to check](/guides/points-to-check/) for what the owner sees and how to write one.

```json
"points": {
  "repository": "https://github.com/your-name/studio",
  "country": { "table": "settings", "column": "country" },
  "list": [
    { "key": "early-start", "rev": 1, "ask": "lawyer", "countries": ["DE"],
      "where": ["words:customer:early.ask", "email:studio-welcome", "legal:terms", "setting:settings.fee_on"],
      "title":  { "en-US": "Starting before the 14 days are over" },
      "does":   { "en-US": "…" },
      "why":    { "en-US": "…" },
      "choice": { "en-US": "…" } }
  ]
}
```

| Field | Rule |
|---|---|
| `repository` | Optional. `https://github.com/<owner>/<repository>` and nothing after it: where a better wording is suggested, as a public issue the person opens in their own browser. Without it that button is not shown. |
| `country` | Optional. The app's own setting that says where the business is: a `text` or `enum` column holding a two-letter country. While it is empty, the first install of the app takes the country in **Studio → Payments**. |
| `list` | One to 100 points, each `key` once. |

A point:

| Field | Rule |
|---|---|
| `key` | Its own name, kebab-case, up to 64 characters. A mark is kept under it, so it is never given to another matter. |
| `rev` | A whole number from 1. Raise it when the text or the choice changes: a mark counts for the `rev` it was made on, so another one opens the point again. |
| `ask` | `lawyer` or `tax`. |
| `countries` | Optional. Two-letter codes, or `EU` for its 27 member states. Left out, the point is for every country. |
| `where` | Optional, up to six places: `legal:<kind>` (one of the kinds of [`legal`](#legal-texts)), `words:<part>:<key>` (`staff`, `customer`, `shared` or `manifest`, and a key of that part's English file in [`translations/`](/guides/package-words/)), `email:<template key>` (one of `emailTemplates`), `setting:<table>.<column>`. A place that is not there is refused; a word's key is looked up at install and by `adminium app check`, build and pack. |
| `title`, `does`, `why`, `choice` | Maps by language, `en-US` always among them, all four in the same languages: the point's name (up to 120 characters), what the app does or says, why it may be different for a business, and what was chosen and why (up to 1,000 each). |

An add-on may have points too, for whoever holds the privacy permission. It has no legal texts, so no `legal:` place.

## Shipping

`shipping` says where an app's orders keep what a delivery company needs. It needs Adminium 0.3.72
or later. An app without it can never reach a real carrier: the engine refuses the call with
`APP_NOT_UPDATED`, whatever the client sends.

```json
"shipping": {
  "orders": [{
    "table": "orders",
    "reference": "number",
    "address": {
      "name": "ship_name",
      "lines": ["ship_line1", "ship_line2"],
      "city": "ship_city",
      "region": "ship_region",
      "postcode": "ship_postcode",
      "country": "ship_country",
      "phone": "ship_phone",
      "email": "ship_email",
      "company": "ship_company"
    }
  }]
}
```

| Field | Required | What it is |
|---|---|---|
| `table` | yes | A table of this app. Each table is named once. |
| `reference` | yes | The column shoppers and staff know the order by. Text, a whole number or a UUID. |
| `address.name`, `.city`, `.postcode`, `.country` | yes | Text or enum columns. |
| `address.lines` | yes | One to three text or enum columns, in order. |
| `address.region`, `.phone`, `.email`, `.company` | no | Text or enum columns. |
| `tracking` | no | A text column. A bought label's tracking number is written here, for the first outbound parcel, and only while it is empty. |
| `carrier` | no | A text column, for the company moving that parcel. |

The server reads the address from these columns, so a request can name an order but never where
its parcel goes. The country must hold a two-letter ISO code; Adminium never guesses one.

Buying a label never moves the order's status. A label bought with a test key reaches neither column.

### Parcels going abroad

An order is refused a label to another country unless its entry has a `customs` block and the shop's
owner has listed that country. The block needs Adminium 0.3.74 or later.

```json
"customs": {
  "currency": "currency",
  "lines": {
    "table": "order_lines",
    "order": "order_id",
    "quantity": "qty",
    "unitValue": "unit_price",
    "description": "product_name",
    "unitWeight": "grams",
    "weightUnit": "g",
    "product": { "column": "product_id", "table": "products", "sku": "code" }
  }
}
```

| Field | Required | What it is |
|---|---|---|
| `lines.table` | yes | The table holding the order's goods. |
| `lines.order` | yes | Its column naming the order. |
| `lines.quantity` | yes | A whole-number column. |
| `lines.unitValue` | one of | A `decimal` or `money` column: what one unit was sold for. |
| `lines.description` | yes | Text or enum. The line's own name is declared first. The shop's customs description fills in only a line with none. |
| `lines.sku` | no | A text column on the line. |
| `lines.product` | no | Where a line's SKU is kept when the line has none: its column, the products table and that table's text column. |
| `lines.unitWeight`, `lines.weightUnit` | no | One unit's net weight and `g` or `kg`, both or neither. Without them the parcel's weight is shared across its units. When only some lines have a weight, the order cannot be declared. |
| `lines.lineTotal` | one of | What the customer paid for the whole line, in place of `unitValue`, for a line priced as a whole. One unit's value is worked out from it, exact to six places. |
| `lines.unlessSet` | no | A column of the line that, once filled, means the line is not in the parcel (`cancelled_at`). Such a line is never declared. |
| `lines.unless` | no | `{ "column", "in": [...] }`: a text or enum column of the line, and the values that mean it is not in the parcel (`{ "column": "stage", "in": ["cancelled"] }`). An empty value is a line still in it. An enum column must be able to hold each value. |
| `currency` | no | The order's column holding its currency. Without it the shop's customs currency is used, and the order cannot be declared while that differs from the database's currency. |
| `refunded` | no | A `decimal` or `money` column of the order holding what was refunded. While it is above zero the declared values are not what the customer paid, so the order cannot be declared. |
| `placedAt` | no | A time column of the order saying when it was placed. Once the shop's currency has changed, an order with no `currency` of its own is declared only if this shows it was placed after the change. Without it, such an order cannot be declared. |

Quantities and values are read from these columns and cannot be changed by a request.

An app's role can be given three rights on this install's labels. They need the `shipping` block
and Adminium 0.3.72 or later. The install's check lists each one, ticked, and an update that adds
one asks first.

An install through the API answers in `shippingUnticked`, a list of `{ "role", "action" }` to leave
out, and `[]` grants them all. An install that sends no answer gives none of them and names each
in `shippingWithheld`. An update never hands them over afterwards, so
the owner gives them on the Roles page. A right a role already holds is kept.

| Grant | What it allows |
|---|---|
| `shipping:@:book` | Get a carrier's services for an order and buy its label, within the owner's limits |
| `shipping:@:cancel` | Ask for a label to be refunded |
| `shipping:@:customs` | Declare customs for a parcel |

Someone who holds `shipping:@:book` without managing shipping books only inside the two limits the
owner sets: the most one label may cost, and how many labels all such people may buy on the shop's
day. With no limit set, the owner books. If their read of the order table leaves its money out,
they see each service with no price, no currency and in no price order.

## Public access

`publicAccess` says what the app's public screens may do. Each entry becomes an endpoint of the
[public API](/guides/public-api/endpoints-and-keys/) on the real table, served through one of the
app's browser keys and marked as the app's: switching the app off stops it and uninstalling
removes it. Up to 128 entries (64 before Adminium 0.4.0-rc.16).

An entry is served through the app's `customer` key unless it names another in `key`. The install
creates one key for `customer` and one for each name in [`publicKeys`](#publickeys). A key the
operator revoked is not made again by an update.

Every update takes back what its version no longer declares: each of the app's keys loses the
entries dropped (the `customer` key is kept, holding nothing if nothing is left), and a key whose
name the version no longer lists in `publicKeys` is revoked. What a version adds — an entry, a key,
or a staff screen's key turned into a shared link's — is given only when the operator allows it on
the update's check, which sends `"publicAccess": true` to `POST /api/v1/apps/{key}/update`.

```json
"publicAccess": [
  { "table": "booking_rules", "methods": ["GET"], "select": ["opens", "closes", "slot_minutes"] },
  { "table": "reservations", "kind": "availability", "methods": ["GET"] },
  { "table": "reservations", "methods": ["POST"],
    "select": ["id", "code", "starts_at", "status"],
    "writable": ["party_size", "starts_at", "name", "mobile", "email"],
    "defaults": { "status": "confirmed", "channel": "online" },
    "confirm": { "template": "booking-confirmation", "to": "email", "code": "code",
                 "when": "starts_at", "link": "manage?code={code}" } },
  { "table": "reservations", "methods": ["GET", "PATCH"],
    "claim": { "match": ["code", "mobile"] },
    "writable": ["starts_at", "party_size", "status"] }
]
```

| Field | Required | Rule |
|---|---|---|
| `table` | yes | One of the app's table refs. |
| `methods` | yes | At least one of `GET`, `POST`, `PATCH`. `PATCH` needs a `claim`, a `claimedBy` that is not `optional`, or a `visibleWith`. A self-made app may also use `PUT` (replace a row), `DELETE` (remove one) and `BATCH` (write many at a time), each only with a claim, as `PATCH`; anywhere else `DELETE` is only an add-on's own link's. Needs Adminium 0.3.49. |
| `kind` | no | `records` (the default) or `availability`. |
| `key` | no | The browser key that serves the entry: `customer` (the default) or a name in [`publicKeys`](#publickeys). Two names are reserved and never a browser key: `forms`, a table a form's answers may become a row of, and `chat`, a table a question left in a live chat outside hours becomes a row of (see [A table opened to a chat](#a-table-opened-to-a-chat)). The public API never serves either. |
| `module` | no | The [part](#parts) of the app the entry belongs to: while that part is off the entry answers as one that is not there. Needs Adminium 0.3.28. |
| `select` | no | The columns a response carries. Default: every column the app declares for the table. An entry with `claimedBy` must list them. |
| `writable` | no | The columns a create or change may set. Never a column whose value Adminium decides. An entry with `POST` or `PATCH` lists them: one left with no column a browser may set is refused. |
| `writableValues` | no | `{ "<column>": [1–32 values] }`: the only values a browser may write into a writable column, on a create or a change. Each value must fit the column. On a create, a column left out is judged as if its default had been sent (0.4.29): one that is not among the values is refused `400` `PUBLIC_WRITE_REFUSED` with `params.column` and `params.reason` `choice-needed`; a dry run is answered. |
| `writableWhen` | no | The state a row must be in to be changed, per column: `[1–32 values]`, where `null` stands for "still empty" (on a nullable column); `"from-now"`, a `timestamptz` still ahead; `{ "within": <minutes> }`, a `timestamptz` no more than that many minutes ahead (1–1440; a past time always passes; at most one per entry); `"from-today"`, a `date` of today or later on the venue's calendar; `"before-today"`, a `date` already past; or a window on a moment, `{ "after"?, "before"?, "where"? }`, see [Windows on a moment](#windows-on-a-moment). Needs `PATCH`, except a window keyed by a `visibleWith` link on a create. |
| `requires` | no | 1–8 `writable` columns every write through the entry must fill: accepting a proposal carries the name typed as its signature. |
| `requiresWhen` | no | `{ "<column>": { "<other column>": [values] } }`, 1–8 columns: a `writable` column a write must fill when it sets the other column to one of the values, and may write at no other time. See [A value asked for with a choice](#a-value-asked-for-with-a-choice). |
| `filters` | no | Rows the endpoint can reach at all. See [Filters](#filters). |
| `defaults` | no | Values the server writes whatever the browser sends. |
| `claim` | no | How a person proves who they are: by a row's details, by a link emailed to them, or by a token. Makes the entry its key's identity. See [A person's own rows](#a-persons-own-rows). |
| `claimedBy` | no | `{ "table", "column", "optional"? }`. The entry reaches only the rows of the person its key's identity claimed. |
| `visibleWith` | no | `{ "table", "via", "entry"?, "holds"? }`. The entry reaches a row only where the entry on `table` (on the same key) reaches the row it belongs to: an invoice's lines are exactly as visible as the invoice. `entry` names the parent by its `name` when two entries read `table`. See [Rows visible with their parent](#rows-visible-with-their-parent). |
| `name` | no | The entry's own name, a lower-case letter then up to 39 lower-case letters, digits and `_`, unique on its key: what a child's `visibleWith.entry` and a held row's `holds.via.entry` name when two entries of the key read one table (the catalogue anyone reads, and the courses a person holds). A handle only: the endpoint keeps the address Adminium gives it. Needs Adminium 0.4.0-rc.19. |
| `enrol` | no | A person enrols themself free, by a credit of their own membership, or by a membership whose plan opens the course, through Adminium's door on their own read of their enrolments: `{ "target", "person"?, "values"?, "at"?, "free"?, "credit"?, "membership"? }`. See [The enrol door](#the-enrol-door). Needs Adminium 0.4.0-rc.19. |
| `book` | no | `{ "guardian"?: true }`: a person books, cancels and sees what they hold through Adminium's door on their own read of their bookings, and with `guardian` for a child they follow. See [A place booked by what a person holds](#a-place-booked-by-what-a-person-holds). Needs Adminium 0.4.9. |
| `level` | no | `lookup` (the default) or `verified`: the session the entry needs. Only with `claimedBy` or `visibleWith`. |
| `files` | no | 1–8 `text` columns holding a file, which a signed-in person may download: the file the row names, never one by its id. From Adminium 0.4.0-rc.20 (`publicAccess.files.list`) also a `json` column holding a list of files (a learner's on a hand-in): `GET /public/files/<entry>/<row>/<column>?file=<id>` serves the one asked for, among those the row holds, and nothing else. Each is in `select`. Needs a `claim`, `claimedBy` or `visibleWith`. |
| `uploads` | no | 1–8 `writable` file columns a guest may upload into, each with a `file.upload` rule ([Guests' uploads](#guests-uploads)). Also on each level of `children`. A column in both `uploads` and `files` may be written and read back. Needs Adminium 0.3.43. |
| `documents` | no | 1–8 document kinds (see [Documents](#documents)) a signed-in person may list and open for the rows the entry reaches. Needs a `claim`, `claimedBy` or `visibleWith`. A kind is its name, or `{ "kind", "when" }` for one that opens only in some states of the row. See [A document only in some states](#a-document-only-in-some-states). |
| `sensitive` | no | Whether the rows need a verified session to see. See [A person's own rows](#a-persons-own-rows). |
| `reason` | with `sensitive: false` | Why the entry is not sensitive, 1–200 characters. Only with `sensitive: false`. |
| `onClaim` | no | `{ "clear": [1–12 columns] }`: on an entry whose `claimedBy` is `optional`, the nullable columns a signed-in create empties (the name and number a first visit would type). |
| `maxOpen` | no | `{ "column", "values", "n", "upcoming"? }`: a claimed person may hold at most `n` (1–50) rows whose column holds one of `values`. With `upcoming`, a `timestamptz`, only rows still ahead count. Needs `claimedBy` and `POST`. |
| `perPerson` | no | `{ "hour"?, "day"? }`: at most so many rows made by one signed-in person in the last hour (1–1000) and the last day (1–5000). See [Limits on what one person makes](#limits-on-what-one-person-makes). |
| `measured` | no | `{ "column", "at" }`: a whole number the server measures between saves, not the browser (time on a lesson). A create through the entry writes it 0; a change keeps at most what the row held plus the whole seconds since `at`, a nullable `timestamptz` Adminium writes, and a lower number as sent. A change that does not write the number leaves both alone. The column is one of `writable`; `at` is written by no entry; every other entry that writes the column measures it the same way; the entry takes `GET`, `POST` and `PATCH` only. Staff writes are not measured. It is wall-clock time: an open tab counts. Needs Adminium 0.4.0-rc.19. |
| `guardians` | no | On the entry a person signs in through: `{ "table", "guardian", "student", "state": { "column", "active", "ended", "invited"? }, "proofs": { "guardian", "student", "office" }, "ended"?, "endedBy"?, "minor"? }`, the link table that makes a person another's guardian. From Adminium 0.4.9, `minor` may name a date of birth (`{ "born", "age", "setting"?, "once"? }`), and a minor then buys nothing; `adds` (with `proofs.made`) lets a guardian add a child, and `comesOfAge` asks again when the child is of age: see [Families](/guides/apps/families/). A link reaches only in its active state, not ended, with the guardian's proof and the student's or the office's. When the sign-in address of one of its people changes, the proofs made from the old address go, and an active link goes back to `invited` (from Adminium 0.4.0-rc.19; without it, the link ends). See [People of a school](/guides/apps/school-people/#guardians). Needs Adminium 0.4.0-rc.17. |
| `guardian` | no | `true`: a linked guardian reads the student's own rows here, read-only (`x-adminium-public-for`). `{ "writes": ["POST" and/or "PATCH"], "stamp", "only"? }`: they write for the student too, their own key in `stamp`. With `"only": true` those writes are the guardian's alone: the student reads the row and never makes them (a minor's purchase waits for a guardian's yes), and the entry takes no other write; needs Adminium 0.4.0-rc.19. Never with `holds`, `heldBy`, consent, `identity`, `children`, `uploads` and the other words that would make them the student. See [People of a school](/guides/apps/school-people/#reading-and-writing-for-a-student). Needs Adminium 0.4.0-rc.17. |
| `family` | no | `true`, with `"level": "verified"` and `GET` alone: rows read only by a person a guardian link joins to somebody now, as guardian or as child. See [Families](/guides/apps/families/#rows-for-families). Needs Adminium 0.4.9. |
| `ofStaff` | no | `true`, on a key with `requiresStaff`, with `GET` alone: only the rows that belong to the staff member signed in on the screen, as the table's `belongs` says. A tablet then reads its own place and no other. Needs Adminium 0.4.9. |
| `seats` | no | `{ "count", "open", "email", "person", "invited", "accepted", "removed", "invitesPerDay", "movesWithinDays" }` on a holders entry read through the buyer's purchase (`visibleWith`). See [People of a school](/guides/apps/school-people/#seats). Needs Adminium 0.4.0-rc.17. |
| `sessionCode` | no | `{ "table", "link", "column", "opened", "minutes" }`: a create taken only with the open code of the session its `link` names, sent in `x-adminium-code`. See [People of a school](/guides/apps/school-people/#a-session-code). Needs Adminium 0.4.0-rc.17. |
| `calendar` | no | On the entry a person signs in through: `{ "table", "through", "title", "starts", "ends", "location"?, "name"? }`, the person's own calendar feed. See [People of a school](/guides/apps/school-people/#a-persons-own-calendar). Needs Adminium 0.4.0-rc.17. |
| `rank` | no | `{ "orderBy", "where"? }`: a create also answers where the new row stands, as the number of rows ordered by `orderBy` at or before it. `where` is `{ "column", "eq" }`. Needs `POST`. |
| `humanCheck` | no | `true`: the browser solves a small proof of work before a create or a claim is taken. Only on an entry that creates or claims. |
| `anonymous` | no | Limits on a create nobody signed in for. See [Limits on a stranger's create](#limits-on-a-strangers-create). |
| `requireSetting` | no | Up to 4 `{ "table", "column", "when"?, "in"? }`, each a bool of the settings table, or with `in` (1–8 values) an `enum` of it. While a bool is false, or the choice holds none of `in`, every write through the entry is refused. |
| `requirePayments` | no | `on` or `off`: open only while the app takes payments online for the entry's table, or only while it does not; refused `PUBLIC_SWITCHED_OFF` otherwise. Only on a create of one of the app's payable tables. See below. Needs Adminium 0.3.62. |
| `confirm` | no | An email Adminium sends when a guest creates a row; needs `POST`. See below. |
| `children` | no | The rows a create carries with it, by child table, two levels at most. See [A create with its child rows](#a-create-with-its-child-rows). |
| `agrees` | no | 1–8 checks the created row's own values must pass (guests no more than a room sleeps). See [A create with its child rows](#a-create-with-its-child-rows). |
| `dryRun` | no | `true`: the create or change may be tried without writing, to see every figure Adminium would work out. See [Dry runs, price checks and retries](#dry-runs-price-checks-and-retries). |
| `expect` | no | A money column Adminium works out, which the write may send its expected value for; a different figure writes nothing. |
| `clientKey` | no | A column holding a key the browser mints, so a retried create lands on the same row. |
| `identity` | no | On a create, the person it is made for, found or made by the address typed. See [A person found by address](#a-person-found-by-address). |
| `shareLink` | no | A share-code column: a create answers, once, the new row's own link. See [A row's own link](#a-rows-own-link). |
| `newLink` | no | `{ "column", "kind", "when"? }`: "Make a new link" for a signed-in person's row, or "Send it again" through a row's own link. See [A row's own link](#a-rows-own-link). |
| `forget` | no | On an identity entry: what "delete my details" empties. See [Delete my details](#delete-my-details). |
| `download` | no | `true` on an identity entry that signs people in by email: a signed-in person downloads their own data. See [Download my data](#download-my-data). Needs Adminium 0.4.0-rc.17. |
| `withhold` | no | Columns left out of a row for some readers. See [Withheld columns](#withheld-columns). |
| `limits` | no | Limits on a change a guest makes. See [Limits on a guest's change](#limits-on-a-guests-change). |
| `unlockBy` | no | Rows readable only with a code that unlocks them. See [Codes that unlock rows](#codes-that-unlock-rows). |
| `pictures` | no | 1–6 image columns any visitor may see (1–4 before Adminium 0.3.91), or, on an entry read at level `verified`, signed-in people alone (from 0.4.14). See [Pictures](#pictures). |
| `assets` | no | 1–8 file columns of product assets (models, fonts, SVG pieces) any visitor's browser may load. See [Assets](#assets). Needs Adminium 0.3.43. |
| `media` | no | 1–8 file columns of films, recordings and captions a page plays by a signed link: a signed-in person's on an entry with a claim, anyone's on one that only reads. See [Media](#media). Needs Adminium 0.4.0-rc.16. |
| `everySurface` | no | `true`: the entry answers on every [customer surface](/guides/apps/building-a-side/#which-customer-surface-it-is) of the install, whatever its audience and on one switched off. For what a shop must keep reachable for everyone: its legal pages and the form to cancel a contract. |
| `rule`, `showLeft`, `under` | no | On an `availability` entry: which limit it answers, whether it says what is left, and the column a page asks by. See [Availability](#availability). |
| `path` | no | A self-made app's only: the endpoint's own address (`/open_orders`) in place of the one Adminium names: `/`, a lower-case letter, then letters, digits and `_`. Needs Adminium 0.3.49. |
| `pagination` | no | A self-made app's only: `{ "defaultLimit", "maxLimit", "order"? }`, 1–200 rows a page, the default no longer than the longest, and `order` as `column.asc` or `column.desc`. Needs Adminium 0.3.49. |
| `rateLimit` | no | A self-made app's only: `{ "requests", "window" }`, 1–10,000 requests a guest may make per `1s`, `1m` or `1h`. Needs Adminium 0.3.49. |
| `response` | no | A self-made app's only: `wrapped` (rows in `data`). An app's own key reads rows wrapped, so `array` and `single` are refused for an app's entries. Needs Adminium 0.3.49. |

`writableValues` and `writableWhen` pin both ends of a change: `status` may become `cancelled`,
and only while it is `booked`. `writableWhen` is part of the change itself, never of a read, so a
finished visit still lists but cannot be moved; a change to a row in any other state answers as if
the row were not there. An entry with `claimedBy` that changes an enum column must list its
`writableValues`: permission to cancel is not permission to mark a visit seen.

#### A value asked for with a choice

One entry often carries two answers: a customer accepts a quote, typing a name, or declines it,
typing none. `requires` would ask for the name on both. `requiresWhen` asks for it only with the
choice it belongs to:

```json
{ "table": "quotes", "key": "quote", "methods": ["GET", "PATCH"],
  "claim": { "by": "token", "column": "share_code", "own": true, "address": "sent_to_email" },
  "select": ["number", "status", "valid_until", "total"],
  "writable": ["status", "accepted_name"],
  "writableValues": { "status": ["accepted", "declined"] },
  "writableWhen": { "status": ["sent"] },
  "requiresWhen": { "accepted_name": { "status": ["accepted"] } } }
```

- A write that sets `status` to `accepted` must fill `accepted_name`; without it the write is
  refused `400` `PUBLIC_WRITE_REFUSED` with `{ column }`, as for `requires`.
- A write that does not set `status` to `accepted` may not write `accepted_name` at all: a name
  sent with a decline, or on its own, refuses the whole write. A declined quote never holds a name
  a stranger typed. An empty value sent along is left out, and empties nothing.
- Both columns are `writable`, the other column lists its values in `writableValues`, and each
  value named is one of them. A column is in `requires` or in `requiresWhen`, not both.

Hold the typed column to plain text as well: a column's own
[`plainText`](#column-rules) rule, or the entry's `limits.plainText`, keeps a name to a name (no
link, no markup, no digits) and to its length. Needs Adminium 0.3.28.

A `null` in `writableWhen` pins a value that may be written once: `"signed_name": [null]` takes a
signature while the column is still empty, and never changes it after. The calendar words pin a
date: a proposal still in date may be accepted (`"valid_until": "from-today"`), and one past it may
ask for a new price (`"before-today"`). `"before-today"` takes a `date` column only, never a time,
and the same entry may not write that date: a caller who could move it forward would put the row
back in date on its old terms.

A window lets a change wait for its time: `"starts_at": { "within": 60 }` takes a check-in up to an
hour before the visit, or any time after it. A change asked for earlier is refused `409`
`PUBLIC_TOO_EARLY`, and the reply's `params` carry `at`, the row's time, and `from`, when the window
opens, both as instants — even when `select` leaves the column out; naming the window agrees to
that. The refusal is said only for a row the caller's own read reaches, with every other state in
`writableWhen` met; any other miss answers as if the row were not there.

`confirm` takes `template` (only `booking-confirmation` today), `to` (the column holding the
guest's address) and optionally `code`, `when`, `party` and `name` (columns the email shows),
`venue` (`{ "table", "name"?, "address"?, "phone"? }`, the app's one-row venue table) and `link`
(a path under the customer side, up to 200 characters).

A file in `files` stays private: a browser downloads it only at
`GET /api/v1/public/files/<ref>/<row>/<column>` (`<ref>` is the entry's endpoint), which reads the
row exactly as the entry's list would (its filters, its claim, its parent), then serves the file
that column names, from the key's own database. A row the session cannot reach, an empty column
or a link to somewhere else serves nothing (`404`), and no other public route serves a file.

An `availability` entry answers free or full and never returns a row. It is `GET` only, and the
table must declare a [`capacity`](#capacity) or a [`booking`](#booking). On a capacity table it
answers by the limit's kind; see [Availability](#availability). On a booking table it answers the
times of a day, or a strip of up to 31 days, for a kind and optionally a person; a guest is offered
only people bookable online, and is never told who. An availability entry reads no rows, so it is
never the parent another entry is [visible with](#rows-visible-with-their-parent).

The install's check step lists every endpoint it will create, and warns about anything that would
stop the key working, such as the public API being off or no time zone set on the database.

### Filters

A filter limits every read and every write of the entry.

| Filter | Rows it keeps |
|---|---|
| `{ "column", "op", "value" }` | `op` is `eq`, `neq`, `in`, `gte` or `lte`. |
| `{ "column", "op": "today" }` | Rows whose date or time falls on today. |
| `{ "column", "op": "from-today", "days"? }` | Rows from today onwards; `days` (1–366) limits how far, today included. |
| `{ "column", "op": "not-after-now", "orEmpty"? }` | Rows whose date or time has come; with `orEmpty: true`, empty ones too (a lesson released at its time, or with its course). From Adminium 0.4.0-rc.16. |
| `{ "column", "op": "not-before-now", "orEmpty"? }` | Rows whose date or time is still ahead. From Adminium 0.4.0-rc.16. |

`today`, `from-today`, `not-after-now` and `not-before-now` need a `date` or `timestamptz` column, and are worked out on every
request in the venue's time zone. A filtered column can be `writable` only when both
`writableWhen` and `writableValues` pin it; otherwise a write could move the row out of the
endpoint half-way.

### Windows on a moment

A `writableWhen` entry may open a change only inside a window read from [moments](#moments): a
refund until seven days before the show, a guest's own change of their stay until the cancel-by
time.

```json
"writableWhen": {
  "status": ["booked"],
  "cancel_by": { "before": {} },
  "event_id": { "before": { "column": "starts_at", "minus": { "days": 7 } },
                "where": [{ "column": "refunds_on", "eq": true }] }
}
```

The key says what the window is read from:

- **A date or time column of the row** (`cancel_by`): the window's moments are that column's,
  so each end names no other `column`; it may add a `time`, a shift and `or` fallbacks.
- **A foreign key of the row** (`event_id`): each end names a `column` of the linked row, and
  `where` (1–8 conditions) must hold on that row too (refunds switched on for the event).

`after` and `before` are the window's ends, either or both. The window is judged on the row as
it is stored before the write, so a change that moves the time cannot reopen its own window, and a
guest may never write a column that opens their own window, a time kept on the row included (an
`arrival_time` a moment reads). A change asked for too early is refused `409` `PUBLIC_TOO_EARLY`
with `params.at` (the row's time) and `from` (when the window opens); one too late, `409`
`PUBLIC_TOO_LATE` with `at`. As with `within`, the refusal is said only for a row the caller's own
read reaches.

A create entry that is [visible with](#rows-visible-with-their-parent) its parent (`POST`, no
`PATCH`) may carry a window keyed by its `visibleWith` link, with the parent's moments at each end:
an extra may be added to a stay only until its cancel-by time. It is judged in the create's
transaction, on the parent.

### A person's own rows

An entry with `claim` is its key's **identity**. A caller proves who they are and gets a session on
that row. Each key has at most one identity. A claim takes one of three forms.

**By the row's details**: `{ "match", "verify"?, "email"? }`. The caller proves they know a row's
details (a mobile number and a date of birth).

| Field | Rule |
|---|---|
| `match` | 1–3 columns the caller must match. |
| `verify` | `"email-code"`: the session starts at `lookup`, and a code emailed to the row's own address raises it to `verified`. |
| `email` | With `verify` only: the `text` column holding the address. |

**By a link emailed to the person**: `{ "verify": "email-link", "email" }`. The person types only
their address, and Adminium emails a one-use link (and a code, for another device). The session
opens at `verified` from the link; a typed address alone opens nothing. `email` is the `text`
column holding the address. The entry asks the human check (`"humanCheck": true`), because anyone
can type an address, and every entry its sessions read says `level: "verified"`.

`remember` (Adminium 0.4.0-rc.17 and later, plan 92 LA13) offers **Keep me signed in on this device**:
`{ "days", "idleDays", "setting"?: { "days"?, "idleDays"? } }`. `days` (1–60) is the longest a device
stays signed in from the sign-in, `idleDays` (1–14, at most `days`) how long it may go unused;
`setting` names `int` columns of the settings row a school lowers them with (never raises). Never on a
key a staff member signs in on. See
[Identity and own links](/guides/apps/identity-and-own-links/#keep-me-signed-in-on-this-device).

The link opens a page that asks the person to continue and greets them by first name, before
anything is proved. It shows the first word of one column and nothing else: the name the
[outbox](#outbox)'s `recipient.name` declares, when the recipient lives in the same table; with no
outbox recipient there, the first `text` column in the entry's `select` that is not `email`. It
never reads a number, a date, the address, a masked or secret column, or a column the entry does
not `select`. A declared name the entry does not `select` greets nobody by name, so list it in
`select` (a client portal that shows `["id", "company", "contact_name"]` greets by
`contact_name`, not by `company`).

**By a token**: `{ "by": "token", "column", "expires"?, "stopped"? }`. An unguessable code in a
column opens that one row, with no email at all: a handover page shared by link. `column` is a
`text` column with a [`code`](#column-rules) rule of length 16, so Adminium fills it. `expires`
is a `date` or `timestamptz` after which the link opens nothing; `stopped` a `bool` that switches
it off. A token opens its row to whoever holds the link, so it is served on a
[key of its own](#publickeys) that no staff signs in, and every entry on that key only reads
(`GET`) — unless the token is the row's **own link** (`"own": true`, with `address`), which opens a
verified session that may change the row; see [A row's own link](#a-rows-own-link).

A session opened by a token is checked against the row on every request: once the row is
stopped, past `expires`, or given a new code, the link and every session it opened reach nothing,
at once. Nobody types a code, not staff and not an import. Staff who read the table see the code
and can copy the link: the install says the `column` is no secret, on a table it made (on a table
it reuses, it stays whatever it was). No entry of its table shows it, filters or orders by it — the
one the link opens or any other, under any key — so a `select`, a filter or a `rank` that names the
`column` is refused, and an endpoint or a generated one added later is held to the same. To make a
new link, staff with
`update` on the table call `POST /api/v1/data/<connection>/<table>/<record>/regenerate-code` with
`{ "column": "share_token" }`: a fresh code is written, and the old one never opens anything
again. The answer carries the new code only to a caller who may also read the table.

An entry with `claimedBy` reaches only the claimed person's rows. `table` is the table its key's
identity claims. `column` is a foreign key of this entry's table pointing at it, or that table's
own primary key when the entry is on the identity's table. The column is filled from the session,
so it cannot be `writable`. With `optional: true`, a create goes through with no session at all:
a first visit by someone not yet on file. Only an entry whose `methods` is exactly `["POST"]` may
be optional. An identity takes no `claimedBy`.

```json
"publicAccess": [
  { "table": "patients", "methods": ["GET"], "select": ["name"],
    "claim": { "match": ["mobile", "date_of_birth"], "verify": "email-code", "email": "email" },
    "sensitive": true, "humanCheck": true },
  { "table": "appointments", "methods": ["GET", "PATCH"],
    "claimedBy": { "table": "patients", "column": "patient_id" }, "level": "verified",
    "sensitive": false, "reason": "Times and visit types only, no clinical notes.",
    "select": ["id", "starts_at", "visit_type_id", "clinician_id", "status"],
    "writable": ["status"], "writableValues": { "status": ["cancelled"] },
    "writableWhen": { "status": ["booked"], "starts_at": "from-now" } },
  { "table": "appointments", "methods": ["POST"],
    "claimedBy": { "table": "patients", "column": "patient_id", "optional": true },
    "sensitive": false, "reason": "A new booking answers with its own time only.",
    "select": ["id", "starts_at"],
    "writable": ["starts_at", "visit_type_id", "clinician_id", "new_name", "new_mobile", "new_email"],
    "defaults": { "status": "booked" },
    "humanCheck": true,
    "maxOpen": { "column": "status", "values": ["booked"], "n": 2, "upcoming": "starts_at" },
    "onClaim": { "clear": ["new_name", "new_mobile", "new_email"] },
    "anonymous": { "perValue": { "columns": ["new_mobile", "new_email"], "n": 2 },
                   "perKeyHour": 30, "plainText": ["new_name"] },
    "requireSetting": [{ "table": "settings", "column": "online_booking" },
                       { "table": "settings", "column": "new_patients_online", "when": "anonymous" }] }
]
```

The rules that tie these together:

- **Levels.** An entry with `level: "verified"` refuses a `lookup` session with
  `PUBLIC_CLAIM_LEVEL`, and needs an identity that sends a code or a link. A code is six digits, lasts
  10 minutes and allows 5 tries; a verified session lasts 30 minutes. See
  [The emailed code](/guides/apps/public-access/#the-emailed-code).
- **Sensitive rows.** An identity marked `sensitive: true` shows a `lookup` session only its own
  `select`, and must send a code. Every `claimedBy` entry of its key must then say `sensitive`
  either way: `true` needs `level: "verified"`, and `false` needs a `reason`.
- **The address.** Where a claim sends a code, no entry may write the identity's `email` or `match`
  columns or create rows on its table: a session could otherwise send the next code to itself.
  The install refuses such an endpoint.
- **The human check.** A `claimedBy` entry with `humanCheck` needs an identity with `humanCheck`
  too, or claiming first would skip the proof. A found person's own create on an entry with
  `maxOpen` asks no proof. See [The human check](/guides/apps/public-access/#the-human-check).
- **`maxOpen`** counts only for a signed-in create, and refuses the next one with
  `PUBLIC_LIMIT_REACHED`.

For the whole flow, see [A person's own rows](/guides/apps/public-access/#a-persons-own-rows).

### A document only in some states

A row a person sees may have a document that is not theirs yet: an invoice before the order is
paid, a contract before it is accepted. A page that hides the button does not keep it from them,
since anyone can send the request by hand. `when` does:

```json
{ "table": "orders", "methods": ["GET"], "claimedBy": { "table": "customers", "column": "customer_id" },
  "select": ["number", "status", "total"],
  "documents": ["order-confirmation", { "kind": "invoice", "when": { "status": ["paid", "shipped"] } }] }
```

`when` names one to four columns of the entry's table, each with the values it may hold (`null` for
empty); the row must meet all of them. A column with a secret, a code or personal data cannot be
named. A kind is listed once.

- Asked for in another state, the document is not there (`404`): nothing is drawn, and no number is
  taken.
- One the office drew in another state stays the office's, also when the row stands right later. The
  person's is then drawn when they ask for it, under the same number.
- One drawn while the row stood right stays theirs, whatever becomes of the row: an order refunded or
  cancelled since keeps its invoice open.
- [The original of an issued row](#the-one-original-of-an-issued-row) is made once, so none is drawn
  anew. The person it was issued to opens it once the row has stood right (when it was issued, or
  later), and it stays theirs from then on.
- An email the app or the office sends carries the document itself, not a link to it, also in a state
  `when` does not name.

When a new version of an app starts to use `when`, a document a customer could open before may close
to them, and the check before the update names it. Of documents drawn before, only those open whose
state the log of changes still tells. Needs Adminium 0.4.29.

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
| `holds` | `true`: the parent's own `holds` is asked too. See [below](#rows-seen-only-with-a-parent-open-to-holders). Needs Adminium 0.4.14. |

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

### A create with its child rows

A create may carry the rows that belong to it, two levels at most, in one write: an order, its
lines, and each line's options. `children` maps each child table to what the browser may send for
its rows.

```json
{ "table": "orders", "methods": ["POST"],
  "select": ["id", "number", "pickup_at", "subtotal", "tax", "total"],
  "writable": ["name", "email", "pickup_at", "note", "client_key"],
  "requires": ["name", "email"], "humanCheck": true,
  "children": {
    "order_items": {
      "via": "order_id", "writable": ["menu_item_id", "qty", "note"],
      "select": ["id", "qty", "unit_price", "line_total"],
      "requires": ["menu_item_id"], "position": "position", "min": 1, "max": 40,
      "plainText": ["note"],
      "sumMax": { "column": "qty", "max": { "table": "settings", "column": "max_items" } },
      "children": {
        "order_item_modifiers": {
          "via": "order_item_id", "writable": ["modifier_id"], "select": ["id", "name", "price"], "max": 20,
          "agrees": [{ "column": "modifier_id", "path": ["group_id", "item_id"], "eq": { "parent": "menu_item_id" } }],
          "counts": [{ "by": ["modifier_id", "group_id"],
                       "every": { "column": "item_id", "eq": { "parent": "menu_item_id" } },
                       "min": "min", "max": "max" }] } } } },
  "dryRun": true, "expect": "total", "clientKey": "client_key" }
```

Each child table, 1–4 at each level, takes:

| Field | Rule |
|---|---|
| `via` | The child's foreign key to the row it belongs to. |
| `writable` | The columns a child row may set. Never a column Adminium decides, nor a link to the people who sign in (Adminium fills it). |
| `select` | What the reply shows of each child row; without it, the child's key only. |
| `defaults`, `writableValues`, `requires` | As on the entry itself, for the child's rows. |
| `position` | A whole-number column Adminium numbers 1, 2, 3… in the order the rows were sent. |
| `min`, `max` | Rows per parent row: `max` 1–200, `min` no more than `max`. |
| `agrees` | 1–8 checks that tie a row's values to its parent or to what it points at (below). |
| `counts` | 1–2 limits on how many sibling rows fall in one group (below). |
| `plainText` | 1–8 writable `text` columns that hold plain text only, as a [guest's change](#limits-on-a-guests-change) does: no digits, no web address and no `@` handle. A column may be `{ "column": "note", "digits": 4, "max": 140 }` instead: up to 4 digits in all, up to 200 characters. |
| `sumMax` | `{ "column", "max" }`: the most a number column may add up to across the rows of one write (a dozen items to an order), `max` a number or a whole-number setting. |
| `children` | One more level, the same shape without `children` of its own. |

An **agreement** is `{ "column", "path"?, "when"?, <one of "eq", "lte", "gte">: target }`: the row's
`column`, followed along `path` (1–3 foreign keys, the last naming the column compared), equals, is
at most or is at least the target. The target is `{ "parent", "path"? }`, a column of the row it
belongs to; `{ "via", "column" }`, a column of a row this row points at; or `{ "value" }`. `when`
(`{ "path"?, "in" }`) applies it only to rows whose value is one of `in`. On the entry itself,
`agrees` checks the created row's own values (guests no more than a room sleeps), with no `parent`
target. A root `agrees` is held on staff writes to the table too: creates and changes at the desk,
single, bulk or with links. An import is history, and is not held.

`"length": true` compares how many characters a `text` column holds instead of its value, with
`lte` alone: a line's lettering no longer than its product allows,
`{ "column": "lettering", "length": true, "lte": { "via": "product_id", "column": "lettering_limit" } }`.
The target is a number column, or a whole-number `value`. Characters are counted as a person
counts them: an accented letter or an emoji is one. An empty value, or a target row with no
limit, passes. A line over it is refused with `reason` `too-long` on the column. Needs Adminium
0.3.44.

A **count** is `{ "by", "every"?, "min", "max" }`: `by` follows the row's foreign keys to its group
(an option's group), whose whole-number `min` and `max` columns bound how many sibling rows fall in
it. `every` (`{ "column", "eq": { "parent" } }`) names the groups judged even when no row falls in
them, those whose column equals the parent row's (a required size left out).

A guest's number that feeds a price Adminium works out (a line's `qty`) declares
`validation.min` (at least 0) and `validation.max`. A create anyone may make with child rows asks
the human check once, for the whole write. Everything is checked by Adminium, never trusted from
the browser, and the whole write is kept or nothing is. For the wire, see
[An order with its lines](/guides/apps/orders-with-lines/).

### Dry runs, price checks and retries

`dryRun: true` lets a page ask for the same create or change without writing: the reply carries
every figure Adminium would work out (the totals, a stay's nights, the stamps it would decide), and
refuses what the save would refuse. A quote takes no locks, keeps nothing and is never charged
against a stranger's limits. A row [visible with a parent](#rows-visible-with-their-parent) is
created alone, so a quote there belongs to a change.

`expect` names a money column Adminium works out (a `decimal` or `money` column that a rule decides),
which the entry shows in `select`. A write may send the figure the guest was shown (`"expect":
{ "total": "34.10" }`); when the save comes to another figure, nothing is written and the answer is
`409` `PUBLIC_PRICE_CHANGED`, with `params.total` and, on a create, each line's figures
(`params.lines`).

`clientKey` names a `text` column, `unique` and `writable`, that holds a key the browser mints for
the create and sends as that column's value: 22–64 letters, digits, `-` or `_`. A retry of a create that already landed (a reply lost to a dropped connection) answers
the same row, marked `replayed`, even after the entry's switch was turned off; a new create with no
matching key is refused as before. Adminium keeps only a keyed hash of the key, 43 characters: give
the column room for it. No entry shows, filters or orders by a retry-key column. `clientKey` belongs
to a create, and not to a row visible with a parent.

### A caller names only rows they may see

A row a caller writes often points at another one: the post they report, the course they enrol on.
In an app whose `minAdminiumVersion` is 0.4.14 or later, every such value is a row that an entry
with `GET` on the same key shows this caller: its `filters`, whose rows it lists (`claimedBy`,
`heldBy`), its parent (`visibleWith`) and what it is open for (`holds`) are all asked. This holds for
a create, a change, a replace and a batch, and there is no word to write for it.

- A row they may not see gets the answer of a row that does not exist: `400`
  `PUBLIC_WRITE_REFUSED`, with the `column` and the `reason` `not-offered` (a batch says neither).
- A change is asked about what it names anew. A row may keep what it names already, also when its
  owner may no longer see it.
- A column whose table no entry of the key reads takes no value at all from a caller. The manifest
  check warns of each: add an entry that reads the table, or take the column out of `writable`. The
  table people sign in by shows each person their own row alone, so it is no way to name others.
- On a new row, a column whose rows the entry's own gate says (`holds.via`, or the `row` every one of
  its sources matches) is judged by the gate. Where a source opens every row, as for a host, the
  column is asked like any other.
- An entry opened by a code (`unlockBy`) shows the rows whose code was typed, and a row a person
  names by its number counts as shown when that entry would open it: naming one tells that it exists.
  Keep such numbers out of what a caller writes where that matters.

An app written for an older Adminium is asked this on a create with rows below it, one with a retry
key (`clientKey`) or the other order words, and one seen with a parent. Where an entry names rows open
only to people who hold something, the check says how to have it asked.

### A person found by address

A guest checking out types their address. `identity` finds the person it belongs to, or makes one,
and links the new row to them; the guest is never told which happened.

```json
"identity": { "table": "customers", "email": "email", "link": "customer_id",
              "fill": { "name": "name" } }
```

| Field | Rule |
|---|---|
| `table` | The people table: its identity entry signs people in by an [emailed link](#a-persons-own-rows). |
| `email` | The `text` column of this entry's row the address is typed into: `writable`, in `requires`, with `validation.format: "email"`. The people table's address column is `unique`, nullable (it is emptied when a person is forgotten), kept `normalize: "email"`, and at least as wide. |
| `link` | This row's nullable foreign key to the person. Adminium fills it; it is never shown, since it would tell whether the address was on file. |
| `fill` | Up to 4 `{ "<people column>": "<this row's column>" }`: a new person's `text` columns, filled from what the guest typed. Never a column Adminium decides, a secret, or a unique one. |
| `on` | `{ "to": "<state>" }`, on a change through a row's own link: find the person only on the save that moves the row to that state (a ticket accepted), not on every save made while it has no person. |
| `staff` | `true`: a row staff make on the dashboard's own form, with `link` left empty and an address in `email`, makes a new person with that address and the `fill` columns, and is linked to them. An address somebody already has, in any case, links nobody: the desk picks a known person itself. Only for a caller who may read and add people. Needs Adminium 0.4.0-rc.10, and the app's `people` entry for the person table names its address column. |

A person is found by address whatever its case, and a second person is never made for an address
stored in another case. The entry asks the human check and limits creates per address
(`anonymous.perValue` counting `email`); a signed-in guest's create links them as it always has
(`claimedBy` with `optional: true`). The people table may carry no running number, no limit and no
message on create: each would tell a stranger's order apart from its owner's. Nothing on the row
reads through `link`.

### A consent tick

A public entry that takes a tick ("Email me about new shows") says so with `consent`:

```json
{ "table": "orders", "methods": ["PATCH"], "writable": ["opt_in"], "claimedBy": { "table": "customers", "column": "customer_id" },
  "consent": { "column": "opt_in", "purpose": "newsletter",
               "wording": { "version": 2, "text": { "en-US": "Email me about new shows", "de-DE": "Schreibt mir zu neuen Shows" } } } }
```

`column` is a `bool` of the entry's table that the entry writes (`writable`), on a create or a
change. `purpose` is `newsletter` or `surveys`. `wording` is the sentence shown beside the box, in
several languages with `en-US` among them, and its `version` (raise it when the words change): the
consent log keeps the version and the language shown, never a text the request sends. The tick is
kept for the person the entry finds by address (`identity`), whose rows it writes (`claimedBy`), or
the row itself on a [people](#people) table's own entry; that table is declared in `people`. A box
left unticked writes nothing: it takes back no earlier yes. Needs Adminium 0.3.38.

A tick given (a create with it, or a change that turns it on) adds one row to the consent log from
the form: the sentence in the person's language (their `people` `language` column, else the
browser's languages, else `en-US`) and its version, the network address and the browser. It is the
person's, never the order's, and then sets their `consent` column when it mirrors the same
purpose. A signed-in guest's tick is always their own: their create is linked to them whatever
address they type.

#### A tick confirmed by e-mail (double opt-in)

In Germany a newsletter yes counts only once the person confirms it by a click in an e-mail, and
across the EU and the EEA a confirmed yes is how a business proves the consent the GDPR asks it to
prove. A tick asks for that with `confirm` (needs Adminium 0.3.83):

```json
"consent": { "column": "news", "purpose": "newsletter", "confirm": "by-country",
             "wording": { "version": 1, "text": { "en-US": "Send me news and offers", "de-DE": "Schickt mir Neuigkeiten und Angebote" } } }
```

| `confirm` | When the tick waits for the click |
|---|---|
| `true` | Always. |
| `"by-country"` | Where the business is in the EU or the EEA (the 27 EU countries, Iceland, Liechtenstein and Norway). The business's country is the shop country its owner set (Admin › Payments › Pay page). With none set, the database's time zone tells it: a zone of one of those countries (`Europe/Berlin`, `Europe/Paris`, `Atlantic/Canary`, `Indian/Reunion`…) asks. With neither set, it asks. Elsewhere the tick counts at once, as without `confirm`. |

A tick that waits writes nothing to the consent log, and the write keeps its column off: a create
writes `false`, and a change leaves the column as it was (a yes already there stays a yes, and is not
asked again). A moment later Adminium mails the person's address (the `email` of their `people`
entry, as their row holds it then) its own sign-up confirmation, in the language they ticked in (their
`language` column, else the browser's, else the server's), with one button. Opening the link
changes nothing; pressing **Confirm** on the page it opens adds the yes to the consent log with the
time it was confirmed, the sentence and version shown, and the network address and browser of the
tick itself. Then the person's `consent` column, and the tick's own column on the row it was on, are
set, each as a change of its row: an outbox producer `onChange` (to `true`) and your rules hear it
after the click. So a welcome mail belongs on `onChange`, never on an `onCreate` that reads the tick.

The mail is the built-in **Sign-up confirmation** (the one a form's sign-up sends; reword it under
Email templates). It needs a mail server, and the page its button opens (`/m/s/`) must open: the
server's public address is an `https` address the internet reaches (not `http://`, not `localhost`
or a private address) and network features are on. Without them nothing is mailed, the tick is
dropped (nothing logged, its column stays off; the person can tick again once it works), and the
app's install check says so and why (`NO_EMAIL_CONFIRM`). At most one
goes to an address a day (a form's sign-ups count too), and ten an hour from one network address;
none goes to a person whose confirmed yes already stands. The link works for 30 days, and a newer
mail to the same person retires it. A "no" the person gave earlier, or the do-not-email list, does
not stop the mail: their click proves the mailbox, overrules the "no" and takes the address off the
list. A person's data (Privacy › Person) lists their ticks, waiting or confirmed, with the network
address and browser of the tick and of the click; erasing the person deletes them, and the preview
counts them. A public write answers the same whatever the address.

`confirm` is for a box that means yes, kept for a person whose `people` entry names an `email`.

### A box for texts

A public entry can also ask for a yes to texts, with a box of its own beside the e-mail tick. It
needs Adminium 0.3.76 or later:

```json
{ "table": "appointments", "methods": ["POST"], "writable": ["mobile", "texts_ok"],
  "textConsent": { "column": "texts_ok", "phone": "mobile", "class": "service",
                   "wording": { "version": 1, "text": { "en-US": "Text me reminders about this visit",
                                                        "de-DE": "Erinnerungen an diesen Termin per SMS" } } } }
```

| Field | Rule |
|---|---|
| `column` | A `bool` of the entry's table that the entry writes. Never the e-mail tick's column: a yes to mail is not a yes to texts. It starts unticked: no default of yes, and no rule, formula or copy sets it. It is never required to book or buy, so it is nullable or defaults to false. |
| `phone` | A `text` column of the same table: the number the answer is for. An entry that creates (`POST`) must write it; an entry that only changes rows (`PATCH`) need not, because the box reads the number the row already holds, so a person can answer without being let change their number. On a [people](#people) table's own entry, it is that table's `phone`. |
| `class` | `service` (texts about what the person booked or bought) or `marketing` (offers). One box is a yes to one of them, never both. |
| `means` | `yes` (the default) or `no`: a ticked box that records the person's no. |
| `wording` | The sentence shown beside the box, in several languages with `en-US` among them, and its `version`. It may not ask for a YES reply. |

The answer is kept in the text consent log for the person the entry finds (`identity`, `claimedBy`,
or the row itself), whose table is declared in `people` with a `phone`. A create that nobody is
linked to yet (an optional `claimedBy` left empty, such as a first booking the desk links later)
keeps the answer on the row it made; the app's texts to that number count it. It is kept for that
exact number, with the sentence and version shown, the language, the network address and the
browser.

A stranger's yes never overrules a no already standing for the number. A person signed in by a
mailed link, or with a session a mailed code raised to verified, is the exception: their own fresh
yes, for the number their own row holds, replaces their own earlier no for this app, whether they
gave it on a form, by a reply, or to staff. It never lifts the stop list: after a STOP only the
person's START does, and their Prefs say so (see
[an app's own reads](/guides/texts/stop-and-consent/#an-apps-own-reads)). A marketing yes to a
number in a country that expects double opt-in (Germany) is mailed a confirmation; see
[Marketing texts](/guides/texts/marketing/#double-opt-in-in-germany).

`textConsent` may also be a list of two boxes, one per class, so a form asks about service texts
and offers separately. Each has its own `column`, `wording` and version, and each tick is recorded
under its own class:

```json
"textConsent": [
  { "column": "texts_ok", "phone": "mobile", "class": "service", "wording": { "version": 1, "text": { "en-US": "Text me about my stay" } } },
  { "column": "offers_ok", "phone": "mobile", "class": "marketing", "wording": { "version": 1, "text": { "en-US": "Text me offers now and then" } } }
]
```

A staff member who ticks or unticks a box's column (on the record page, or an app's own staff
screen saving through the data routes) records their yes in the box's words, or their no, in the
same log, named to them. A save that leaves the column as it was records nothing.

On a [`forms` entry](/guides/add-ons-with-tables/) (the `publicAccess` entry under the key `forms`), the forms door draws the box itself, unticked, under any form whose
"becomes" fills the box's `phone`; a form may not fill the box's `column` from a question.

### A row's own link

A row's **own link** opens that one row to its owner: an order's confirmation link, a ticket sent
to a friend. It is a [token claim](#a-persons-own-rows) with `"own": true`, served on a key of its
own:

```json
"publicKeys": { "ticket": {} },
"publicAccess": [
  { "table": "tickets", "key": "ticket", "methods": ["GET", "PATCH"],
    "claim": { "by": "token", "column": "link_token", "own": true, "address": ["pending_email", "holder_email"] },
    "select": ["id", "status", "code", "pending_name", "offer_until"],
    "withhold": { "columns": ["code"], "when": { "where": [{ "column": "holder_customer_id", "isNull": true }] } },
    "writable": ["status"], "writableValues": { "status": ["valid"] },
    "writableWhen": { "status": ["offered"] },
    "identity": { "table": "customers", "email": "pending_email", "link": "holder_customer_id", "on": { "to": "valid" } } }
]
```

- **Handed once.** A create entry's `shareLink` names the row's own-link column: the create answers
  the new row's link, once, to whoever made it. Otherwise the link is only ever emailed, to the
  row's own address: `address` names the 1–2 `text` columns it may go to (the holder's, and the
  friend it is offered to).
- **Verified.** The link opens a `verified` session, and the key's entries may change the row
  within their `writable` list; every entry on the key is read at `level: "verified"`. A link that
  opens nothing (stopped, expired, renewed) answers `410` `LINK_EXPIRED`.
- **Bound to its address.** When the address it was sent to changes, the sessions it opened stop.
  An entry whose change writes one of the `address` columns must [renew](#codes-that-renew) the
  link's code on that change: `rules.code.renew.on` `{ "column": "<address>", "changed": true }`.
  No browser writes the link's own column, its `expires` or its `stopped`.

`newLink: { "column", "kind" }` on an entry that reads a signed-in person's rows (`claimedBy`) lets
the person ask for a fresh link: `POST /api/v1/public/records/<ref>/<id>/new-link`. The row's own
link gets a new code, which stops every session the old one opened, and the new link is emailed as
the app's outbox message `kind`, sent once per code. The outbox needs a `repeatKey` column, a link
to the table, and its recipient table must be the `claimedBy` table. Only a verified sign-in may
ask, five times a day per row; a second ask within a minute changes nothing; when the email cannot
go, the answer is `503` `PUBLIC_CODE_UNAVAILABLE`. See
[Guests, their details and their own links](/guides/apps/identity-and-own-links/).

On a row's own-link entry, `newLink` makes another own link of the row again ("Send it again" for a
confirmation email): `column` is a code another key opens this table by with `own: true`, never the
entry's own. The email goes to the row's own address, as the outbox's other messages about the row,
and the asking session stays open. The address is the one the kind's own producer uses, read from
the row, and no entry may let a guest change it. Here `when: { "where": [conditions] }` is required
(it is optional on a signed-in entry): the ask goes only while the row holds every condition, and
never while that link is stopped; otherwise it is refused `409` `PUBLIC_WRITE_REFUSED`, with nothing
made, sent or counted. Besides 5 a day per row, it is 5 a day per mailbox over the whole table.

### Delete my details

`forget` on an identity entry that signs people in by email lets a person delete their details
(`DELETE /api/v1/public/account`, with a code confirmed or a link pressed in the last ten minutes,
else `403` `PUBLIC_CODE_STEP_UP`).

```json
"forget": { "columns": ["name", "email", "phone"], "stamp": "forgotten_at", "links": true }
```

`columns` lists 1–16 nullable columns of the person's row that are emptied, the address they sign
in with among them; never the key, nor a column Adminium decides. `stamp` is a nullable
`timestamptz` written with the time they were forgotten. With `"links": true`, every own link of the
rows the person holds is renewed first and the sessions those links opened are ended (a device
learns it by the `x-adminium-session-ended: forgotten` header, once); if that cannot be done,
nothing is forgotten. A message about a forgotten person is not sent, even one queued before they
asked. Every session the person holds can also be ended without forgetting anything:
`POST /api/v1/public/session/revoke-all`.

With `"copies": true` (Adminium 0.3.71 or later), the same delete also empties the person's copies
that [`people[].copies`](#people) declares with a `via` link to them, in the transaction that empties
their own row. A row is found by that link alone, so a row that merely holds the same typed address
stays as it is. A table with `keep` stays whole. The rows are written directly: no state moves, no
booking is judged again, and no mail or rule runs. The manifest is refused when no copy of the person
has a `via`.

`choices` (Adminium 0.4.14 or later) lets the person say what becomes of what they made: 2–4 answers
by name (`a–z`, digits, `-`, `_`), each a list of 1–12 tables. The delete takes `{ "choice": "<name>" }`
and is refused without one (`400` `PUBLIC_FORGET_CHOICE`). See
[what becomes of what they made](/guides/apps/identity-and-own-links/#what-becomes-of-what-they-made).

| Key | Meaning |
|---|---|
| `table` | A table of the app. Every choice names the same ones. Never one the law keeps, nor one whose rows count somewhere else (`booking`, `capacity`, a payable, `memberships`, the outbox). |
| `by` | The link that says whose a row is: an `fk` to the identity's table. |
| `self` | `true` in place of `by`: the person's own row. |
| `empty` | 1–16 columns to empty: nullable ones, texts, `json`. A file column's files are deleted. Never a key, a link, the state or a column Adminium decides. |
| `set` | 1–8 columns to set: a value of an `enum` (the state too), or `true`/`false` for a `bool`. No move is judged. |
| `unlink` | `true` to empty the link as well; it must be nullable. |

### Download my data

`"download": true` on an identity entry that signs people in by email lets a person download what
the install keeps about them (`GET /api/v1/public/account/data`, `downloadMyData()` in the client),
with a code confirmed or a link pressed in the last ten minutes, else `403` `PUBLIC_CODE_STEP_UP`.
The answer is a `.zip` with a JSON and a CSV file per kind of record: what the privacy download in
Admin finds under the person's proved address, within this app's install only (their own row,
the rows that name them, what the consent log holds of them), without the rows that carry another
person's name. It is never kept by a browser or a
cache, and the audit keeps the counts, never the rows. Needs Adminium 0.4.0-rc.17 (the word
`publicAccess.download`).

### The enrol door

`enrol` on a person's own read of their enrolments (`claimedBy`, level `verified`, `GET`) opens
`POST /api/v1/public/enrol/<ref>/<target key>` with `{ "way": "free" }`, `{ "way": "credit",
"membership"?: "<member row key>" }` or `{ "way": "membership", "membership"?: "<member row key>" }`
(`enrol(ref, id, input)` in the public client). Adminium
writes the rows a course's gate reads, with its own values; a browser names the course and the way
and nothing else.

| Field | Rule |
|---|---|
| `target` | `{ "column", "where"? }`: this table's link to what is enrolled into, and what that row must hold for any way (a draft course is not there: `404`). |
| `person` | Conditions on the person's own row, each met, or nothing is written (`reason: "person"`). |
| `values` | Values every enrolment the door writes holds (`{ "state": "active" }`). An enrolment already there that no longer holds them (ended by the school) is refused (`exists`). |
| `at` | A moment or date column of the enrolment stamped now. |
| `free` | `{ "where", "values"? }`: the target row's conditions for a free enrolment, and its values. |
| `credit` | `{ "where", "membership": { "table" }, "plan": { "table", "credits", "where"? }, "unlocks": { "table", "by", "target", "membership", "period", "where"? }, "cover"?: { "table", "plan", "column" }, "values"? }`. A credit of a membership of the person's own, current and live (a test one while they rehearse), of the app's member table, whose plan holds `plan.where` and (with `cover`) names the target, with fewer of this month's `unlocks` (`period` `YYYY-MM` on the venue's clock, holding `unlocks.where`) than the plan's `credits`. The credit row is written, then the enrolment if there is none; a credit already opening the target spends nothing; of two racing for the last credit, the later is taken back. |
| `membership` | `{ "where"?, "membership": { "table", "column" }, "plan": { "table", "where"? }, "cover"?: { "table", "plan", "column" }, "everything"?: { "column", "in" }, "values"? }`, with `cover`, `everything` or both. A membership of the person's own, current and live (a test one while they rehearse), of the app's member table, whose plan holds `plan.where` and opens the target: every target when the plan row's `everything.column` holds one of `everything.in` (`"covers": "all"`), or the targets the plans' link table `cover` names for it (a collection). The enrolment is written with `values` and names that membership's member row in `membership.column` (a link to the member table, which no value fills). One already held by an ended membership is tied to the current one; one held another way is answered as it is. A plan that opens nothing this way (one that gives credits, left out by `plan.where`) is `plan`; no current membership of the person's own (a key of somebody else's is none) is `membership`. Needs Adminium 0.4.2 (the word `publicAccess.enrol.membership`). |

Conditions are `{ "column", "in": [...] }` or `{ "column", "empty": true/false }`. The person and
the target are `unique` together on the table. A gate source on the table that would open on the
credit way's enrolment by itself (with no membership behind it) is refused at install: the credit
row opens the course, and only while its membership is current. A gate source that would open on
the membership way's enrolment by its values alone is refused too: it opens on one only through a
`member` condition on the column that names the membership (`{ "column": "membership_id", "member":
{ "table": "memberships" } }`), so a member who stops paying loses the course at once, the enrolment
and their progress kept. The entry's `requireSetting` and
`requirePayments` hold for the door (`403 PUBLIC_SWITCHED_OFF`). An enrolment already there is answered (`200`,
`created: false`). A refusal is `409 PUBLIC_ENROL_REFUSED` with `params.reason` `way`, `person`,
`membership`, `plan`, `credits` or `exists`. See [Course gates](/guides/apps/course-gates/#enrolling-from-the-page-the-enrol-door).
Needs Adminium 0.4.0-rc.19 (the word `publicAccess.enrol`).

### Reads for a signed-in guest

An entry with a `level` and no `claim`, `claimedBy` or `visibleWith` reads its table's rows (within
its filters) for a signed-in session of its key alone, never for a stranger: a hotel's rate cards
shown to a guest who has booked. It only reads, lists what it shows in `select`, and says the
`level` its key's sessions are.

### Withheld columns

`withhold` leaves some columns out of a row for some readers: a ticket sent on to a friend keeps
its code from the buyer who sent it, and tickets of an order not yet paid show no code at all.

```json
"withhold": { "columns": ["code", "holder_email"], "unlessHolder": "holder_customer_id",
              "when": { "linked": [{ "via": "order_id",
                                     "where": [{ "column": "status", "in": ["held", "awaiting_transfer"] }] }] } }
```

| Field | Rule |
|---|---|
| `columns` | 1–8 columns of the entry's `select`, each once. |
| `unlessHolder` | On rows read through a parent (`visibleWith` or `claimedBy`): a foreign key to the person the key signs in. The columns are left out while it names someone other than the reader. |
| `when` | `{ "where"?, "linked"? }`: the columns are left out while the row, or a row one of its links points at, meets the conditions. |

A withhold names `unlessHolder`, `when`, or both; either one holding leaves the columns out. A
`when` holds for readers of the key the declaring entry is served through; mail and documents drawn
for a person read as the `customer` key, and a message to an address column as the row's own link
whose `address` names that column. A reader of no key at all (a document drawn for nobody) meets
every `when` about the row's state, and none declared through a row's own-link key. On a row's own
link, which names nobody, a withhold says `when` alone. No browser writes a column a withhold's
conditions read.

The columns are left out of every public read of the table, whichever entry declared the rule:
lists, one row, a change's reply, a replayed create, files, emails (values, rows and QR codes) and
documents. Filtering, searching or sorting by one is refused `400` `PUBLIC_QUERY_REFUSED`; a file
in one is served to its holder only; an email's `joins` and a document's lists never name one.

### Limits on a guest's change

`limits` holds a change a guest makes, signed in or not, on a `PATCH` entry: a ticket sent on to
a friend's address.

```json
"limits": { "perValue": { "columns": ["pending_email"], "n": 5 }, "plainText": ["pending_name"] }
```

`perValue` (`{ "columns", "n" }`, 1–4 `text` columns, 1–20) allows each value at most `n` changes a
day that write it: an address a ticket is sent on to. `plainText` lists 1–8 writable `text` columns
that hold plain text only: letters, spaces and sentence punctuation (Latin, CJK and Arabic), up to
80 characters, no digits, no web address (a known ending such as `.com`, or a `/`) and no `@`
handle; "Mary.Ann", "J.R.R. Tolkien" and "St. John" pass. A column given as
`{ "column", "digits", "max" }` takes up to `digits` (1–4) digits and `max` (at most 200)
characters. A stranger's create's
[`plainText`](#limits-on-a-strangers-create) is the same rule. A limit names `perValue`, `plainText`, or both. Over a limit is `409`
`PUBLIC_LIMIT_REACHED`; a value that is not plain text is `400` `PUBLIC_WRITE_REFUSED`.

### Codes that unlock rows

`unlockBy` makes an entry's rows readable only with a code that unlocks them: a presale code that
reveals its hidden ticket type.

```json
{ "table": "ticket_types", "methods": ["GET"], "select": ["id", "name", "price"],
  "unlockBy": { "table": "presale_codes", "column": "code", "link": "ticket_type_id",
                "where": [{ "column": "active", "eq": true }] } }
```

A row of `table` whose `column` holds the typed code, and whose `link` points at the entry's row,
unlocks it. `column` is compared as a [typed code](#typed-codes) (`normalize: "code"`, or a `code`
column) and finds one row; `where` takes the same conditions as a lookup's. The entry only reads,
and is its own entry: no claim, no parent, not an availability entry. The code travels in the
`x-adminium-code` request header, never in the address: `?code=` is refused `400`
`PUBLIC_QUERY_REFUSED`.

A row may also open with **its own code** — a gift card's balance, read by whoever types the
card's code:

```json
{ "table": "cards", "methods": ["GET"], "select": ["balance"],
  "unlockBy": { "header": true, "column": "code", "self": true, "length": 12,
                "where": [{ "column": "status", "eq": "active" }] } }
```

`column` is a code column of the entry's own table, and the entry never shows it. `length` is
needed, 10 to 16: the code is all that keeps a stranger from the row, and a shorter one is found
by trying. A typed code of any other length — counted without the column's own prefix — opens
nothing and is never looked up. A wrong code here is counted apart from wrong discount codes: five a minute for a
visitor, sixty for the key. Needs Adminium 0.3.18.

### Pictures

`pictures` lists 1–4 image columns any visitor may see through the rows an entry reads: a dish's
photo on the menu, a room type's picture.

```json
{ "table": "menu_items", "methods": ["GET"], "select": ["id", "name", "price", "photo"], "pictures": ["photo"] }
```

Each is a `text` column with `semantic: "image"` (a picture column's `file` rule beside it, or none), in `select`, never writable, never personal or
kept from readers, and not one of the entry's `files`. The entry only reads rows, on the app's
`customer` key. A picture is served at `GET /api/v1/public/pictures/…` only for the row it is
attached to, cleaned once and kept beside its file, and only up to 5 MiB (5242880 bytes). So a
column listed here takes no larger file: an upload or a chosen file above 5 MiB is refused, saying
customers see the column's pictures, whatever the column's own `maxBytes` says. A `file` rule with a
larger `maxBytes` is a warning. See
[Pictures on public pages](/guides/apps/public-pictures/).

On an entry read at level `verified` with a `claimedBy`, a `visibleWith` or `holds`, the same word
shows the pictures to **signed-in people only**: whoever may read the row, for as long as they may.
There a column may also be `json` with a `file` rule that takes only pictures (the photos of a post).

```json
{ "table": "posts", "methods": ["GET"], "level": "verified", "select": ["id", "title", "photos"],
  "holds": { "membership": { "table": "memberships" } }, "pictures": ["photos"] }
```

The page asks `POST /api/v1/public/picture-links/{ref}` for addresses, each also in a small size.
See [Pictures only members see](/guides/apps/public-pictures/#pictures-only-members-see). Needs
Adminium 0.4.14.

### Guests' uploads

A guest may upload a file into a file column (a customer's logo, a print job's artwork) when the
column's [`file`](#files-in-a-column) rule says what a guest may send, and a public entry that writes the
column lists it in `uploads`. Needs Adminium 0.3.43.

```json
{ "ref": "artwork", "type": "text", "maxLength": 64, "nullable": true,
  "rules": { "file": { "accept": ["pdf", "jpeg", "png", "tiff"], "maxBytes": 104857600,
    "upload": { "kinds": ["pdf", "jpg", "png", "tiff"], "maxBytes": 104857600 } } } }
```

```json
{ "table": "orders", "methods": ["POST"], "writable": ["email"], "humanCheck": true,
  "children": { "order_lines": { "via": "order_id", "writable": ["product_id", "artwork"], "uploads": ["artwork"], "max": 20 } } }
```

| `file.upload` field | Rule |
|---|---|
| `kinds` | 1–6 of `jpg`, `png`, `pdf`, `text`, `tiff`, `svg`, and from Adminium 0.4.0-rc.16 (`file.guestKinds`) `office` (a Word, Excel or PowerPoint file), `zip`, `mp3`, `m4a`, `wav` and `ogg`, each a kind the column's `accept` names (`jpg` is `jpeg`). Judged by the file's bytes. A guest's file other than a picture or a recording is handed back only as a download. |
| `maxBytes` | The most bytes of one file, 1024 up to the column's `maxBytes`. |
| `maxCount` | A `json` column only: how many files one write may name, up to the column's `maxCount` (absent: one). |

1. The page sends the file: `POST /api/v1/public/uploads?ref=<entry>&column=<column>&name=<name>`,
   the body the file itself. A child row's column is `<child>.<column>` (`order_lines.artwork`). A
   guest with no session sends one proof of work for each file; a guest signed in to the entry needs
   none. The reply's `data.id` is the upload's id. See [the REST API](/reference/rest-api/#a-guests-file-for-a-column).
2. The page writes the id into the column: in the create (and its child rows) or in a change of a
   row the guest is signed in to. In a `json` column it is one item of the list; a change sends the
   whole list, the files the row already holds kept beside the new one (a learner adding a file to
   a draft hand-in). A list reads back as an array on every database.
3. Once the write is saved, the file is the row's own, as a staff upload is: staff open it on the
   record, a guest reads it through [`files`](#public-access) where the entry offers it, it goes to
   the bin when the row lets go of it, and an erasure of the person removes it.

An upload waits a day for the write that names it, and is then thrown away. Only the column it was
uploaded for takes it, through any address, so a phone that moves from Wi-Fi to mobile data still
names it. A write that names another column's upload, an upload past its day or one already taken
is refused `400 PUBLIC_WRITE_REFUSED` with the column and `reason: "file-not-here"`; one of a kind
the rule does not take is `file-type`, one too large `file-too-large`, more than `maxCount`
`too-many-files`. A refused write lets its uploads wait again.

The owner sets how much room guests' files take, in Settings: `publicUploads.quotaBytes` (2 GB of
files waiting to be attached), shared with forms' files by `publicUploads.columnsShare` (half each by
default), and from one network address a day `publicUploads.perAddressDaily` files (30) and
`publicUploads.perAddressDailyBytes` bytes (500 MB). Past one, an upload is refused and every Super
Admin is told once an hour, naming which space is full. Pages for 100 MB files need the proxy to let
them through: see [Behind a reverse proxy](/self-hosting/reverse-proxy/#large-uploads).

A guest's SVG (a customer's logo) is kept only as Adminium writes it again from its own reading of
the file, and refused (`kind`, saying what it holds) when it is more than a drawing: see
[Cleaned SVG](/guides/apps/public-assets/#cleaned-svg). It stays private: handed back only as a
download, never drawn on a page, and a column guests upload into is never an entry's
[`assets`](#assets). Models and fonts (`glb`, `stl`, `3mf`, `woff2`) are no guest's to upload.

On iPhones a picture is HEIC, which is not taken: give the file input an `accept` naming
`image/jpeg` and `image/png` (not `image/*`), and iOS converts it as it is chosen.

### An add-on's rows, read through a person's own row

An app's people may read rows of an add-on's table that their own row of the app links: an affiliate
signed in to the app reads their own Earnings lines. The add-on lets the table be read (its
`publicRead`), and the app says through which of its rows (`publicReads`, beside `publicAccess`).
Needs Adminium 0.4.1 on both sides (the words `table.publicRead` and `publicReads`).

```json
"publicReads": [
  { "addOn": "earnings", "table": "lines", "select": ["on", "label", "amount", "currency"],
    "through": { "table": "affiliates", "link": "payee_id", "via": "payee_id" } }
]
```

| Key | Rule |
|---|---|
| `addOn` | An add-on the app names (`addOns.requires` or `suggests`). |
| `table` | Its table, by its own short name. The add-on's `publicRead` must let it be read. |
| `select` | 1–32 columns shown, each among the add-on's `publicRead.columns`. |
| `through.table` | The app's table whose row the session reads: one entry on the app's key reads it, and it is a signed-in person's own (`claim`, `claimedBy` or `visibleWith`), never a list anyone reads. |
| `through.link` | That table's link into the add-on (`rules.addOnLink`): the add-on's row it names. No public entry may write it. |
| `through.via` | The add-on table's link that names the same row: the add-on's `publicRead.via`. |
| `through.entry` | The entry's `name`, when more than one reads `through.table` on the key. |

A row is read only where the session reads the app's row (its claim and every condition of that
entry, read again at each request) and that row's `link` names the row the add-on's `via` names. It
only reads: a write is refused. A payee id typed into a filter narrows within what is reached, never
past it; a link the business moves moves what is read with it. The read rides the app's key while
the add-on is attached to the app, switched on and installed here, and lets the table be read: it
leaves the key when the add-on is switched off or removed, or an update stops letting it be read,
and is made again when the add-on comes back (with public access allowed). One that cannot be made
(a column the add-on does not let be read, links that name rows of different tables) is left out
and said, never stopping the app or the add-on.

### Assets

`assets` lists 1–8 file columns whose files any visitor's browser may load through the rows an
entry reads: a product's preview model a 3D viewer fetches, its print model, the shop's font, the
SVG pieces a book nook is cut from.

```json
{ "table": "products", "methods": ["GET"], "select": ["id", "name", "preview", "pieces"],
  "filters": [{ "column": "published", "op": "eq", "value": true }], "assets": ["preview", "pieces"] }
```

Each is a column with a [`file` rule](#files-in-a-column) whose `accept` names only `glb`, `stl`,
`3mf`, `woff2` and `svg` (a `json` column holds a list), in `select`, never writable, never
personal or kept from readers, and neither one of the entry's `files` nor its `pictures`. The entry
only reads rows, for every visitor, on the app's `customer` key. A file is served at
`GET /api/v1/public/assets/…` only for the row it is attached to, as it was kept (each was read whole
or cleaned as it was uploaded), and only up to its kind's size: a model 30 MiB, a font or an SVG
2 MiB. A column listed here takes no larger file of that kind, whatever its own `maxBytes` says.
A column a guest uploads into (an entry's `uploads`) is never one of them.
`/public/config` gives the base as `assets`, and each entry's asset columns. Needs Adminium 0.3.43.
See [Models, fonts and SVG pieces on public pages](/guides/apps/public-assets/).

### Media

`media` lists 1–8 file columns a page plays in a `<video>`, an `<audio>` or a `<track>`: a lesson's
film, a recorded class, its captions.

```json
{ "table": "lessons", "methods": ["GET"], "select": ["id", "title", "film", "captions"],
  "claimedBy": { "table": "students", "column": "student_id" }, "media": ["film", "captions"] }
```

Each is a `text` column with a [`file` rule](#files-in-a-column), in `select` and never writable.
On an entry a person signs in to (a `claim`, `claimedBy`, `visibleWith` or `holds`) a film plays
for a session only. On any other entry it plays for anyone, and that entry only reads rows, on the
app's `customer` key, with no `unlockBy` or `level`, and its media columns are never personal, kept
from readers or uploaded into by guests.

A player sends no header, so a page asks for a link first:
`POST /api/v1/public/media/{ref}/{rowId}/{column}`, with the key and the person's session, for the
file the column of that row names, read as `GET /public/files` reads it. The reply's `data.path` is set as
the player's source on the API's origin; it lasts the film's length and half an hour (three hours
when its length is unknown), and is refused once the session ends, the key is revoked, the entry
stops playing the column, the person may no longer read the row (a membership that ended, a row
hidden; from 0.4.14) or the file leaves the row. A link the player is refused for (`410
PUBLIC_MEDIA_EXPIRED`, `401 PUBLIC_MEDIA_SESSION_ENDED`) is asked for again, and played from the
second it reached. The page keeps a person's place with `PUT /public/media/positions` every half
minute or so, and reads it back with `GET /public/media/positions`. See
[the REST API](/reference/rest-api/#films-recordings-and-captions). Needs Adminium 0.4.0-rc.16.

A film kept on a video service (YouTube, Vimeo, Bunny, Mux, Wistia, Loom, Cloudflare Stream)
plays in that service's own player in a frame. The owner switches each on in Admin › Settings ›
Video players (`PUT /api/v1/settings/media`, `{ "players": ["vimeo"] }`); a customer page Adminium
serves frames only the players switched on (within half a minute of the switch), and loads media
from this server and its file stores.

A media column may instead hold a film kept by a streaming video service the server's operator
set up (`ADMINIUM_VIDEO_URL`, Adminium Video on adminium.app; needs Adminium 0.4.8). The editor
asks `POST /api/v1/video/uploads` (`connectionId`, `table`, `column`, `recordId`) for an upload
address, sends the file there with a `PUT`, and writes the reply's `id` (`vid_…`) into the column.
The column takes only a film uploaded for that record. The link's reply then says
`"kind": "provider"`: its `state` is `processing` until the service has made the film, and once
`ready` its `hlsUrl` is the film's HLS address with a token the server signed, until `expiresAt`.
Ask again before then and play on from the second reached. `thumbnailUrl` is the film's picture and
`storyboardUrl` its small pictures for the time bar (WebVTT). A file's link says `"kind": "file"`.

A film no record holds any more (its record took another or was deleted, or the upload was never
saved) is taken off the service by the daily files sweep, `files.unattachedHours` (a day) after the
sweep first found it so. The service may keep it some days longer as "recently deleted".

A video already kept as a file (one Adminium Studio rendered, one uploaded before) goes to the
service by a pull link instead: `POST /api/v1/video/from-file` with the same fields and the file's
`fileId`. The service fetches the file itself, by a presigned address when the file is in a
bucket, else by a link to this server signed for that file and an hour (this needs
`ADMINIUM_PUBLIC_ORIGIN`). The reply's `id` goes into the column the same way.

The public client's player does all of this for one column of one row
(`@adminium/public-client/player`, with `@videojs/html` 10 in the app's own build):
`mountPlayer(element, { client, target: { ref, rowId, column }, captions, title })` plays a file or
an HLS film in Video.js's default skin (quality, speed, captions, keyboard keys, screen-reader
labels, pictures over the time bar), says "being prepared", "hours used up" or "signed out" in the page's language, renews the
link before it ends, and keeps the person's place.

### Availability

An `availability` entry on a table with a [`capacity`](#capacity) answers by the limit's kind:

| Kind | A page asks | The answer |
|---|---|---|
| `slot` | A day (or a run of days) and a party | Each slot, free or full. |
| `parent` | The pools under a row (`under`: a column of the pool's rows, such as an event's ticket types) | Each pool, on sale or sold out. |
| `night` | Arrival and departure, and the guests | Each pool that has a room on every night. |

| Field | Rule |
|---|---|
| `rule` | Which of the table's limits it answers, 0–2 (absent: the first). |
| `showLeft` | `{ "below": n }` or `{ "belowShare": 1–100 }`: say how many are left, but only when little is (below a number, or a share of the pool). A parent or night limit only. |
| `under` | A parent limit only: the column of the pool's rows a page asks by. |

A night rule counting one unit per row (`size: 1`) has no pool to answer. A slot rule whose
`amount` is a column needs that column's `validation.max`: a party asked about is capped at it, or
a page asking ever larger parties would learn how full each time is. Parent and night answers read
the pool's rows, so the key also needs a plain read entry on the pool's table. Rows of the
session's own open hold are left out of a count when asked (`exclude`); ids outside the session
are ignored. A code that unlocks a hidden pool travels in the `x-adminium-code` header. For the
query parameters, see the [REST API](/reference/rest-api/).

An entry may instead be answered by an add-on: `"words": "<add-on key>:<words id>"` names one of
its [stock words](#stock-words), and each row asked about is `in`, `low` or `out`. The add-on is one
the manifest names.

### Limits on what one person makes

`perPerson` limits how many rows one signed-in person makes through an entry (from 0.4.14):

```json
{ "table": "posts", "methods": ["GET", "POST"], "level": "verified",
  "claimedBy": { "table": "people", "column": "person_id" },
  "perPerson": { "hour": 20, "day": 100 } }
```

`hour` (1–1000) is the last 60 minutes and `day` (1–5000) the last 24 hours; give one or both. The
count belongs to the person's own row, so a second device or a new sign-in shares it, and to the
table: another entry of the key that makes the same rows is held to it too, by the smallest number
any of them says, and so are rows made as `children` of another create, each counted. A guardian who
writes for a child counts as the child. A create that is refused, a retry of one that went through,
and a quote count nothing. The check warns where an entry without a sign-in makes the same rows with
no limit of its own.

Over it, the create is refused `409` `PUBLIC_LIMIT_REACHED` with `params.per`, `hour` or `day`. The
entry needs `POST` and a sign-in (`claimedBy`, `visibleWith`, `holds` or `level`), and takes no
`BATCH`, `enrol` or `book`. Where a session is optional, `perPerson` counts who is signed in and
`anonymous` counts who is not. `anonymous` counts on an entry that always needs a sign-in are never
reached, and the check warns of them.

### Limits on a stranger's create

`anonymous` limits a create that nobody signed in for: an entry with no claim at all, or an
optional `claimedBy` create made with no session. It needs `POST`.

| Field | Rule |
|---|---|
| `perValue` | `{ "columns", "n" }`: at most `n` (1–20) creates a day for one phone number or address in any of these `text` columns (1–4), through any key or page. A phone number counts by its last nine digits, and an address in lower case, so two spellings of one number are one number. |
| `perKeyHour` | At most this many (1–1000) such creates an hour through the key, from everyone. |
| `perIpHour` | At most this many (1–60) such creates an hour through this entry from one visitor (an IPv6 subscriber's whole /64). Every visitor is held to 60 an hour on any key; this only lowers it. |
| `plainText` | 1–8 `text` columns that hold plain text only: letters, spaces and sentence punctuation (Latin, CJK such as `，。` and Arabic such as `،`), up to 80 characters, with no digits and no web or email address in its common forms (a known ending such as `.com`); "Mary.Ann", "J.R.R. Tolkien" and "K.Y.Ng" pass. A column given as `{ "column": "note", "digits": 4, "max": 140 }` takes up to `digits` (1–4) digits in all and up to `max` (at most 200) characters ([Plain text](/guides/apps/identity-and-own-links/#plain-text)). The same rule as a [guest's change](#limits-on-a-guests-change), held on every create (signed in or not) and on every change that writes the column. |

A create over a limit is refused with `PUBLIC_LIMIT_REACHED`, and one that breaks `plainText` with
`PUBLIC_WRITE_REFUSED`. A single create refused for another reason (the slot was taken) does not
count, except against the visitor's hour. A [create with child rows](#a-create-with-its-child-rows)
gives its charge back only when a value the guest typed was refused; any other refusal of the whole
write (sold out, busy, a changed price) keeps it. A [quote](#dry-runs-price-checks-and-retries) is
never charged.

An entry anyone may call (no claim, no parent, or a create a session is optional on) may not
`select` a personal column: one marked `personal`, or one whose name the install reads as personal
data (an address, a phone number, a birth date, a person's name on a table of people).
See [Limits on a stranger's create](/guides/apps/public-access/#limits-on-a-strangers-create).

`requireSetting` switches an entry off from the settings row: while one of its bools is false,
writes through the entry are refused with `PUBLIC_SWITCHED_OFF`. With `"when": "anonymous"`, the
switch holds only for a create with no session, so a found patient can still book while new
patients are turned away; it is allowed only on an optional `claimedBy` entry. With `"in"`, the
setting is a choice (an `enum` of the settings table) and the entry is open only while it holds one
of those values: a hotel's booking entry that takes no payment names `"in": ["nothing", "optional"]`,
and the one that sends the guest to pay names `"in": ["optional", "required"]`. A switch is read
from the settings table and trusted for 15 seconds. No row, no column or a failed read counts as
off. See [Switches in the settings row](/guides/apps/public-access/#switches-in-the-settings-row).

`requirePayments` opens an entry by whether the app takes payments online for its table right now,
as `GET /public/payments/available` answers it (the app's payable switched on, a service live, the
pay address reachable, payments not paused): `"on"` only while it does, `"off"` only while it does
not. With `requireSetting` both must hold. A hotel that asks guests to pay as they book declares
three booking entries — unpaid with `"in": ["nothing", "optional"]`; unpaid with `"in": ["required"]`
and `"requirePayments": "off"`; and one that starts the stay in its paying state (`defaults`, from
[`states.starts`](#states)) with `"in": ["required"]`, `"requirePayments": "on"` and `pay: true` — so
while paying is required and possible the only booking a caller can make waits for its payment,
and while payments are off the hotel books as it always did. Keep the state column out of these
creates' `writable`: which state a booking starts in is the entry's, not the caller's. Someone who manages payments
rehearsing the app's checkout sees payments on, for them alone.

### publicKeys

`publicKeys` declares browser keys besides `customer`, keyed by a kebab-case name of up to 32
characters. Such a key is never published on the customer side. The staff side is handed it, in
its `surface-config.json` under `publicKeys`, only when the person signed in holds the key's role.
Every request on the key must then carry that same staff sign-in, from the same origin, with the
CSRF token on a write. A token copied out of the page opens nothing on its own.

```json
"publicKeys": {
  "kiosk": { "requiresStaff": { "role": "kiosk" },
             "enabledBy": { "table": "settings", "column": "kiosk_on" } }
},
"roles": [
  { "key": "kiosk", "name": "Check-in tablet", "screensOnly": true, "permissions": ["app:@:staff"] }
],
"publicAccess": [
  { "table": "patients", "key": "kiosk", "methods": ["GET"], "select": ["name"],
    "claim": { "match": ["surname", "date_of_birth"] } },
  { "table": "appointments", "key": "kiosk", "methods": ["GET", "PATCH"],
    "claimedBy": { "table": "patients", "column": "patient_id" },
    "filters": [{ "column": "starts_at", "op": "today" }],
    "select": ["id", "starts_at", "status"],
    "writable": ["status"], "writableValues": { "status": ["checked_in"] },
    "writableWhen": { "status": ["booked"], "starts_at": { "within": 60 } } }
]
```

| Field | Required | Rule |
|---|---|---|
| `requiresStaff` | yes, but see below | `{ "role" }`: one of the app's roles. It must be `screensOnly`, with no `cloneFrom` and no grant but `app:@:staff`, because the screen stands where anyone can walk up to it. |
| `enabledBy` | no | `{ "table", "column" }`: a bool of the settings table. While it is false the key answers `PUBLIC_KEY_OFF`. Read as `requireSetting` is, and trusted for 15 seconds. |
| `peak` | no | `{ "reads", "writes" }`: the key's own budget a minute at the app's peak (a show going on sale), from Adminium's own 3,000 reads and 300 writes up to five times that. Each visitor still gets a twelfth. Written at install, and changed by an update. |

`customer` is declared here only for its `peak`: `"customer": { "peak": { "reads": 9000, "writes":
600 } }`. At least one entry must name every other key. A request without
the right staff sign-in is refused with `PUBLIC_STAFF_REQUIRED`; a super-admin is refused too.
Claims through a staff-bound key ask no proof, and their sessions last 3 minutes. See
[A kiosk](/guides/apps/public-access/#a-kiosk).

A key with no `requiresStaff` is a **share key**: nobody signs it in, so it opens one row by its
[token](#a-persons-own-rows) to whoever holds the link, and reads nothing else. Its identity entry
claims `by: "token"`, and every entry on it is `GET` only, reaching the rest through
`visibleWith`:

```json
"publicKeys": { "handover": {} },
"publicAccess": [
  { "table": "projects", "key": "handover", "methods": ["GET"], "select": ["name", "handover_file"],
    "claim": { "by": "token", "column": "share_token", "expires": "share_expires_on", "stopped": "share_stopped" },
    "files": ["handover_file"] },
  { "table": "deliverable_versions", "key": "handover", "methods": ["GET"], "select": ["v", "file"],
    "visibleWith": { "table": "projects", "via": "project_id" }, "files": ["file"] }
]
```

## Automations

`automations` lists up to 64 rules (more than 12 needs `minAdminiumVersion` `0.3.28`, more than 24 `0.3.38`, more than 32 `0.4.29`) an app or an add-on brings with it: "when a stock point falls
to its reorder level, write a request and tell the managers". A rule is written the way the
[rules page](/guides/automations/) stores one, a trigger and then a flow of steps. A manifest
that uses it sets `compatibility.minAdminiumVersion` to `0.3.18` or later.

```json
"automations": [{
  "key": "low-stock",
  "name": { "en-US": "Tell the managers when stock is low" },
  "enabled": true,
  "trigger": { "kind": "record", "event": "updated", "table": "stock_points", "changedColumn": "state",
               "when": [{ "left": { "field": "state" }, "op": "is", "right": "low" }] },
  "graph": { "version": 1, "nodes": [
    { "id": "t", "kind": "trigger", "title": "A stock point turns low" },
    { "id": "n", "kind": "action", "title": "Tell the managers",
      "action": { "kind": "notification", "to": { "roles": ["manager"] },
                  "title": { "en-US": "{{record.name}} is running low" } } }
  ] }
}]
```

| Field | Rule |
|---|---|
| `key` | kebab-case, up to 80 characters, unique in the manifest. It is how an update finds the rule it shipped before. |
| `name`, `description` | One text, or one per language with `en-US` among them. The install keeps the one the server speaks. So for a step's `title` and `sub`. A notice's `title` and `body` keep every language: each person is told [in their own language](#a-notice-in-the-readers-language). |
| `enabled` | Whether the rule is switched on when it is first installed. After that the owner's switch stands. |
| `trigger` | `{ "kind": "record", "event", "table", "changedColumn"?, "when"?, "watch"? }` with `event` one of `created`, `updated`, `deleted`; or `{ "kind": "schedule", "schedule", "forEach"? }`. A schedule is `{ "kind": "interval", "everyMinutes" }` (`"5"`, `"10"`, `"15"`, `"30"`, `"60"`) or `daily`, `weekly` (with `dayOfWeek`, 0 = Sunday) or `monthly` (with `dayOfMonth`, 1–28) at a `time` such as `"17:00"`. `forEach` is `{ "table", "where", "once" }`: the rows a run visits. `"watch": true` (needs Adminium 0.3.49) also notices rows written around Adminium (an import, the app's own code), by polling; without it, only what Adminium writes starts a run. |
| `module` | Optional. The [part](#parts) of the app the rule belongs to: it starts no run while that part is off. Needs Adminium 0.3.28. |
| `graph` | `{ "version": 1, "nodes" }`: up to 40 steps with unique ids, the trigger first and only once. A step is a `trigger`, an `action`, a `condition`, a `wait` (up to 30 days), a `stop`, or a `branch` with two branches of up to 20 steps. |

A step's action is one of nine:

| `kind` | Keys | What it does |
|---|---|---|
| `notification` | `to: { "roles" }`, `to: { "column", "lead"?, "else"? }` or `to: { "listed" }`, `title`, `body`?, `urgent`? | Tells everyone who holds one of the manifest's own roles **and can open the record**, or [the person on the row](#the-person-on-the-row), or [the lead of that person](#the-lead-of-the-person-on-the-row), or [the people listed on the row](#the-people-listed-on-the-row). `"urgent": true` tells them at once, also in their quiet hours. |
| `email` | `templateKey`, `to: { "kind": "field", "column" }`, `to: { "kind": "staff", "column" }` or `to: { "kind": "listed", "table" }` or `to: { "kind": "fixed" }`, `vars`?, `replyTo: { "staff": column }`?, `class`?, `purpose`? | Sends one of the manifest's own templates to the address a column of the record holds, to [the person on the row](#the-person-on-the-row), or one to each of [the people listed on the row](#the-people-listed-on-the-row). A mail to the record's address says `class`, [marketing or service](#marketing-or-service) (from `0.3.38`, always). `to: { "kind": "fixed" }` (needs Adminium 0.3.49) sends to addresses the owner types after the install: a file never carries one, and the rule arrives switched off. `purpose` (needs 0.3.49) is a marketing mail's reason to write, the consent purpose whose answer lets it go (newsletter when none is said). |
| `digest` | `templateKey`, `to: { "roles" }`, `sections`, `sendEmpty`? | Makes [a summary for each person](#a-summary-for-each-person) who holds one of the roles: their own rows, or theirs and those of the people they lead, read as they read. |
| `record.create` | `table`, `values`, `name`? | Adds a row of one of the manifest's tables. With a `name`, [the steps after it read the row it made](#a-row-a-step-makes). |
| `record.update` | `values` | Writes columns of the record. |
| `add-on.step` | `addOn`, `step`, `inputs` | Runs a [step an add-on gives](#steps-for-automations): the add-on's key, the step's key, and a text for each input. An add-on's own step is checked here; another add-on's is checked where the rule is installed, and fails by name while that add-on is not there. Needs `minAdminiumVersion` `0.3.22`. |
| `webhook` | `method`? (`POST`, `PUT`), `bodyKind`? (`json`, `text`, `slack`), `body`? (up to 8,000 characters, may carry `{{record.<column>}}`), `headerName`? | Calls a web address. The address and any header's value are never in a file: the step arrives empty and its rule switched off, for the owner to fill in after the install and turn on. Needs Adminium 0.3.49. |
| `document.render` | `document: { "table", "kind", "addOn"? }` | Draws one of the app's [documents](#documents) for the record: the document of `kind` on the rule's own table (and of `addOn`, when two draw that kind). Needs Adminium 0.3.49. |
| `text` | `templateKey`, `to: { "kind": "field", "column" }`, `vars`?, `notAfter`? | Sends one of the manifest's own [`textTemplates`](#texttemplates) to the number in a column of the record, as a service text, through the same send path as an outbox text. `notAfter` is a `timestamptz` column of the record: the text is never sent after that moment. `vars` fills placeholders the record does not. Needs Adminium 0.3.76. See ["Send text" in automations](/guides/texts/automations/). |

A value is a text, which may carry `{{record.<column>}}`, or `{ "now": true }`. It may also carry
[the record as it was](#the-record-as-it-was) and [the name of a person](#a-persons-name-and-the-records-address),
or be [a value of the settings row, or a day so many days on](#a-value-from-the-settings-row-and-a-day-so-many-days-on).

A mail never carries a `secret` column of its record, whoever it goes to: not to the address a
column holds, not to a person, not written as a date or an amount, not as it was. A personal
column goes in a mail to the address a column of the record holds (the mail goes to that person),
and in a mail to a person only when their role is shown that table's personal columns.

A notice is about its record, and its title and body carry the record's values. So a notice to
roles, or to people listed by hand in the dashboard, goes only to those of them whose roles **open
the record**: they read its table, and the row is among the rows they reach. A sales manager whose
reach is her own team is not told of another team's quote. Nobody left is a line in the run's log
(`notified 0 people`), not a failure. A notice about a row that was removed goes only to those
whose read of its table is not limited to some rows, since a removed row cannot be read again to
ask. A rule that runs for no record (a clock with no rows to visit) tells everybody it names.
Each of them is told the record **as they read it**: a column their role is not shown is empty in
their notice (`{{record.<column>}}`, `{{was.<column>}}` and the name a staff column names alike),
so give such a placeholder a backup, `{{record.cost|-}}`.

### A notice in the reader's language

A notice's `title` and `body` may each be given in several languages, `en-US` among them, as an
email template's `locales` are. The install keeps them all on the rule, beside the text in the
server's language, and each person is told in their own language as the notice is written: their
language's text (`de-DE`), else another of the same language (`de-AT` reads `de-DE`), else the
rule's own text in the server's language. Their bell shows what they were told, and an email
copy of the notice says the same. A notice already in the bell keeps the words it was told in when
the person later changes language.

```json
{ "kind": "notification", "to": { "roles": ["manager"] },
  "title": { "en-US": "{{record.name}} is running low", "de-DE": "{{record.name}} wird knapp" },
  "body": { "en-US": "Order more.", "de-DE": "Bitte nachbestellen." } }
```

A title and a body both given in several languages give the same ones (a reader is never told half
a notice in theirs); one text on either side is the same for everybody. Each language's text is
held to the same placeholders. The rules page shows that a step carries other languages; a title or
message changed there is one text for everybody from then on. Needs Adminium 0.3.35 to be told per
language; an older server tells everybody in its default language.

### The lead of the person on the row

```json
{ "kind": "notification", "to": { "column": "asked_by_id", "lead": true, "else": { "roles": ["admin"] } },
  "title": { "en-US": "Quote {{record.number}} needs your approval" } }
```

With `"lead": true` the notice goes not to the person the staff column names but to **whoever
leads a team that person is in** (Settings → Teams), never to the person themselves, and only to a
lead who can open the record. When there is none (she is in no team, she leads her own team and
nobody leads her, or her lead's roles do not reach the record) the holders of the `else` roles who
can open the record are told instead, again never the person. A notice to a lead without `else`
tells nobody then, and the run's log says so: a second step to the roles tells them every time,
so the roles hear once when there is a lead and once when there is none (Adminium 0.3.35,
`automations.leadAlone`; a release before refused it). `else` also works without `lead`: a record whose column
names nobody then tells those roles instead of nobody. A team she leads herself, alone or with
others, leads her not: a co-lead of her own team is not told as her lead. Needs Adminium 0.3.28.

### The people listed on the row

```json
{ "kind": "notification", "to": { "listed": "crew_members" }, "urgent": true,
  "title": { "en-US": "Your day sheet changed: {{record.what}} at {{record.start_time}}" } }
```

`listed` names a table that lists people against the rule's record: one of the record's table's
[`belongs` ways](#whose-a-row-is) reads `through` it (a deal's `deal_members`, a visit's crew
through `crew_members`, a deal's owner's `covers`). The step tells the people that listing names
for the record **when it runs**, each once; a dated listing (`from`, `to`) counts on the business's
day, so a cover that ended or has not begun names nobody. On an e-mail step, `"to": { "kind":
"listed", "table": "deal_members" }` sends one mail to each of them, in their own language, and may
carry [`{{recordUrl}}`](#a-persons-name-and-the-records-address).

**Being listed is no right to be told.** Of the people listed, only those who sign in (not
suspended, not only invited, not a sample person) and whose own roles **open the record** at that
moment are told: they read its table, and the row is among the rows they reach. A fitter on a crew
whose role reads no visit, a marketer listed on a deal, a rep who has since lost her role, an
account manager whose role reads won deals only, listed on an open one: none of them hears. A
record that lists nobody, or nobody who may be told, is a line in the run's log, not a failure.
The validator refuses a table the record's ways do not read through, and a rule that runs for no
record. At most 100 people are told through one listing of one record; a listing that names more
fails the step by name. Needs Adminium 0.3.28.

### The record as it was

A rule run when its record is updated may read the record as it was **before** the change:
`{{was.<column>}}`, in a notice, in a value a step writes, and in the template its e-mail sends.

```json
"trigger": { "kind": "record", "event": "updated", "table": "deals", "changedColumn": "stage" },
"graph": { "version": 1, "nodes": [
  { "id": "t", "kind": "trigger", "title": "A deal moves" },
  { "id": "k", "kind": "action", "title": "Keep where it came from",
    "action": { "kind": "record.update", "values": { "came_from": "{{was.stage}}" } } }
] }
```

It follows the record's own rules: a personal column only in an e-mail, a secret never, and a mail
writes a date or an amount as it writes the record's. A rule run when a row is made or removed, or
by the clock, has no "as it was", and the validator refuses `{{was.*}}` there. Of the row as it
was, the run keeps only the columns its steps and its e-mails' templates read, never a secret one;
they are never shown in Workflow Logs, and are dropped when the run ends, or when it cannot go on.
Needs Adminium 0.3.28.

### A person's name, and the record's address

`{{<staff column>.name}}` is the name of the person a [staff column](#whose-a-row-is) names, as
Adminium keeps it: `{{asked_by_id.name}}`, `{{record.owner_id.name}}`, or one link further
`{{deal_id.owner_id.name}}`. A column that names nobody, or somebody since removed, writes nothing,
so give it a backup: `{{asked_by_id.name|nobody}}`. A staff column is never a link to another
table, whatever its name: `rep_id` beside a `reps` table names a person, not a rep's row.

An e-mail step sent to a person (`"to": { "kind": "staff", … }`) may carry the record's address,
`{{recordUrl}}`: the address a notice's e-mail button gives, the app's own screen for the record
when the person's roles open it, on the operator's host. Somebody who cannot open the record gets
no address, so give it a backup or tie its block to it. A step's own `vars` never set it. A mail to
an address a column holds has no `{{recordUrl}}`; the validator refuses it there. Both need
Adminium 0.3.28.

### The person on the row

A notice's `to: { "column": "owner_id" }` and an email's `to: { "kind": "staff", "column":
"owner_id" }` tell the person a [staff column](#whose-a-row-is) of the rule's record names. One
link further is allowed: `"deal_id.owner_id"` on a follow-up is the owner of the deal the
follow-up is on. The column must be a staff column; the validator refuses any other.

A record that names nobody there (a deal with no owner yet, an empty link, a person since removed
or suspended) tells nobody, and the run goes on: its log says who was not there. That is not a
failure. Nor does it tell somebody who **cannot open the record**: an approver named on a deal
whose roles do not read deals, or reach other people's only, is neither told nor mailed. A notice
then tells its `else` roles (those of them who can open it); without them, and for an email
always, the log says so. An email to a person goes to the address they sign in with, in their
language, and waits for the end of their quiet hours like a notice does. It reads the record as
they do: a column their role is not shown is empty, and a personal column is there only for
somebody shown that table's personal columns.

An email step may also say where a reply goes: `"replyTo": { "staff": "owner_id" }`, or one link
further, `"deal_id.owner_id"`. The mail then carries the sign-in address of that person as its
Reply-To, whoever it is sent to. It follows the rules of [A reply to the rep](#a-reply-to-the-rep),
and a rule has no house address to fall back on: with nobody there, the mail goes without a
Reply-To. Needs Adminium 0.3.28.

### An amount of time the business sets

A relative condition (`within_next`, `within_last`, `more_than_ago`, `more_than_ahead`) may read its
amount from a whole-number column of the app's settings row (the row of that table with the
lowest key):

```json
{ "left": { "field": "last_activity_at" }, "op": "more_than_ago",
  "right": { "amount": 7, "unit": "days", "setting": { "table": "settings", "column": "nudge_quiet_days" } } }
```

"Quiet for more than `settings.nudge_quiet_days` days": the number is read at each tick of a
rule by the clock (in `forEach.where`) and as a run reaches a condition step, so a change on the
app's Settings screen counts from the next tick. `amount` is the number used while the setting holds
none from 1 to 3650 (empty, 0, a text). A trigger's own `when`, a summary's sections and a count do
not read settings; the validator refuses one there, and a column that is not a whole number.
Which rows a rule visits tells what the number is, so it is read like any other table a rule
reads: a secret or personal column, and a [private](#whose-a-row-is) table, are refused (as is a
private table whose rows a condition counts), and somebody who saves such a rule in the dashboard
must read the table the number is kept in. A run reads it as a rule reads the connection: a table
made private since holds nothing, and `amount` is used. Needs Adminium 0.3.28.

### A value from the settings row, and a day so many days on

A value a `record.create` or `record.update` step writes may be read from the app's settings row,
or be a day so many days after a date of the record. An aftercare call 28 days after a job is
signed off, owned by the person the business names on its Settings screen:

```json
{ "kind": "record.create", "table": "follow_ups", "values": {
    "job_id": "{{record.job_id}}",
    "owner_id": { "setting": { "table": "settings", "column": "aftercare_owner_id" } },
    "due_at": { "daysAfter": { "column": "signed_at", "days": 28,
                               "setting": { "table": "settings", "column": "aftercare_days" }, "at": "09:00" } },
    "kind": "aftercare", "text": "Aftercare call" } }
```

| Value | What it writes |
|---|---|
| `{ "setting": { "table", "column" } }` | What that column of the settings row (the row of that table with the lowest key) holds when the step runs. Into a staff column, from a staff column only, and only somebody who signs in: a setting that names nobody, somebody since removed or suspended, leaves the value empty, and the run's log says so. Any other column takes it from a column of its own type. `"else": { "staff": "<column>" }` beside it names, for a staff column, the person to write instead: a staff column of the rule's record, or one link further (`deal_id.owner_id`), again only somebody who signs in (the rep who sold the job, when nobody is named for aftercare). Needs Adminium 0.3.29 (`automations.settingElse`). One exception, for the [sample](#sample-people): on a run about a sample row, a sample person may be written too, by the setting or by `else` (a sample job's sign-off books its aftercare call for the sample rep who sold it); on a real row a sample person is nobody. Adminium 0.3.35. |
| `{ "daysAfter": { "column" or "now", "days", "setting"?, "at"? } }` | A day `days` (0–3650) after a `date` or `timestamptz` column of the rule's record, or after the run (`"now": true`), counted on the business's calendar (the connection's time zone). `setting`: a whole-number column of the settings row whose number is used while it holds one from 1 to 3650 (else `days`: an empty setting or a 0 is none). Written into a `date` column as the day; into a `timestamptz` column at `at` (`"HH:MM"`) on the business's clock, else at the wall time it counts from (midnight for a date), so a call booked at 09:30 is due at 09:30 after the clocks change. A record whose date is empty leaves the value empty, and the log says so. |

A value is no way to read a table. The settings are read as a rule reads the connection, when the
step runs: a [private](#whose-a-row-is) table, a `secret` or a personal column are refused by the
validator and when a rule is saved, and a rule stored before holds nothing from one; so is a day
counted from a secret or personal date of the record, which it would tell. Somebody who
saves such a rule in the dashboard must read the table the setting is kept in. A clock with no rows
to visit has no record to count from: `"now": true` only. Both need Adminium 0.3.28
(`automations.settingValue`, `automations.daysAfter`).

### Once per spell

`forEach.once` is `false` (every time the rule runs), `true` (once ever, for each row) or
`"per-spell"`: once for each time the row **starts** to meet the conditions. A deal that has gone
quiet is told to its owner once; when somebody works on it and it goes quiet again a month later,
its owner is told again. Adminium keeps, for each rule and row, whether the row met the conditions
at the last look. A rule whose `forEach` is changed ends every spell, so a row that still matches is told once more.

### Quiet hours and urgent

Each person may set, under their own notification settings, quiet hours for each weekday on their
own clock, and the day and time their summaries are sent. A notice that arrives in quiet hours is
in the app at once and its email waits for the hours to end; so does a rule's email to a person.
`"urgent": true` on a notice is not held (a change to today's day sheet), and neither is a kind
of notice the person marked "always tell me". A person who chose no time zone is read on the
business's. Where one window ends as the next begins (Friday evening into a Saturday that is
quiet all day), what is held waits for the end of the last of them.

Two switches are kept beside these (`quietOn` and `summariesOn` on
`/api/v1/me/notification-schedule`). Quiet hours switched off hold nothing, and keep their hours
for when they are switched on again. Summaries switched off are "not me": no rule's `digest` step
makes this person one, whichever of its roles they hold, and one already waiting for its hour is
not sent; the day and time are kept. A summary the person asks for themselves
(`POST /api/v1/me/summaries/{ruleId}/send`) is still sent. A write that leaves either switch out
leaves it as it was.

### A summary for each person

```json
{ "kind": "digest", "templateKey": "crm-week", "to": { "roles": ["rep", "sales-manager"] },
  "sections": [
    { "key": "open", "table": "deals", "owner": "owner_id",
      "where": [{ "left": { "field": "state" }, "op": "is", "right": "open" }],
      "orderBy": { "column": "expected_close" }, "limit": 20 }
  ] }
```

The step runs in a rule by the clock with no `forEach`. For each person who holds one of the
roles it queues one email, sent at the day and time that person chose (at once for a person who
chose none). When it is sent, each section is read **as that person**: the rows of `table` whose
`owner` staff column names them, that meet `where`, among the rows their roles reach and with the
columns their roles show. A manager who reads every deal still gets a summary of their own; a
person who lost the role between the run and the send gets none; a person with nothing in any
section gets no email unless `"sendEmpty": true`. A summary that is waiting for its hour is not sent
once its rule is switched off or deleted, or its part is off. `{{count.<section>}}` is how many rows
there are, also when the section lists fewer.

The template draws each section with a rows block that names it, `{ "block": "email.rows",
"data": { "section": "open", "row": { "title": "{{row.name}}" }, "empty": "…" } }`, and may read
`{{name}}`, `{{appName}}`, `{{ruleName}}`, `{{readAt}}` and `{{count.<section>}}`. Up to 6 sections
of up to 50 rows. The validator refuses a section whose `owner` is not a staff column (or that names none, but for
`"reach": "readable"`, below), a section no
rows block draws, and a rows block that names no section.

#### A section of a team, with sums, a line a person and target cover

Four more words on a section, each read from Adminium 0.3.28 (and `within`, below, from 0.3.35):

```json
{ "key": "reps", "table": "deals", "owner": "owner_id",
  "reach": "team",
  "where": [{ "left": { "field": "state" }, "op": "is", "right": "open" }],
  "sum": ["amount", "weighted_value"],
  "by": "owner",
  "target": { "table": "targets", "owner": "rep_id", "column": "amount", "year": "year", "of": "weighted_value" } }
```

| Key | What it does |
|---|---|
| `"reach": "team"` | The rows whose `owner` is the person **or somebody they lead when the summary is sent** (the other members of every team they lead). Default `"own"`. There is no `"all"`: somebody whose role reads every row still gets their own, or their team's. Somebody who leads nobody gets their own. |
| `"reach": "readable"` | Every row of `table` the person's roles reach, whoever's it is: the section names no `owner` (an office's count of the whole school's new enrolments; a teacher holding the same role counts their own courses'). It is the reader's reach exactly, never wider than a list they open; a table their roles do not read lists and counts nothing. No `by` and no `target`. From Adminium 0.4.0-rc.20 (the word `digest.readable`). |
| `"sum": [columns]` | Up to 4 number columns, each added up by the database over **every** row of the section, not over the rows it lists: `{{sum.<section>.<column>}}`, written as money where the column is money and as a number otherwise. A section with no row sums to 0. |
| `"by": "owner"` | The section lists one line a person instead of one a row, by name: `{{row.owner}}` (their name in Adminium), `{{row.count}}`, `{{row.sum.<column>}}`, and with a `target`, `{{row.target}}` and `{{row.cover}}`. Such a section has no `orderBy`; `limit` is the most lines. |
| `"target"` | What the sum `of` is measured against: `column` of the rows of `table` whose `owner` staff column names the same people. `year`, a whole-number column, keeps only the rows of the calendar year the business is in. Fills `{{target.<section>}}` and `{{cover.<section>}}` (the sum as a share of the target, a whole percentage), and each line's own. |

#### A section of this year, or of the last days

`"within"` holds a section to the rows whose date column falls in the **current calendar year**, or
in the **last N days**, on the business's calendar (the connection's time zone), from Adminium 0.3.35:

```json
{ "key": "won", "table": "deals", "owner": "owner_id",
  "where": [{ "left": { "field": "state" }, "op": "is", "right": "won" }],
  "within": { "column": "closed_on", "this": "year" }, "sum": ["amount"] }
```

| Form | The rows it keeps |
|---|---|
| `{ "column": <col>, "this": "year" }` | From the business's midnight on 1 January of the year it is in when the rule runs, to the next 1 January. A summary made at 01:00 on 1 January in Auckland counts the new year, whatever the server's clock says. |
| `{ "column": <col>, "lastDays": N }` | Today and the N − 1 days before it, each a whole day on the business's calendar (1 to 366). `"lastDays": 7` made on a Monday is that Monday and the six days before it. |
| `"orEmpty": true`, beside either | The rows whose column is empty count too: `{ "column": "closed_on", "this": "year", "orEmpty": true }` with `state` not `lost` is the open deals and the ones won this year (a cover). |

The column is a `date` or a `timestamptz` of the section's table; a date is compared with the
business's days, a moment with the instants its midnights begin. Like every condition of a section,
it is counted from when the rule ran (a summary held for its reader's hour counts the same days),
and its rows, counts and sums are the reader's own reach. The validator refuses a column that is
not a date, and any other form.

**Everything is the reader's own reach or nothing.** Each figure is read through the same row limit
and the same columns as a list the person opens: a sum is never of a row they could not open, a
line never names somebody whose rows they do not reach, and a target is read through their reach
of the targets' table (their own for a rep, their team's for a manager whose role reads the
team's). A figure that cannot be answered for a person is **left out, never written as zero**:

- a column their role does not show is not added up, and nothing is measured by it;
- a section that chooses or sorts rows by a column their role does not show lists nothing and
  counts nothing;
- rows in more than one currency (a `currency` column) have no single sum;
- a person with no target they reach has no `{{row.target}}` and no `{{row.cover}}`, and the
  section has no `{{cover.<section>}}` while anybody whose rows are in its sum has none.

So a template writes `{{target.<section>}}` and `{{cover.<section>}}` with a backup
(`{{cover.reps|not set}}`) or in a block tied to them with `showWhen`: the validator refuses them
bare. It also refuses a sum of a column that is not a number, a `target.of` that is not one of
the section's sums, a `target.owner` that is not a staff column, and a line of a `"by": "owner"`
section that reads a column of a row.

#### When the figures were read, and "send me mine now"

A summary may wait hours for the end of its reader's quiet hours. Every summary therefore says the
moment its figures were read, in the reader's language and on the business's clock: where the
template writes `{{readAt}}`, or as a last line ("Figures read on …") when it does not.

A signed-in person asks for their own summary with `POST /api/v1/me/summaries/{ruleId}/send`
(`GET /api/v1/me/summaries` lists the rules that make them one). It takes no body: the rule's own
sections, read as that person at that moment, sent to their own address, also when nothing is in
any section and also while the rule is switched off. Three an hour for each person and rule. A
rule that is not there and a rule that writes to roles the person does not hold answer the same
`404`.

#### What a summary does not do

- It never reads "all rows", and it has no section without an `owner` column: whose a row is in a
  summary is that one staff column, not every way of the table's `belongs`. A rep who covers for a
  colleague, or helps on a colleague's deal, reads those deals on the screen and does not get them
  in their summary.
- "The people they lead" is read when the summary is sent, not when the rule ran: somebody moved
  out of a team, and a manager who stopped leading it, are out of the next summary.
- It reads no private table, no column through a link, and no count of related rows.
- It adds no two sections together and divides no sum by another: one sum, one target. A figure
  made of two conditions (booked plus weighted) is a column of the table, or two figures.
- A line a person has only people with a row in the section or a target; it sorts by name.
- It keeps no copy: the job that makes it holds the rule's sections and the person's id, and the
  mail's own job holds the mail sealed. A summary job cannot be queued by hand.
- "This week" is still counted from when the rule ran, whatever hour the person reads it.

### A row a step makes

A `record.create` step with `"name": "contact"` keeps the row it made, and every step after it may
read `{{steps.contact.<column>}}`: an enquiry makes a contact, then a deal for that contact, then
a follow-up on that deal, in one rule. The row is kept in the run's stored trace, so it is still
there after a `wait`.

A notice, or a mail to a person, carries what **that person** reads of the row: nothing of it for
somebody whose roles do not read its table or reach that row (a costing made for an approver, told
to the deal's owner), and nothing of a column their role is not shown. A personal or secret column
of the row is never kept for the steps after.

A `{{steps.…}}` that names a row no step before it makes, or a column that row's table has not,
is refused by the validator and when a rule is saved. A run that reaches a step whose row was not
made (it was made on the other side of a branch) stops there and fails by name: the text is never
written with the braces left in. A test run makes no rows; it reads a stand-in and says so.

A manifest knows nothing of the install it lands on, so a shipped rule differs from one drawn on
the rules page in three ways:

- Tables are the manifest's own, by their short names. It names no connection and no time zone: a
  rule by the clock runs on the database's zone, else the server's.
- A notice goes to the manifest's own roles and an email to a column of the record: never a fixed
  address, a user, a web address or a document.
- An email's template carries no document and no block marked `withAttachment`, `onlyWith` or
  `onlyWithout`: those are the outbox's.

A condition is `{ "left", "op", "right"? }`. `left` is `{ "field" }`, a column of the record, or
`{ "count": { "table", "matchColumn", "equalsField", "where"? } }`, a count of related rows. On a
yes/no column only `is` and `is_not` are allowed, with `"true"` or `"false"`. A count cannot be
used in a schedule's `forEach.where`: keep the count in a [rollup](#totals-and-balances)
column and compare that. A `changedColumn` that is a total Adminium settles after the save needs
a formula column over it with `"announce": true`. A rule that visits each row `once` needs a
condition that picks the row.

Each rule is installed with the app or add-on and listed on the rules page under "From your
add-ons" or "From your apps". The owner may switch it, test it and copy it; a shipped rule itself
is never edited or deleted there (`409` `AUTOMATION_MANAGED`). An update rewrites a rule nobody
changed, keeping the owner's switch, and removes one the new version no longer ships. While its
add-on is switched off a rule is skipped. Uninstalling removes the shipped rules.

Whether each of an app's own rules is switched on can be read by the app's own people, for a
screen that depends on one: see
[Whether a rule is switched on](/guides/apps/building-a-side/#whether-a-rule-is-switched-on).

## Sample data

`sampleData` points at a file of demo rows inside the package:

```json
"sampleData": { "file": "seeds/visits.sample.json" }
```

The file must be in `seeds/` and end in `.json`. `skipWhenShared` (`{ "table", "skip": [1–50
table refs] }`) leaves the listed tables' sample rows out when `table` is a [shared
table](#shared-tables) another installed app uses and it already holds real rows (rows no app's
sample added): a venue's real menu never gains sample dishes, nor sample orders of them. The list
must include every table that links to a skipped one. After installing, the operator can add the
sample data in one step and later remove it. Removal shows a preview first. It keeps every sample row the
operator's own records still point at and, if they choose, the rows they have changed since.

### Sample members

An app that sells [memberships](/guides/memberships/) may give its demo members whose staff
actions work: with `"memberships": true` in `sampleData`, each member row the sample adds (of a
member table the app's `memberships` maps) is recorded as Adminium's own **test** membership, as
the row reads — its customer, plan, status (by the word's status map), paid-through day, renewal
and trial — and each period row the sample adds that names it becomes one of its periods (its kind,
days, amount and state, by the word's state map). A sample membership is paid by link: a sample has
no card. Credits a period gives are the sample's own rows (a credit unlock naming the member row by
its `@ref`).

```json
"sampleData": { "file": "seeds/school.sample.json", "memberships": true }
```

Each is made on the day its row says the person joined (Adminium 0.4.11): the moment the terms were
accepted (`legal.acceptedAt`), else its start, else the first day of its first period. The 14 days
to withdraw and a minimum term count from there. A sign-up still `pending`, or a row that names no
such day, is made when the sample is added.

A test membership is never renewed, charged or mailed by the daily run, and opens a members-only
entry only to a person rehearsing. A row that does not read (no plan, a status the map does not
name, a customer who holds one there already) is left as a row and said in the server's log.
"Remove sample data" ends each with its member row. Needs a `memberships` entry, and Adminium
0.4.0-rc.17 (the word `sampleData.memberships`).

### Sample people

A sample business has people: a rep per pipeline, a crew per van. `people` and `teams` say who
they are, and a sample row names one with [`{ "@person": "<key>" }`](#sample-data):

```json
"sampleData": {
  "file": "seeds/crm.sample.json",
  "people": [
    { "key": "dana", "name": "Dana Whitlock", "email": "dana@meridian.example", "role": "rep" },
    { "key": "ivy", "name": "Ivy Sandoval", "role": "sales-manager" }
  ],
  "teams": [{ "name": "Sales", "lead": "ivy", "members": ["dana"] }]
}
```

| Field | Rule |
|---|---|
| `people` | 1–200 of `{ "key", "name", "email"?, "role"? }`. `key` is lower-case letters, digits, `_` and `-`, at most 40, and listed once. `role` is the key of one of this app's own [`roles`](#roles). `email` is shown beside the name and never mailed; where it is left out, or somebody already has it, Adminium gives the person an address of its own (`dana.crm@sample.invalid`). |
| `teams` | 1–50 of `{ "name", "lead"?, "members" }`: the people of one team, by key. `lead` leads it, so a role limited to [its team's rows](#whose-a-row-is) reaches the members' rows. A team name the operator already uses is left to them: the sample's team is made beside it as "Sales (sample)". |

"Add sample data" makes each person a staff member marked as a **sample person**: no password and
no way to get one, nothing is ever mailed to them, and nothing about them is changed by hand. They
are listed on the Team page under their own status and are in no other count. "Remove sample
data" takes them and their teams away, but for a person a row that stays still names (a deal the
operator made and gave to a sample rep): that person stays until the row names somebody else, and
the next "Add sample data" takes them back instead of making a second one. An add-on's manifest
takes neither field. Needs Adminium 0.3.28.

A rule hands a row to nobody who cannot sign in, so a rule's write that names a person from the
[settings row or the record](#a-value-from-the-settings-row-and-a-day-so-many-days-on) leaves a sample person out, with one exception: when
the row the run is about is a sample row, it may name a sample person (a sample job's sign-off books
its aftercare call for the sample rep who sold it). A real row is never handed to a sample person.
The rows such a run creates are sample rows too: they are listed with the sample, and "Remove
sample data" takes them with the rest, and with them the sample row they hang off. A rule-made row
somebody has since written a row of their own under stays, as any sample row their records use
does, and a row a rule made from a real row is never listed. Adminium 0.3.35.

The file uses the `adminium.sample/1` format:

```json
{
  "format": "adminium.sample/1",
  "app": "visits",
  "tables": [
    { "ref": "clients", "rows": [{ "@label": "ada", "name": "Ada Byrne" }] },
    { "ref": "visits", "rows": [
      { "client_id": { "@ref": "ada" }, "starts_at": { "@day": 1, "@time": "09:30" },
        "note": { "@t": { "en-US": "First visit", "de-DE": "Erster Besuch" } } }
    ] }
  ]
}
```

| Field | Rule |
|---|---|
| `format` | Always `"adminium.sample/1"`. |
| `app` | The app's `key`. |
| `tables` | At least one `{ "ref", "rows" }`, each with 1–5000 rows, written in the order listed (parents first) and removed in reverse. Every `ref` and column must be declared in `requiredSchema`. |
| `assets` | Optional files for `@asset`: an object from a label to `{ "file": "seeds/…", "sha256": "<64 hex>" }`. |
| `weekAnchor` | Optional: the weekday (`mon` … `sun`) the sample was written for, which `@week` days count from. |

A row may carry an `@label` (letters, digits and `: . _ -`, unique in the file) so a later row can
point at it.

A column numbered [without gaps](#numbers-without-gaps) is spelled `null` in every sample row
(`"number_seq": null`); its `format` text is whatever the row gives (its own spelling, such as
`INV-S2041`), or empty. A sample row then
stays off the real series: the first real invoice is still number one. Adding the sample is
refused when a row leaves a gapless column out or gives it a number.

A series marked `"sample": true` is the exception, for numbers that are the app's own and no tax
document's (a job's `J-01`). Each sample row gives the column its number, with the `format` text
written the table's way (`"code_seq": 7, "code": "J-07"`), or `null` for a row with no number.
A number twice in one series is refused, and so is a text that does not match its number. The
next real row takes the number after the largest, and goes on from there once the sample is
removed.

A value is plain JSON, or one of these directives:

| Directive | Value |
|---|---|
| `{ "@ref": "<label>" }` | The key of an earlier row with that label. A link that may be empty may also name a [row further down the file](#rows-that-name-each-other). In an add-on's sample it may also be the label of one of the add-on's `seeds` rows (a unit the install wrote). In an app's sample, and in the file it ships for an add-on (`sampleData.addOns`), it may also be the label of one of the app's own `seeds` rows (a category the install wrote); a row the operator deleted since is not there, and the row naming it is left out. In a column, and anywhere inside a json value (a funnel's step, a page's link) down to 16 levels, where it is the key as text (`"7"`, not `7`): a json document names a row by a text key. A row whose key has several columns cannot be named inside json. |
| `{ "@person": "<key>" }` | One of the manifest's [sample people](#sample-people): the staff member made for that key. In a [staff column](#whose-a-row-is) or another text column that holds a staff member's id, and anywhere inside a json value (a saved filter that names a rep). Only in the app's own sample file, not in its rows for an add-on. |
| `{ "@ago": "PT19M" }` | An ISO 8601 duration before now. |
| `{ "@in": "PT20M", "@grid": 15 }` | An ISO 8601 duration after now. With `@grid`, rounded up to the next step of that many minutes on the venue's own clock, counted from its midnight (never past the next midnight): the first pickup slot at least 20 minutes away. |
| `{ "@in": "PT20M", "@slot": "orders" }` | The first open time of that table's [slot limit](#slot-limits) at least that far ahead: its hours, closures and pauses, on its grid, with room left after the sample's own rows placed so far; on the next open day when today has none, looking two weeks ahead, else the plain `@in` time. Not with `@grid`. |
| `{ "@day": -1, "@time": "09:30" }` | A wall time in the venue's time zone, a number of days from today (−366 to 366). |
| `{ "@day": 3 }` | A date: that many days from today, as the venue's calendar has it. For a `date` column. |
| `"@workdays": true` | Added to either `@day` form: the days count Monday to Friday only, and day 0 on a weekend is the Monday after. So the sample's busy day is never a Saturday. |
| `"@week": true` | Added to either `@day` form instead: the days count from the bundle's `weekAnchor` in the week nearest today (three days either way), so every date keeps the weekday it was written for: a weekend stay stays on a weekend, whatever day the sample is added on. Needs `weekAnchor`. |
| `{"@month": -2, "@dom": 14}` | A date in the venue's time zone: that day of the month, so many months back (`0` is this month). Add `"@time": "10:00"` for a time on that day. A day past the month's end is its last day, and a day that has not come yet is today (a time not yet come, now). Use it for history counted in calendar months: "this month" and "in May" read the same whether the sample is added on the 3rd or the 28th. |
| `{ "@t": { "en-US": "…" } }` | Text in the language of the person adding the sample. Keys are `xx` or `xx-XX`. In a column, and anywhere inside a json value down to 16 levels (a page's blocks in eight languages). |
| `{ "@rule": "<key>" }` | The id of the rule the file's own app or add-on ships under that key (its [`automations`](#automations)), as this install holds it: a rule's id is made at install, so a sample names it by its key. In a `text` column (a funnel's `rule_id`) and anywhere inside a json value down to 16 levels. A key with no such rule here (never shipped, or removed) is written as `null` and the server logs it; the rest of the sample goes in. |
| `{ "@asset": "<label>" }` | A file from `assets`, added to the Files library: a picture (`.png`, `.jpg`, `.webp`, `.gif`) for a picture column, an SVG or a model (`.svg`, `.glb`, `.stl`, `.3mf`) for a column of one product asset whose `accept` names its kind, or a PDF (`.pdf`) for a column of one download whose `accept` names `pdf` (a help article's manual: such a column takes no other file from a sample). Each is held to what an upload of it is held to: the column's `maxBytes`; an SVG written again by the cleaner, so a script or an `onload` is dropped and a `<foreignObject>` or a link out of the drawing refuses the sample; a model read whole and refused when it is not the kind its name says; a PDF refused when its first bytes are not a PDF's, and when it is larger than the installation takes a file (`files.maxBytes`); and the public cap of its kind (a model 30 MiB, an SVG 2 MiB). No font: a sample ships no `.woff2`. An app's rows for an add-on name their own `assets`, which leave with those rows. Needs Adminium 0.3.51 for an SVG or a model, and for files in an app's rows for an add-on, and 0.4.0 for a PDF: `adminium app check` asks for that floor when a sample ships one. |

Beside its `@label`, a row may carry the row directive `@byClock`, so that a sample day's
statuses match the time it is added at:

```json
{ "@label": "visit-2", "starts_at": { "@day": 0, "@time": "10:00", "@workdays": true },
  "status": "booked",
  "@byClock": { "at": "starts_at",
                "before": { "status": "seen" },
                "around": { "status": "checked_in" } } }
```

| Field | Rule |
|---|---|
| `at` | The row's time: the name of a column the row sets, or a `@day` with a `@time`. |
| `before` | Columns merged into the row when its time is more than half an hour before the moment the sample is added. |
| `around` | Columns merged when its time is within half an hour of it. |
| `after` | Columns merged when its time is later. |

Each set holds columns of the table, and may use directives. A set with `"@skip": true` leaves the
row out altogether: a payment for a visit that has not happened yet.

A row that lasts from one time to another (a stay) may carry `@byStay` instead, placing it by where
the adding moment falls against its two times:

```json
{ "@label": "stay-4", "arrive": { "@day": -1, "@week": true }, "depart": { "@day": 2, "@week": true },
  "status": "booked",
  "@byStay": { "from": "arrive", "to": "depart", "times": { "from": "15:00", "to": "11:00" },
               "during": { "status": "in_house" }, "after": { "status": "departed" } } }
```

| Field | Rule |
|---|---|
| `from`, `to` | The arrival and the departure: columns the row sets, or `@day`s. |
| `times` | `{ "from"?, "to"? }`: the wall times a date is read at (arriving from 15:00, leaving by 11:00); else its midnight. |
| `before`, `during`, `after` | Columns merged when the adding moment is before the stay, during it, or after it. |

A row takes one of `@byClock` and `@byStay`. A later `@ref` to a row a `@skip` left out fails.

#### Rows that name each other

A member names the mandate they pay by, and the mandate names its member. Whichever comes first in
the file points at a row that is not there yet:

```json
{ "ref": "people", "rows": [{ "@label": "ada", "name": "Ada", "mandate_id": { "@ref": "mandate:ada" } }] },
{ "ref": "mandates", "rows": [{ "@label": "mandate:ada", "person_id": { "@ref": "ada" } }] }
```

A `@ref` may name a later row of the same file where the column is a link (a `fk`, or an
[`addOnLink`](#column-rules)) that is `nullable`. The row is written with the link empty and
takes it as soon as the row it names is in, in the same transaction. It is then judged as a new row
is, with the link: a condition of the link that does not hold refuses the sample, and formulas and
copies are worked out again.

- The row must pass without the link too. A column another rule asks for (`requiredWhen`) cannot
  wait: list the row it names first.
- The link stays empty where the later row is left out (`@skip`), and on a settings row that was
  there already (`@onlyIfEmpty`).
- Not inside a json value, and not to the row itself.
- "Remove sample data" takes both rows.

Needs Adminium 0.4.17: `adminium app check` asks for that floor when a sample does this.

Every table that keeps totals is settled once all the sample rows are in, so a sample
visit's balance is right from the start. The totals so far are also settled before each table's
rows go in, so a row that copies a total from an earlier table (a stage invoice copying its quote's
subtotal) reads it worked out.

A row may also carry `"@onlyIfEmpty": true`, for a table that holds one row, such as the app's own
settings. The row is added only when the table is empty. When the operator already has a row there,
the sample leaves theirs alone, and a `@ref` to the sample row's label points at theirs.

Add `"@fillEmpty": true` beside it when the row that is already there should still take the
sample's values: a settings row the install wrote with its defaults ([`seeds`](#seeds-and-widgets))
gets the sample's depot name and address in the columns it holds nothing in. A column that holds a
value is never written over. "Remove sample data" empties those columns again where nobody
changed them since, and leaves the row.

A table of many rows the operator sets up themselves (a kitchen's opening hours, one row a
weekday) takes `"onlyIfEmpty": true` on the table instead: its rows go in only when the table holds
none, and otherwise all of them stay out. No row may `@ref` a row of such a table, since it may not
be written.

Adminium keeps track of the rows it added in a ledger table named `<key>_sample_data` (with `-` in
the key written as `_`), so avoid a table of that name.

## seeds and widgets

`seeds` are the rows an app's tables hold from the first second: the one row of its settings, its
list of reasons, its units. They are not demo rows; use [`sampleData`](#sample-data) for those.

```json
"seeds": [
  { "table": "settings", "rows": [{}] },
  { "table": "reasons", "rows": [
    { "@label": "late", "label": { "@t": { "en-US": "Late", "de-DE": "Verspätet" } } },
    { "label": "Damaged" }
  ] },
  { "table": "checks", "rows": [{ "name": "Call back", "reason_id": { "@ref": "late" } }] }
]
```

Each entry names one of the app's own tables and gives its rows inline (`rows`) or in a file of
the package (`"file": "seeds/reasons.json"`, a JSON list of rows), exactly one of the two. A table
is seeded with at most 200 rows.

- **When they are written.** Once, by the install, after the tables and their rules exist: a row
  gets its table's defaults, copies, formulas, numbers and codes like any new row, so `{}` is a row
  of defaults. All of an install's seeds go in one statement group: a refused row leaves none
  behind and the install stops at its `seeds` step (`APP_INSTALL_INCOMPLETE`); installing again
  takes it up from there.
- **Only into an empty table.** A table that already holds a row (tables kept from an earlier
  install, a table the owner filled) is left exactly as it is, and a row that points at a row left
  out that way is left out with it.
- **An update** writes the seeds of the tables that version brings and of no other: a table the
  version before already had is the owner's by now, empty or not.
- **They are the owner's rows afterwards.** "Remove sample data" never takes one, and the app's
  roles decide who may change them.
- **A value** is a plain value, `{ "@t": { "en-US": "…", "de-DE": "…" } }` (written in the
  installing person's language) or `{ "@ref": "<label>" }` (the key of an earlier seed row that
  carries `"@label"`). No other directive is read.
- **Not allowed:** a table built on an add-on's shape (the add-on numbers its own rows), a
  [private](#whose-a-row-is) table, and a value in a column that holds a staff member (a manifest
  does not know who works here; leave the column out).

An app's `seeds` are read from Adminium 0.3.28 on, so a manifest that has them sets
`compatibility.minAdminiumVersion` to `0.3.28` or later; earlier releases accepted the block and
wrote nothing. An add-on's `seeds` are described under [Add-on manifests](#add-on-manifests).

`widgets` (a list of `{ "id", "entry" }`) are accepted by the schema, but this release does not act
on them.

## A self-made app

An app whose publisher is `local` was made on an Adminium: in [a project folder](/projects/apps/),
or saved from a database with [Save as app](/guides/your-own-apps/save-as-app/). Such a file may
carry fields no released app does, because it describes a dashboard a person built by hand. Each is
refused in a manifest from any other publisher, and each needs Adminium 0.3.49, so the file sets
`compatibility.minAdminiumVersion` to at least `0.3.49` (Save as app does it for you).

### New in 0.3.49

Every field below needs `minAdminiumVersion` `0.3.49` or later. An older server then answers
"needs Adminium 0.3.49" instead of naming an unknown key.

| Field | Where | Who may use it |
|---|---|---|
| [`provenance`](#provenance), [`icon`](#icon) | top level | self-made apps only |
| [`apps.requires`](#appsrequires) | top level | self-made apps only |
| [`instance`](#instance) | top level | self-made apps only |
| [`reports`, `invoiceLayouts`, `scheduledReports`](#reports-invoicelayouts-and-scheduledreports) | top level | self-made apps only |
| [`payments`](#payments) | top level | `payables`: every app (Adminium 0.3.60 and later); `ways` and `payPage`: self-made apps only |
| [`envelope`, `views`](#a-pages-envelope-and-its-views) | a page | self-made apps only |
| [`name`, `schema`](#a-tables-real-name-and-schema) | a table | self-made apps only |
| [A column's own name](#columns-under-their-own-names) | a column's `ref` | self-made apps only |
| [`path`, `pagination`, `rateLimit`, `response`; `PUT`, `BATCH`, and `DELETE` beyond an add-on's own link](#public-access) | a public entry | self-made apps only |
| [`exclude`, `existingCustomers`, `switchedOff`](#tables) | a table | every app |
| [`time`](#column-types), [`precision`, `hidden`, `yesNo`, `relation`](#columns) | a column | every app |
| [`description`](#option-lists) | an option list's answer | every app |
| [`kind`, `category`, `brand`, `attachments`](#emailtemplates) | an email template | every app |
| [`watch`, `to: { "kind": "fixed" }`, `purpose`, `webhook`, `document.render`](#automations) | a rule | every app |
| [`options`, `trigger`, `deliver`](#documents) | a document | every app |
| [`instances`](#frontends) | a frontend | every app |
| [`scope`](#add-on-manifests) | the `addOn` block | add-ons |

### `provenance`

Where and when the file was saved:

```json
"provenance": {
  "lineage": "k3Vx9_Qp2mL8",
  "savedAt": "2026-11-01T09:30:00Z",
  "adminiumVersion": "0.3.49",
  "label": "Fernhill main",
  "workspaces": ["Fernhill Coffee"]
}
```

| Field | Required | Rule |
|---|---|---|
| `lineage` | yes | 8–64 letters, digits, `-` or `_`: a random id drawn at the app's first save and kept for every later version. Never an id of the server. |
| `savedAt` | yes | An ISO date-time with its offset. |
| `adminiumVersion` | yes | The Adminium that saved it. |
| `label` | no | 1–120 characters: the name the person gave the place it was made. Shown on the review ("Made at Fernhill main"). |
| `workspaces` | no | Up to 32 names of the [workspaces](/guides/workspaces/) its database was in. Shown as names only. |

The lineage is how a server tells one app from another under the same key. A newer version of the
same lineage installs as an update; a file of another lineage under a key this server already has
is refused (`LINEAGE_DIFFERS`), and a file is never installed back onto the database it was saved
from (`SAVED_FROM_HERE`).

### `icon`

A [Lucide](https://lucide.dev/icons/) icon name in kebab case (`coffee`, `shopping-bag`), at most 60
characters. Hosted apps and the app's page show it on the app's tile. A name the target cannot
draw falls back to the package icon.

### `remix`

An app made as a remix of a site template carries the template's credit. Adminium writes it when
the remix is made; you do not write it by hand. Sites and templates are on from Adminium 0.3.96,
unless the server starts with `ADMINIUM_EXPERIMENTAL_SITES=off`.

```json
"remix": {
  "from": { "key": "template-harbor-pizza", "version": "1.0.0", "name": "Harbor Pizza", "author": "Jo Baker", "reviewed": true }
}
```

| Field | Required | Rule |
|---|---|---|
| `from.key` | yes | The template's key, which starts `template-`. |
| `from.version` | yes | The template's version, strict semver. |
| `from.name` | yes | The template's name, 1–80 characters of plain words: no address, no markup, no hidden marks. |
| `from.author` | yes | Who published it, under the same rule. |
| `from.reviewed` | no | `true` when the template came from the catalog, which Adminium reviews. Left out for a template from a file. |

### A page's envelope and its views

A page a person changed by hand cannot be made again by the generator, so a self-made app carries
it whole:

| Field | Rule |
|---|---|
| `envelope` | `{ "v", "kind", "template", "config", "padding"?, "width"? }`: the page as the dashboard stores it, without its id, source, access or address. `template` must be the page's own `template`, and a page with an envelope has no `config` beside it. |
| `views` | 1–24 shared views, each `{ "v", "kind", "name", "isDefault"?, "config" }`: `kind` is `filters` (a list's saved state) or `layout` (a dashboard's arrangement), `name` is 1–120 characters and unique per kind, and each kind has at most one default. |

The install makes the page the target's own: it gives it a new id, source, access and address,
finds its tables through the app's refs (a table named any other way is refused), reads its column
facts from the target's database, and stamps it as untouched, so a later update may replace it
until someone edits it. Views are written as shared views. A page nobody changed travels without
an envelope, as an ordinary page entry.

### A table's real name and schema

A table's `ref` is the app's short name for it. A self-made app may give the table's real `name`
(`Order Lines`) beside it, and on Postgres its `schema` (`sales`). The install, the plan, every live
read and the uninstall then use that real table.

- A table that gives `name` or `schema` is never prefixed: a manifest with `"prefixed": true` gives
  neither.
- A name or schema is 1–63 bytes, has no dot, no NUL, no space at either end and no ` as ` between
  words, and does not start with `adminium_`.
- `schema` is for Postgres only. `information_schema` and every `pg_` schema are refused, and so is
  the schema of Adminium's own store (`TABLE_NAME_REFUSED`).
- Two tables whose real names differ only by upper and lower case are refused: MySQL and SQLite
  take them for one.

### Columns under their own names

In a self-made app, a column's `ref` may be the name it has in its own database: `orderDate`,
`Order Total`, `driver-name`. The column is created under that name, and every block of the file
names it the same way: pages, views, roles' column limits, rules, public entries and rows.

- A name starts with a letter or `_`, then holds letters, digits, `_`, `$`, `-` and spaces. It has
  no dot, no colon and no space at either end, so `24:00` still reads as a time.
- Two columns of a table whose names differ only by case are refused.
- A formula's `join` and the short path rules (a staff column, a night count) take names without
  spaces.
- Released apps and add-ons keep snake_case refs.

### `apps.requires`

The other apps this app needs on its database: a dashboard saved with pages on a released app's
tables names that app here rather than carrying it.

```json
"apps": {
  "requires": [{ "publisher": "adminium", "key": "point-of-sale", "range": ">=1.2.0",
                 "tables": ["orders", "order_lines"] }]
}
```

| Field | Required | Rule |
|---|---|---|
| `publisher` | yes | The required app's publisher id. Never `local`: `local` says where a file was made, not which app it is. |
| `key` | yes | The required app's key. Not this app's own, and named once. |
| `range` | no | A semver range (`>=1.1.0`, `^1.1.0`). Any version when absent. |
| `tables` | no | 1–64 of this app's own table refs that are the required app's tables. Each is named by one requirement at most. |

At most 8 requirements. The install needs each app already installed **on the same database**, by
the same publisher, at a version in `range` (`REQUIRED_APP_MISSING`, `REQUIRED_APP_PUBLISHER`,
`REQUIRED_APP_VERSION`, `REQUIRED_APP_TABLE`). It creates none of the `tables`: it uses the
required app's and records that it does, so uninstalling the required app is refused while this one
is installed there (`APP_REQUIRED_BY`).

### `instance`

The part of the file that is the whole server's: its look and words. It is applied only when the
person installing ticks it, and only by someone who may manage server settings. What it replaced is
recorded, so the app's page can put it back.

```json
"instance": {
  "branding": { "appName": "Fernhill", "accent": "teal",
                "logo": { "file": "instance/logo.png", "sha256": "…" } },
  "languages": { "enabled": ["en_US", "de_DE"], "default": "en_US" },
  "wording": [{ "locale": "en_US", "namespace": "common", "key": "nav.home", "value": "Today" }],
  "systemEmails": [{ "key": "user-invite", "locale": "en_US", "content": { … } }],
  "settings": { "privacy.businessName": "Fernhill Coffee Ltd" }
}
```

| Field | Rule |
|---|---|
| `branding` | `appName` (1–60), `showVersion`, `theme` (`light`, `dark`, `system`), `accent` (`indigo`, `blue`, `teal`, `violet`, `rose`, `red`, `orange`, `black`), `density` (`comfortable`, `compact`), and `logo` and `favicon` as files of the package, each `{ "file", "sha256" }`. |
| `languages` | `enabled` (1–40 language ids such as `en_US`, each once) and `default`, which must be one of them. A language the target does not have is not switched on. |
| `wording` | 1–5,000 changed interface words, each `{ "locale", "namespace", "key", "value" }`, each changed once. A blank value is a word left out on purpose. |
| `systemEmails` | Edited system emails, each `{ "key", "locale", "content" }`, each edited once. `key` is one of `password-reset`, `user-invite`, `notification`, `document-ready`, `booking-confirmation`, `sign-in-code`, `email-changed`, `email-change-confirm`, `sign-in-link`, `details-deleted`, `payment-link`, `payment-receipt`, `sign-up-confirm`, and `text-marketing-confirm` (the mail that asks a person to confirm marketing texts; Adminium 0.3.76). The review shows each one's changes and every place its links go, each ticked on its own. |
| `settings` | From an allow-list only: `assistant.name`, `privacy.businessName`, `privacy.noticeUrl` (`https` only) and `email.postalAddress`. Any other setting is refused by name. |

It carries something, or it is left out. It never carries any part of a setting that holds a
secret (the mail server, the assistant's key), people, keys or rows.

### `reports`, `invoiceLayouts` and `scheduledReports`

What the report builder and the invoice editor made, and reports sent on a schedule. Up to 32 of
each, each with a kebab-case `key` (up to 80 characters) unique in its block and a `name` (1–120).

| Block | Each entry |
|---|---|
| `reports` | `kind` (`report`, the default, or `template`), `status` (`draft`, `sent`, `live`), and `body`: the builder's document as it stores it, at most 4 MiB. |
| `invoiceLayouts` | `topic` (`recurring`, `services`, `receipts`, `sales`, `logistics`, `other`), `lang` (`en`, `de`, `fr`, `es`, `pt`, `ja`), and `body`, at most 4 MiB. A design, never an issued invoice. |
| `scheduledReports` | `page` (one of the app's page refs), `schedule` (`{ "frequency": "daily" \| "weekly" \| "monthly", "dayOfWeek"?, "dayOfMonth"?, "time": "08:00" }`; a weekly one names its day, 0 = Sunday, and a monthly one its day of the month), and `format` (`pdf`, `png`). |

Who receives a scheduled report never travels: it arrives switched off with nobody on it, for the
owner to choose.

### `payments`

Which tables take payments, and how. Never a key, a bank account or a contact: those are the
owner's to give after the install.

Any app may carry `payables` (Adminium 0.3.60 and later). A catalog app's payables arrive switched
off: installing or updating it asks for no payments right, and someone who manages payments switches
the app on in Payments. Each is checked at install as the payments screen checks a mapping (money
columns, the currency's decimals, the way-to-pay values, a unique reference), on tables the app made
itself, never one shared with another app or made by hand; one that fails is not made. An update that
changes how an app's money lands switches it off again and tells the payment managers. Its payments
table's reference is a text column marked `unique`, and no public entry writes it or the columns a
payment fills (`provider`, `approvalCode`, `last4`). `ways` and `payPage` stay a self-made file's.

What Adminium guards in the payments table, whoever writes (staff, an API key, the app's own code):

- **A row taken online** (a payment service took it: Adminium's attempt for it was recorded into this
  row and names the service's charge) is the payment's whole: only the
  payment makes it and only a refund changes it. Nobody edits any of its columns — its amount, service,
  approval code, last four — nor voids or deletes it (`403 TABLE_FORBIDDEN`, `reason: online-payment`).
- **The reference**, **`refundedElsewhere`**, **`country`** and **`fee`** are filled by Adminium alone,
  on any row (`reason: payment-column`); so are a refund table's `providerRef` and `state` stamps.
- **A dated money events table** (`events`, below) is Adminium's whole: nobody else makes, changes or
  deletes a row of it.
- **A row recorded by hand** (no service took it, whatever its reference holds: none, the `hand_…` one
  Payments gives a hand payment, or a bank transfer's reference typed at the desk) stays its person's.
  From Adminium 0.4.2 a reference decides nothing: one that reads like an attempt's id makes no row
  online, and a row a service took stays online whatever its reference column says. A row recorded by
  hand is made, corrected and removed as before — its approval code and last four included, which a
  card paid on the counter's own terminal is written with. The same goes for `provider` and `paidAt`.
- **A refund given outside** (by bank or in cash) of a row recorded by hand is written down through
  Payments (`POST /api/v1/payments/record-refund`, a person with the right to refund payments), from
  Adminium 0.4.1: one dated `refund` event of the events table about that payment (`source: staff`,
  keyed `outside-refund:<payment>:<n>`), told to the app's outbox, rules and postings as an online
  refund's event is, and the row's `refunded` moves with it. Never more than is left of the payment,
  two at once included; a partial one is fine. A payment taken online is refunded through its
  service instead. Adminium moves no money: it records what the business did.

| Field | Rule |
|---|---|
| `handWays` | The ways this business records money by hand, each once: `bank-transfer`, `cash`, `card` (its own terminal), `cheque`, `other`, `till-receipt` (paid at its own till; the receipt's number is needed). Everything on the install that records money by hand then takes these and no other. Where the payments table's method column is a choice, `payments.method.values` names the word for each. See [Ways staff may record by hand](/guides/take-payments/#ways-staff-may-record-by-hand). Needs Adminium 0.4.9. |
| `payables` | Up to 16 payable tables, each once: `table`; `amount: { "column", "unit"? }` (`units` or `minor`); `currency` as `{ "column" }`, `{ "fixed": "EUR" }` or `{ "connection": true }`; `due: { "column" }`; `payments` as `{ "kind": "kept" }` (Adminium keeps them) or the table's own payments table, column by column (then `due` is required); and optionally `label`, `status: { "column", "paid", "refunded"?, "from"?, "refundedFrom"?, "set"? }`, `customerEmail`, `customerCountry` and up to 50 `pageFields`. Every column is one of that table's. `currency` may also be `{ "setting": { "table", "column" } }`, a text column of the app's one-row settings table. The payments table may leave out `date` when it names `paidAt` (the moment), and names `provider`, `approvalCode`, `last4` and `currency` columns, which Adminium fills on a payment taken online (a payment recorded by hand fills them as its person writes them: what is guarded is listed above). `status.from` lists the states a payment moves a row to `paid` from (`["paying"]`); a row in any other state keeps its state. `status.set` (Adminium 0.3.62 and later) names up to 4 more columns of the record, with fixed values, that a payment made on the pay page writes in the same write as its move to `paid` — a ticket order's `{ "paid_method": "online" }`; a payment recorded by hand, or taken on a card reader, writes none of them. Only plain columns of the payable's own table: never the state column, the amount, the balance, the currency, a money column, a key or a link. Also: `payableWhen` (1–8 conditions on the row, the `requires` grammar: outside them there is no link and no checkout), `returnTo` (a path on the app's customer side, no query and no fragment), `receipt` (`app` or `engine`, the default: who mails the receipt of a live payment. Say `app` where your own email about the payment is the receipt: then the buyer gets one, not two. Adminium leaves its own out only for a payment your outbox has a message about: an `onChange` producer on the move to `status.paid`, or an `onCreate` one on the payments table. Adminium's goes when there is none, or when yours is switched off, has no address, or is skipped or fails; until Adminium 0.4.14, it went as well as yours), `onlyOnline` (the pay page offers no way to pay by hand) and `instantOnly` (`true`, or `{ "where": [...] }`: only ways that settle at once). And `withdraw` (Adminium 0.4.4, the word `payments.withdraw`): a buyer withdraws from their own purchase online, `{ "table", "link", "within": { "days", "from" }, "refund", "kept"?, "noRight"?: { "column", "filled": true }, "state": { "column", "to" } }` — see [A buyer's withdrawal](#a-buyers-withdrawal). An invoice built on the Invoices shape at version 2 or later is `{ "table", "shape": true }` with only `returnTo`, `receipt`, `onlyOnline` and `recordBy`. |
| `payments.country`, `payments.fee` | Adminium 0.4.0-rc.17 and later (plan 92 LA16). Columns of the payments table Adminium fills on a payment taken online with what the payment service says: `country`, the two-letter country it knows the payer by (a card's issuing country, a PayPal account's), a third party's word on where the buyer is for EU VAT, never typed by the buyer; `fee`, what the service kept, in the amount's unit, written when it is in the payment's currency. Either may stay empty: a service that does not say. |
| `payables[].recordBy` | Who may record a payment by hand on this table's records, and change or delete one so recorded: `{ "roles": ["cashier", "manager"] }` (1 to 16 roles of this app by their keys) or `{ "right": "refund" }` (whoever may give refunds of this app; never an API key). It holds on every way in: the Payment panel, the desk payment of a membership, the rows of the payments table one by one or many at once, an import, and an API key, which is judged by its role. A Super Admin always may. Nobody outside may, so no `publicAccess` entry writes that payments table. What the app's own rules write, and a payment taken online, are not asked. It does not keep anybody from moving the record to its paid status by hand: say that with the status column's own moves. Without it, whoever may change the record may record a payment on it, and `app check` names the roles that could though they have no other right to money. Needs Adminium 0.4.20. |
| `payments.receipt` | A column of the payments table for the number of the till receipt a payment recorded by hand names (`till-receipt`). Without it, the number goes in `reference`. Needs Adminium 0.4.9. |
| `payments.events` | Adminium 0.4.0-rc.17 and later (plan 92 LA21). `{ "table", "payment", "ref", "kind", "amount", "at", "currency"?, "source"? }`: a table of the app's own where Adminium writes one row for each refund done (`refund`) or undone (`refund_undone`) and each dispute opened (`dispute_opened`), won (`dispute_won`) or lost (`dispute_lost`) on a payment taken online and recorded in the payments table. `payment` links to the payments table; `ref` is a unique text column (Adminium's key: each event is written once, however often a payment's record follows); `kind` holds the five kinds (an enum lists them all); `amount` is in the amount's unit; `at` is a `timestamptz`, when the money moved (a refund as the payment service dates it, else when its event was made, else when it succeeded; a dispute when it opened and when it closed); `source` says who sent a refund (`staff`, `member`, `app`, `auto`, `provider` for one made in the service's dashboard). A lost dispute's money is its own event, never a refund too. The rows are written as a payment's and told to the app's outbox, rules and postings as every write is, so an add-on's ledger posts dated lines from them. No public entry writes the table. A test payment writes none. |
| `ways` | Up to 32 ways to pay, each `{ "source", "method" }` once: `manual` or a payment service's key, and the way to pay, with `enabled`, a `label` per language, `rules` (`countries`, `currencies`, `min`, `max`) and `position`. |
| `payPage` | The pay page's plain settings: `shopName`, `shopCountry` (two letters) and `showLines`. Never a logo or a contact. |

### `lookUp`

A pass read at the door: a code on each row (a booking, a ticket) that says whether whoever holds
it may come in now. Not the add-on's `addOn.lookUp`, which finds a card or a voucher. The doors and
the answers are in [Passes at the door](/guides/apps/passes/). Needs Adminium 0.4.9.

| Field | Required | Rule |
|---|---|---|
| `table`, `code` | yes | The rows, and the column of the code: a text with `rules.code` of `length` 16 or more and `hiddenFromStaff`, and `rules.secret`. No public entry shows it, takes it, unlocks by it or signs anybody in by it. |
| `person` | yes | `{ "column", "name"?, "email"? }`: the link to the people who sign in, their name, and the address that may be typed instead of a code. |
| `starts`, `ends` | yes | Two moments of the row. |
| `opens` | yes | `{ "minutes", "setting"? }`: good from so many minutes before the start (0 to 1440), to the end. `setting` is a whole number of the settings row that says it instead. |
| `place` | no | `{ "column", "name" }`: a link of the row to where it is, and the column of that table that names it. |
| `state` | yes | `{ "column", "good", "in", "at"? }`: the states a pass is good in, the one letting somebody in moves to, and the moment that says when. |
| `show` | no | Up to 16 columns of the row the desk's answer shows. |
| `signed` | no | `{ "table", "person", "of", "where" }`: a text everybody agrees to once. The kept yeses, their links to the person and to the text, and which text is in force (`where`, 1 or 2 of `{ "column", "in" }`). |
| `screen` | no | The screen by the door: `key`, one of `publicKeys` with `requiresStaff`; `show`; `set`, values written on the row beside the move; `address: true` when an address may be typed; `signs`, `{ "name", "set"? }`, when the text may be agreed to there. The table needs `belongs`. |

### A buyer's withdrawal

A payable's `withdraw` opens `POST /api/v1/public/records/<ref>/<id>/withdraw` (`payments.withdraw(ref, id, { legal })`
in the public client) on the buyer's own (claimed) read of the purchases, signed in. The body names nothing but the
legal declaration's words (`{ "legal": { "name"?, "email"?, "language"? } }`, else the buyer's own row's name and
address): one that names an amount, or anything else, is refused (`422`).

| Field | Rule |
|---|---|
| `table`, `link` | The app's withdrawal table and its link to the purchase. One withdrawal a purchase. |
| `within` | `{ "days", "from" }`: so many days (1–365) after the purchase's `from` moment or day. |
| `refund`, `kept` | Columns of the purchase with what is given back and what is kept, worked out by the app's own formulas (a digital course not started gives back in full; a service keeps the sessions had). Copied into the withdrawal row where it has columns of those names. |
| `noRight` | `{ "column", "filled": true }`: a purchase whose column is filled has no right to withdraw (the start-now box ticked). |
| `state` | `{ "column", "to" }`: the purchase's paid status column (`status.column`) and the state it moves to, so a gate that reads the purchase closes. |

Adminium writes the withdrawal row (a row the legal kit's `withdrawalsTable({ ref })` makes, with its declaration and
receipt, works the same), moves the purchase with who and when in the audit log, and starts a refund of `refund` on
its online payments, as a member's own withdrawal is (in the app's own refund rows where it keeps them). A purchase paid
by hand starts no refund: finance gives it as before. A withdrawal that staff entered, or have changed since, is
theirs to settle: the buyer is told `already`. A refusal is `409 PUBLIC_WITHDRAW_REFUSED` with `params.reason`
`window` (past the days), `no-right`, `not-paid` or `already`; somebody else's purchase is not there (`404`). Needs
Adminium 0.4.4.

Once the withdrawal row is there, the rest follows (Adminium 0.4.14). Is the server stopped or the write cut off
halfway, the buyer's next ask finishes it, or Adminium does by itself within a few minutes: the purchase moves, and the
refund is asked for once. A purchase paid in parts online is given back payment by payment. Where it cannot be finished
(the app's rules refuse the move, the purchase was moved elsewhere meanwhile, the refund is refused), the payment is
marked "Refund owed" in Payments › Activity for someone who may refund, the payment managers are told how much, and from
then on nothing is asked back by itself, also once the mark is gone. What staff gave back on the purchase since the
withdrawal counts towards it. A refund that the payment service took and that fails days later is marked the same way,
Adminium's own or one that staff made.

#### Paying from the app's own customer screens

A customer side asks the public API three things about payments, under the app's own key (the
public client's `payments`). Only the app's own payables are answered, never a table another app or
a person made payable:

| Call | What it answers |
|---|---|
| `GET /api/v1/public/payments/available` (`client.payments.available()`) | `{ "online" }`: true only while someone who manages payments has switched the app on, a payment service is live and customers can reach the pay address. Show **Pay now** only then; otherwise the screens read as they always did. `test: true` while someone who manages payments rehearses the checkout on this address (show the TEST band). |
| `POST /api/v1/public/payments/start` with `{ "ref", "id" }` (`client.payments.start(ref, id)`) | `{ "payUrl" }`: the pay link of a record the visitor can read through the entry `ref`. A proof is owed (`pay-start`; the client solves it). A record the visitor cannot read is `404 PUBLIC_REF_NOT_FOUND`, as for a read; one that cannot be paid now is `409 PUBLIC_PAY_REFUSED` with `params.reason` `off`, `not-payable`, `nothing-due` or `not-now`. The amount is always the record's own. |
| `GET /api/v1/public/payments/state?ref=…&id=…` (`client.payments.state(ref, id)`) | `{ "state", "test"? }`: how the record's newest online payment stands, for the customer who comes back from the pay page. Read through the entry `ref` as a start is, with the same `404`. `none` (no payment was started online), `open` (a checkout is open at the service, which has not said yet: show "Checking your payment…" and ask again), `confirming` (the bank is confirming it, which some ways take days for: say so, and not to pay again), `paid` (the money arrived; read the record again for what it now says), `failed` (it did not finish; nothing was taken) or `expired` (the time to pay on the service's page ran out; nothing was taken). `test: true` for a rehearsal's test payment. One word and nothing else: no amount, no service, no id, nothing of the customer. Never kept by a browser or a cache. Adminium 0.3.61 and later. |

All three are limited as every public call is (`429 PUBLIC_RATE_LIMITED`). A payable's `returnTo`
is where the pay page's **Back to …** sends the customer, whether the payment went through or not; it
carries no token, so the screen there finds the record by the customer's own session or claim, then
asks `state`. It is a path on the app's own customer address. A test payment goes back on the host
the signed-in person is on, so a rehearsal keeps going.

## Add-on manifests

An add-on manifest has `"kind": "add-on"` and shares the identity fields, `compatibility`,
`capabilities`, `settings`, `widgets` and `requiredSchema` with an app. It differs in these ways:

- **Categories** come from a separate list: `artwork`, `delivery`, `payments`, `email`, `data`, `marketing`.
- **No `frontends`**, no `addOns.requires` and no `addOns.features`: an add-on has no screens
  outside the dashboard and never requires another add-on (it may `suggests` one).
- **An add-on that keeps tables of its own** sets `compatibility.minAdminiumVersion` to `0.3.18`
  or later and `requiredSchema.prefixed` to `true`. It may then declare, in an app's words,
  `pages`, `navGroups`, `roles`, `optionLists`, `documents`, `seeds`, `outbox`, `emailTemplates`,
  `sampleData`, `publicAccess` and `publicKeys`, and [`pinDoors`](#pin-doors). See
  [below](#an-add-on-with-tables-of-its-own). An add-on released before that floor declares none
  of them and installs exactly as it always did: it uses its host app's tables, or creates
  unprefixed ones that are kept when it is disconnected.
- **A page's `ref` starts with the add-on's key** (`stock-kit-items`), so no two add-ons, and no
  add-on and app, can declare the same page.
- **An `addOn` block** is required:

| Field | Required | Rule |
|---|---|---|
| `attaches` | yes | At least one `{ "app", "range"?, "table"? }`: an app key, or `"*"` when the add-on is not specific to one app. `range` is `1.2.3`, `^1.2.3`, `~1.2.3` or `*`. `table` is only for the record editor panel slot. |
| `connect` | yes | `{ "kind" }`, with `kind` one of `none`, `api-key`, `oauth2`. `oauth2` needs `authorizeUrl`, `tokenUrl` and the `oauth-connect` capability; `scopes` is optional. |
| `provides` | no | Contracts the add-on implements: `{ "contract", "version", "server" }`. |
| `consumes` | no | Contracts it uses: `{ "contract", "version" }`. |
| `slots` | no | Places in the host's screens it fills: `{ "slot", "client", "order" }`. |
| `events` | no | Events it handles: `{ "on", "server" }`. |
| `scopes` | no | What it may reach, such as `records:<table>:write`. A `records:` scope must name a table of the host app or of the add-on. |
| `network` | no | `{ "allow": [hostnames] }`: the exact HTTPS hosts its server code may call. Required, and non-empty, with the `outbound-http` capability. No wildcards, IP addresses or ports. |
| `publicSettings` | no | The setting keys its browser code may read. Never a `secret` setting. |
| `demoTransport` | no | The module that stands in for the real third-party service in a demo. |
| `pages` | no | Dashboard pages it renders from its own bundle: `{ "ref", "title", "titles"?, "icon", "client", "nav"?, "detail"? }`, served at `/add-ons/<key>/<ref>`. Needs `hostApi`. `titles` is the title in the other languages, by tag (`{ "de-DE": "Zählen" }`): the sidebar is drawn before the page's code loads, so a title that is only in the bundle's own strings shows in English. A page may fetch a font, a picture or a licence shipped in its code's folder or below it (`.woff2`, `.woff`, `.ttf`, `.otf`, `.svg`, `.png`, `.jpg`, `.webp`, `.txt`) from `/api/v1/add-ons/<key>/pages/<ref>/files/<path>`, behind the page's own permission; never a script. Needs Adminium 0.3.44. A page with `offline` opens again without a signal: `{ "reads", "hours", "rows" }`, see [Pages that open without a signal](#pages-that-open-without-a-signal). Needs Adminium 0.4.17. |
| `navGroups` | no | Sidebar groups for those pages: `{ "key", "label", "labels"?, "order" }` (`labels`: the label in the other languages, by tag). A group may not reuse a built-in key (`workspace`, `library`, `planning`, `people`, `account`), and every declared group must be used by a page. |
| `hostApi` | with `pages` | The version of the host API its pages are built against: `1`, or `2` for a page that reads the [data kit](/guides/add-ons-with-tables/#the-data-kit). `2` needs `compatibility.minAdminiumVersion` `0.3.18` or later. |
| `words` | no | 1–4 questions asked of a ledger with nothing written. See [Stock words](#stock-words). |
| `recordTabs` | no | 1–6 tabs of its rows shown on another table's record. See [A tab on another table's record](#a-tab-on-another-tables-record). |
| `checker` | no | What the add-on reads to say whether a design may be ordered. See [The design question](#the-design-question). |
| `panels` | no | 1–6 of its own screens drawn on the record pages of tables that link into one of its tables. See [A panel on another table's record](#a-panel-on-another-tables-record). |
| `framedPage` | no | One small page of the add-on's own, for an outside script that must never run in an app's page. Served at `/x/add-on-frame/<key>` in its own sandbox, with the hosts it names. See below. Needs 0.3.71. |
| `shapes` | no | 1–8 shapes apps build their tables on. See below. |
| `scope` | no | `"server"`: the add-on is installed once for the whole server, not once per database. Payment providers say so: two businesses on one server share one provider account. Without it, an add-on installs on its host app's database (or the one chosen), once per database. Needs Adminium 0.3.49. |
| `chat` | no | A live chat's four tables: `conversations`, `messages`, `answers` and `choices`. See [Live chat](#live-chat). Needs Adminium 0.3.64. |

Contract ids and slot ids come from closed registries in the add-on contracts package. How
Adminium runs add-on code, and why only first-party add-ons are accepted, is explained in
[Add-on trust](/anatomy/decisions/add-on-trust/).

### An add-on with tables of its own

| Field | Rule |
|---|---|
| `requiredSchema.prefixed` | `true`. Every table is created as `<key with _ for ->_<ref>`: `stock-kit` and `items` make `stock_kit_items`. A name that is taken is a problem on the check, never a rename. |
| `requiredSchema.tables[].indexes` | Up to six sets of one to five columns, each made as an index. A set equal to a unique set is refused. |
| `seeds` | `[{ "table", "rows" }]` or `[{ "table", "file" }]`: rows written once, at install, into a table that is empty. A value is a plain value, `{ "@t": { "en-US": "…", "de-DE": "…" } }` (written in the installing person's language) or `{ "@ref": "<label>" }` (the key of an earlier row that carries `"@label"`). Never for a ledger or a receipt table. The add-on's sample data may point at a labelled row written in `rows` (not one in a `file`) with the same `{ "@ref" }`: the row is found again by its one-of-a-kind column (`"unique": true`), else by its table's `keyField`. If the owner deleted it, the sample row that names it is left out. |
| `requiredSchema.tables[].appGrants` | The most an app's role may hold of the table. See [What an app's role may hold of an add-on's table](#what-an-apps-role-may-hold-of-an-add-ons-table). |
| `requiredSchema.tables[].publicRead` | `{ "via", "columns" }`: an app's people may read the rows their own app row links, by `via` alone (the table's foreign key to another of the add-on's tables: a line's payee), and at most `columns` (1–32, never a secret). See [An add-on's rows, read through a person's own row](#an-add-ons-rows-read-through-a-persons-own-row). Needs Adminium 0.4.1. |
| `addOn.settingsTable` | A table that holds exactly one row. It is made at install from the columns' defaults, so every required column has one. |
| `roles` | As an app's. A role grants the add-on's own tables (`table:@items:read`), its own pages (`page:@stock-kit-items:view`) and its settings (`addOn:<key>:settings`). Never `screensOnly`. |
| `sampleData` | As an app's, for its own tables. |
| `publicAccess` | Entries as an app's. One with no `key` is served through the `customer` key of an app that names the add-on, once that is allowed. One with `key` set to the add-on's link key is served through that key. |
| `publicKeys` | At most one key, under a name that is not `customer`, with no `requiresStaff`, `enabledBy` or `peak`. It opens one row by its link and only reads: every entry on it has `"methods": ["GET"]` and either claims by token (`"claim": { "by": "token", "column": "…" }`, on a column with `rules.code { "length": 16, "hiddenFromStaff": true }`) or is read with the row a link opened (`visibleWith`, `claimedBy`). A link that is the row's own (`"own": true`) may also change and remove its row; see [A shopper's own link](#a-shoppers-own-link). |

A column may keep the name of a table (`"rules": { "tableRef": true }`): Adminium stores it so
that renaming the table it names keeps the rows pointing at it. Which row of that table is meant
stands in the column beside it, found by its name: `source_table` with `source_row`, `source_key` or
`source_record`, and `table_ref` with `row_key`. Mark such a column: from
Adminium 0.4.15, a row of the add-on that names a row which is surely gone is **set aside**. It is
never deleted; the table's name in it gets `~` and the add-on row's own key behind it
(`shop:orders~812`), and a text of that row that must be unique and begins with the table's name gets
the same ending. That happens when an app's tables are dropped, and when the database gives a new
row the number of a deleted one. When in doubt a row stays: one whose record brings its own key (in a
file, or typed), or came back by an undo or with a copy of the database, still names it. An add-on
shows a row set aside as one of a removed record.

From Adminium 0.3.43, an add-on whose `compatibility.minAdminiumVersion` is 0.3.43 or later names
only its own tables in a foreign key's `references`; an app binds it from the app's side (see
[Binding an add-on to the app's rows](#binding-an-add-on-to-the-apps-rows)). An add-on with an
older floor keeps pointing at a table of the database it is put on, as it always did.

An add-on installed with plain table names before Adminium recorded its tables, then updated to a
version under its own prefix, would leave its rows behind in the plain tables: that update is
refused `409` `ADD_ON_BARE_TABLES`, naming the tables. Adminium never renames an add-on's tables
or moves its rows. An add-on whose tables were recorded keeps their names across such an update.

#### An add-on's entry on each app's key

An add-on's entry with no `key` rides the `customer` key of every app it is attached to. On a table
that keeps the rows of several apps, `appColumn` names the `text` column holding the key of the
app a row is for:

```json
"publicAccess": [
  { "table": "bases", "methods": ["GET"], "select": ["id", "name"], "appColumn": "app" },
  { "table": "designs", "methods": ["POST"], "writable": ["base_id", "name_text"],
    "select": ["id", "code"], "humanCheck": true, "appColumn": "app" }
]
```

Through an app's key the entry reads only the rows whose column holds that app's key, a create
writes that key there whatever the browser sends, and a change never moves it. The column is never
`writable` and never a `default`, and the entry names no `key` and signs nobody in: a key no app
made (the owner's own, the add-on's link key) serves nothing of it. Only an add-on says it. Needs
Adminium 0.3.43.

A table anyone may add to through an entry is never one anyone may read through another on the
same key: ready-made designs a shop offers live in a table of their own, apart from the designs
shoppers save.


#### The rows a signed-in customer holds (`heldBy`)

An add-on keeps some rows for a person by their address, never by a key of the app's table: a pack,
a gift card. `claimedBy` cannot reach those. `heldBy` is a read of exactly the rows held in the
address the session **proved by reading mail**:

```json
{ "table": "vouchers", "methods": ["GET"], "level": "verified",
  "heldBy": { "address": "holder_email" },
  "select": ["id", "public_name", "uses_left", "expires_on", "code_last4"] }
```

The entry is an add-on's, on the app's `customer` key, `GET` alone, at level `verified`, with a
`select`. Its column keeps an address in one spelling (`normalize: "email"`). A session that only
found the person, a row's own link, and no session at all are answered as an unknown ref. The address
is what chooses the rows, compared byte for byte on every engine, and is not shown unless the entry
selects it. `from` names a date column: a row dated for a later day is not listed before that day.
Needs 0.3.71.

**A row added for that address.** From 0.4.17 on, `heldBy` also stands on a create, in an entry of its
own with `POST` alone. Adminium writes the address the session proved into the column of every row the
entry adds. A browser can neither send the address nor choose it, so what an add-on does with the row
is done for that person: somebody joins a points programme, or swaps points for a voucher.

```json
{ "table": "requests", "methods": ["POST"], "level": "verified",
  "heldBy": { "address": "email" },
  "writable": ["kind", "reward_id", "client_key"],
  "writableValues": { "kind": ["join", "swap", "leave"] },
  "select": ["id", "kind"], "appColumn": "app",
  "clientKey": "client_key", "requires": ["client_key"], "perPerson": { "day": 20 } }
```

- The install refuses the address column in `writable`, `writableValues`, `defaults`, `requires` or
  `select`, a level other than `verified`, `from`, and every word that says in another way who the
  person is or makes more than the one row (`claimedBy`, `identity`, `shareLink`, `children`,
  `anonymous`, `humanCheck` and others). What may stand beside it: `writable`, `writableValues`,
  `defaults`, `requires`, `requiresWhen`, `select`, `agrees`, `appColumn`, `clientKey`, `perPerson`,
  `requireSetting`, `requirePayments` and `module`.
- No other entry reads the table without the same `heldBy`, on whatever browser key (a screen a staff
  member signs in and a row's own link may), and no other entry writes the address column: nobody
  could tell a typed address from a proved one.
- Somebody with no session, with a session that only found them, or with a row's own link gets the
  answer of an unknown ref. A body that names the address column is refused with `400`.
- A retry key (`clientKey`) replays the row to the person who added it, and to nobody else. Where the
  table has `postings`, so that a row takes or gives something, the entry names one and asks for it in
  `requires`: a press sent twice then counts once.
- The server puts no limit on it by itself: say one with `perPerson`.
- An owner who allowed the add-on's public entries before is asked again: until they say yes, no key
  gains the create.

**Rows seen with a held row.** From 0.4.17 on, a read may hang on an entry with `heldBy`, so a member
sees the months their points came from:

```json
{ "table": "lots", "methods": ["GET"], "level": "verified",
  "visibleWith": { "table": "members", "via": "member_id" },
  "select": ["id", "month", "points_left"] }
```

It is one step from the held row, `GET` alone, at level `verified`, with a `select`, and serves no
files. Where the held row still waits for its day (`from`), so do the rows below it.

**Spending what you hold, with no code in the browser.** A read like this shows only a code's last
characters. The holder names a row instead, by typing `held:<key>` where a code goes:

- on a price rule's codes, when the add-on's `adjuster.vouchers.held` names the voucher's holder
  column. Only a row with a holder is found, and the add-on holds it to the proved customer. At the
  desk, a row with no holder may be named too, where the add-on says so (`vouchers.unheld`, see
  [the price question](#the-price-question));
- on a `lookup` that names `held`, the address column of the codes table. The row is found only when
  that column holds the address this session proved.

Every miss is the answer an unknown code gets. Both need 0.3.71.

#### A shopper's own link

The add-on's link key may open a row as the row's own link (`"own": true`): a link mailed only to
the row's own address (`address`) or handed once to whoever made the row. Such a link reads its
row and may change it in place, so a shopper who saves a design and comes back keeps one design,
one code and one mailed link:

```json
"publicKeys": { "customiser-link": {} },
"publicAccess": [
  { "table": "designs", "methods": ["POST"], "writable": ["base_id", "values", "email"],
    "select": ["id", "code"], "humanCheck": true, "appColumn": "app", "shareLink": "link_token" },
  { "table": "designs", "key": "customiser-link", "methods": ["GET", "PATCH"],
    "select": ["id", "base_id", "values", "state"], "writable": ["base_id", "values"],
    "writableWhen": { "state": ["draft"] },
    "claim": { "by": "token", "column": "link_token", "own": true, "address": "email" } }
]
```

The create through each app's key answers the new row's own link once (`shareLink`): its code,
the add-on's key name, and a session already open on the row through that key, so the page that
saved the design changes it with no claim. The mailed link opens the same row from any device
(`POST /api/v1/public/claim/token`).

A change through the link writes only the columns its entry names, and only while the row holds
one of the values `writableWhen` lists for a column: every such entry names one (an ordered design
is the order's, never the shopper's to change). The column an entry holds to its app
(`appColumn`), the link's own code, its end, its stop and the address it is mailed to are never
written through it, and an `enum` it may set lists its values (`writableValues`). The link makes
no row (`POST`), reaches no row but its own, and a column it does not name is refused `400`. The
human check and a change's `limits` work as on an app's entries. Needs Adminium 0.3.43.

The same entry may also remove its row (`"methods": ["GET", "PATCH", "DELETE"]`): a shopper deletes
their own saved draft (`DELETE /api/v1/public/records/<ref>/<id>`, with the link's session). It is
held to the same `writableWhen` states (an ordered design answers `404`, as a design that is not
there), asks no reason, and reaches no row but its own. The row's files go to the bin as a staff
delete sends them, and a message about it lets go of it (a mailed link stays in the log as sent).
Only an add-on's own link removes a row: `DELETE` on any other entry is refused. Needs Adminium
0.3.43.

#### A row read by its code, by whoever the app signed in

An add-on's entry on each app's key may be read by a session of that app's own sign-in alone
(`level`), and then opens one row by its own code (`unlockBy` with `self`), never a list:

```json
{ "table": "designs", "methods": ["GET"], "select": ["id", "values", "state"], "appColumn": "app",
  "level": "lookup", "unlockBy": { "header": true, "column": "code", "self": true, "length": 16 } }
```

A guest who found their order again reads its lines, each with the code of the design it names
(the app's own entry, read with the order), and opens each design by sending that code in the
`x-adminium-code` header with the session. With no session it is the one `404`; a code no design
of this app has answers an empty list, and counts as a guess. The code is never shown back, and a
shared link's code is never looked up this way. Needs Adminium 0.3.43.

Such a read may show [personal](#column-rules) columns it selects (a shopper's words on the
design) when the code is 16 characters long (`length: 16`): that is 80 bits of secret, as hard to
find by trying as a shared link's, and whoever holds it holds that one row, as a verified claim
does. A shorter code, or a code of another row that unlocks this one (`unlockBy` without `self`),
shows none: an entry that selects a personal column there is refused where it is written
(`ENDPOINT_PII_NOT_PROVED`). Needs Adminium 0.3.43.

#### Rows that expire

A table of the add-on's own may let its rows go some days after a moment of theirs:

```json
{ "ref": "designs", "expire": { "after": "updated_at", "days": 90,
                                "unless": { "column": "state", "equals": "ordered" } } }
```

| Field | Rule |
|---|---|
| `after` | A `timestamptz` or `date` column of the table: the moment a row's age is counted from. |
| `days` | 1–3650. |
| `unless` | `{ "column", "equals" }`: a row whose column holds the value is kept, however old. An `enum` column's value is one of its values. |

Once a day the server deletes each row whose `after` lies more than `days` days back, its files to
the bin as any deleted row's (its own file columns too). It keeps a row with no `after`, a row an
app's table still names through its link into this table, and a row another row of the database
still points at (tried again the next day). A message about the row never keeps it: a design whose
link was mailed goes on its day all the same, and the message lets go of it (see
[A row that is removed](#a-row-that-is-removed)). Only an add-on's table says it. Needs Adminium
0.3.43.

### What an app's role may hold of an add-on's table

An app gives its roles a hold on an add-on's tables with [`roles[].tables`](#a-role-on-an-add-ons-tables).
The table is the add-on's, so the add-on says how far that may go, on the table itself:

```json
{ "ref": "suppliers", "columns": [ … ],
  "appGrants": { "actions": ["read"], "readable": ["id", "name", "lead_days", "active"] } }
```

| Field | Rule |
|---|---|
| `actions` | The most an app's role is given here: `read`, `read_pii` (personal columns in clear, with `read`), `create`, `update`, `delete`, `history` (what happened to a row, with `read`, on a table whose [history is named](#who-reads-a-rows-history)). `read_pii` and `delete` need `minAdminiumVersion` `0.3.47`, `history` `0.4.17`. |
| `readable` | The only columns an app's read shows. Absent: every column but those in `never`, and never a secret. |
| `writable` | The only columns an app's update may change. Required when `actions` has `update`. |
| `creatable` | The only columns a new row an app's role adds may be given. Required when `actions` has `create`. |
| `never` | Columns no app's grant reaches, whatever else is listed. Not the key: every read shows it. |

Once an add-on sets `appGrants` on one table, a table without it is given to no app's role. An
add-on that sets it on none is held only by its own shape: no hold on a ledger's receipt table,
read only on a table a ledger's code writes. A ledger's receipt table takes no `appGrants`. On a
table a ledger's code writes (a design's versions, which an order line's posting makes), `appGrants`
may allow `create` and `update` (needs `minAdminiumVersion` `0.3.47`): an app's role then adds rows
with the `creatable` columns, and changes only `writable` columns the ledger's code does not write:
what a posting copied stays as it was copied. `writable` may not name a column the ledger writes
(nor `receipt_id`, the link Adminium fills to the receipt of a posting's row), and `delete` is never
allowed there. A row an app's role adds is its own, not the ledger's record: `creatable` may name
the columns a posting fills on the rows the ledger adds (a proof version's `design_id` and
`values`), but never a column the ledger's code sets on rows it changes (`update.set`, a design's
`state`) nor `receipt_id`, which would let the role skip the posting (from 0.3.47; a grant an earlier
release wrote is cut to it when the add-on is next installed or updated). Without `appGrants` such a table stays read only for apps'
roles. Each column named must be one of the table's.

An app's entry is cut to it when it is written, and again whenever the add-on is installed,
updated, connected or switched back on. Whatever is cut is named: in the install check, and in the
reply as `narrowed` with `skipped: "ceiling"`, or `skipped: "not-offered"` for a table given to no
app. `skipped: "no-people"` is an entry held to the person's own rows of a table that does not say whose
its rows are. A grant on such a table always carries its column lists. The key is read with any read; a
link to another row only when `readable` lists it, as with every read limit.

**A release that widens `appGrants` asks first.** When an add-on's new version would let an app's
role hold more of its tables than the running version did (an action, a column, every column
where before it was some, or more rows, said as `(rows)`), the update's check lists each such grant (`roleTables`: the app, the
role, the table and what is new), and the update is refused with 422 `ROLE_TABLES_WIDER` until it
is sent with `"roleTables": true`. Both doors take it: `POST /add-ons/{key}/update` and the old
`POST /add-ons/{key}/upgrade`. An app's install or update that brings such a release along asks the
same, with the same `"roleTables": true`, for its own roles and for those of every other app the
add-on is connected to. A release that gives no role more is not asked about; one that narrows is
applied at once.

A manifest that uses `appGrants` sets `compatibility.minAdminiumVersion` to `0.3.28` or later.

### Ledgers

An add-on with tables of its own may keep up to four **ledgers** under `addOn.ledgers`: tables
whose rows it alone plans, written by Adminium inside the save of the row that
[posts](#postings) into them.

```json
"ledgers": [
  {
    "id": "stock",
    "refusal": "stock",
    "receipts": "postings",
    "writes": {
      "movements": { "insert": ["level_id", "quantity", "kind"] },
      "reservations": { "insert": ["level_id", "quantity", "state"], "update": { "by": ["id"], "set": ["state"] } }
    },
    "actions": {
      "use": {
        "inputs": { "item": "link", "quantity": "decimal", "note": "text?" },
        "phases": ["reserve", "post", "reverse"],
        "reads": [
          { "as": "levels", "table": "levels", "by": [{ "column": "item_id", "from": "input.item" }] },
          { "as": "mine", "table": "reservations", "by": [{ "column": "receipt_id", "from": "receipt.id" }] }
        ],
        "locks": [{ "read": "levels", "column": "id", "table": "levels" }],
        "holds": true
      }
    }
  }
]
```

| Field | Rule |
|---|---|
| `id` | A lowercase name. |
| `refusal` | `stock` or `value`: which of the two public refusals a guest hears (`PUBLIC_OUT_OF_STOCK`, `PUBLIC_CARD_REFUSED`). |
| `receipts` | One of the add-on's tables, with exactly the [receipt columns](#the-receipt-table). Adminium alone writes it. |
| `writes` | Up to twelve of the add-on's own tables, each with the columns an answer may `insert` and, by a key, `update`. Never a delete. Never a total, a balance, a formula, a stamp, a number, a code, a copy or the key. A table an answer inserts into carries `receipt_id`, a link to the receipt table that may be empty; Adminium fills it. Such a table carries no booking rule, no slot or night limit and no number without gaps. |
| `actions` | 1–24, by name (16 before Adminium 0.4.0). |

An **action**:

| Field | Rule |
|---|---|
| `inputs` | What a posting maps: each `link`, `number`, `decimal`, `text`, `date?`, `timestamp?`, `bool?` (the first four also with `?` when they may be empty), `tableRef` or `rowRef` (a row of any table: `{ "row": true }` in a posting for the row itself, or a link column for the row it points at). `rowRef?` (from 0.4.25 on) is one that may be left out, or whose link may be empty: your code is handed `null`, and a read by it finds nothing. A `date?` is handed the day at the venue, `2026-05-01`. A `timestamp?` (from 0.4.17 on: a delivery window, a tap) is handed the moment as text in UTC, `2026-05-01T06:00:00.000Z`; it is mapped from a column that keeps a date and a time, or spelled with its zone. |
| `phases` | Which of `reserve`, `post`, `reverse` it has. |
| `reads` | Up to ten `{ "as", "table", "by", "where"?, "limit"?, "columns"? }`, and at most four in a chain, each looking for what the one before it found (before 0.4.25: six, and three in a chain): the rows Adminium reads for the code, from the add-on's own tables only. `by` is 1–3 `{ "column", "from" }`; `from` is `input.<name>`, `<an earlier read>.<column>`, `receipt.id`, `setting.<column>`, or a list of up to three of them. Up to 1,000 rows a read, or as many as its `limit` says, at most 3,000 (Adminium 0.4.33; before, 1,000), and 6,000 a call, however many reads there are. A read with `columns` (Adminium 0.4.33) hands over only those of its table, and always its key and whatever Adminium goes by itself: the columns of `by`, those a later read, a lock, `decides` or `unavailable` takes from it, those an `update` names its row by, and a balance with a cap. Say it on a read of many rows: a save of a guest or a customer hands your code at most 800 KB, and the code has 250 ms. Each is asked twice: once to know which rows to lock, and again under the lock. So a read costs every save two statements: declare those the code needs. |
| `locks` | 1–4 `{ "read", "column", "table" }`: the rows a save stands on. Two saves that would take from the same row wait for one another. Every table in `writes` that feeds a capped balance has that balance's table (or the table it stands for) here. |
| `writes` | Optional: the tables of the ledger this action writes, when not all of them. |
| `holds` | `true`: `reserve` writes something that ends. A posting into it says until when. |
| `decides` | `{ "input", "min": "0", "max": { "input" } \| { "read", "column" } }` entries: an amount Adminium writes to the posting row itself, between the bounds it reads. Two entries for one input are two ceilings. |
| `proof` | `{ "input", "of" }`: an input somebody types to show who a person is (their address, the last digits of their mobile), and the 1–3 inputs that say who is asked about, by a link or a text: `{ "input": "proof", "of": ["member", "email"] }`. Adminium counts each value tried before it reads anything of the person; your code's answer that it was right (`proofs`) is what [takes the try off again](/guides/apps/postings/#asking-who-somebody-is). After 10 wrong ones for a person in a day, or 20 by one user in an hour, the action is refused with `too-many-tries`, the right value too, until the wait is over. Say it on every action that takes such a proof. Whoever reads every personal column of that person's row needs no proof, and may let the others try again; a role that is shown a part of those columns, or not that row, is asked like anybody else. Needs Adminium 0.4.17. |
| `tells` | `{ "table", "columns", "only"? }`: what a posting may [hear](/guides/apps/postings/#hearing-back) of the row this action made for it. `table` is one the action inserts into; `columns` are 1–12 of it, each a text, a number, a yes or no, a date or a time (never the key, a link, a file, a secret, personal data, the code a shared link opens with, or a total no change of which is announced). `only` picks out which of several rows counts: `{ "column", "set": true \| false }`, by a column that may be empty. Needs Adminium 0.4.15. |
| `unavailable` | `{ "allow": { "read", "column" } }`: while the code cannot be asked, or was asked and failed, a save may still go through when every row of that read has the yes/no column on. It leaves a receipt that Adminium works out later, by itself and in order. A save by a guest, a customer or a public key stands only while the code cannot be asked; one the code was asked about and failed is refused if it takes something, unless `"public": true` is said beside `allow` (Adminium 0.4.17). `allow` may name a setting under which the column is not enough: `"unless": { "setting", "is", "rows": { "column", "is" } }`. While that column of the settings table holds `is`, a save that takes something new is refused, whoever makes it, when the code was asked and failed. `rows` limits this to saves with a row of the read whose own column holds that value, such as an item that follows the settings (Adminium 0.4.17). |
| `settledFirst` | `true`: a save into this action needs every row before it worked out (a stock count, laid beside what the books say). What waits for the add-on's answer is worked out at once; while some of it is left the save is refused with `rows-waiting`. Not together with `unavailable`, and not on an action that only gives back (Adminium 0.4.17). |
| `sample` | `true`: an app's [sample rows](#sample-data) post into this action as real rows would. A sample row is written as history and hands nothing to a ledger, so without it a sample sale has none of the rows a real one makes (a payee's share) and a check that compares the two finds a difference that is not there. Once the app's rows for the add-on (`sampleData.addOns`) are in, each of the app's own sample rows that a rule of its table posts into this action on the row's create (`"post": { "on": { "create": true } }`, no `via`) has that rule's `post` phase run, by the write service: the add-on's own code works out what it writes, and every lock, cap and check of a real save holds. What the ledger wrote is listed as the app's sample and leaves with it; adding again posts nothing twice. A posting the add-on refuses takes out what was posted and the app's rows for the add-on, and says so (`SAMPLE_POST_REFUSED`). An app's rows for the add-on still bring none of the ledger's own tables or receipts. Never on an action that `holds` or `decides`, and only on one with a `post` phase. Needs Adminium 0.4.2. |
| `holdsPeople` | `{ "<table>": ["<column>", …] \| "delete" }`, 1–8 tables of the add-on: what the rows this action leads to hold of the person an app hands over. The columns are emptied when that person is erased; a table that says `"delete"` has its rows deleted, their files with them (a photo at the door). See [People handed to an add-on](#people-handed-to-an-add-on). Needs Adminium 0.4.17. |
| `again` | `{ "table", "may": "create" \| "update" }`: who may ask for a row that produced nothing to be [worked out again](/guides/apps/postings/#worked-out-again): whoever holds that right on that table of the add-on, the one its rows are put right in by hand. Left out, nobody may ask. Only on an action with a `post` phase, and never on one that `holds` or `decides`. Needs Adminium 0.4.17. |

Three rules of the add-on's own tables are for ledgers:

- [`capUnless`](#column-rules) on a capped total.
- `"announce": true` on a formula column (up to four a table): when a posting's settle changes it
  (an item that turns low), the change is told to automations, emails and open screens as a
  change of that row — though no one saved the row. From Adminium 0.4.0-rc.16 an app's own totals
  are told the same way when a save of rows under it moves the figure (a course turning complete,
  see [Courses held by enrolments](/guides/apps/course-gates/#completion-worked-out-on-the-server)).
  A save tells each row once, with the figure as the save left it, however many rows moved it; a
  figure that ends where it began is told to nobody. From 0.4.17 this holds for a record created
  together with its rows (an order with its lines) and for many rows saved at once too: before, those
  told nobody. A file brought in is history: open screens read the tables again, but no rule runs and no
  email goes. An undo is shown on open screens and heard only by an outbox `onChange` with `columns`.
- `"ledgerOnly": true` on a column the ledger lists in `writes`: only the ledger's own code writes it
  (Adminium 0.4.33). What anybody else sends for it (a person, the owner included, a role of an app, an
  automation, project code, an imported file) is left out of the save, as a total is: the rest is saved
  and the column stays as it was. Forms show it and do not ask for it. An undo and the add-on's sample
  rows keep what they bring. Not beside a rule that fills the column or asks for it, and only on a column
  that may be empty or has a default, so a row can still be added by hand.
- `"planned": true` on a [state move](#states): only a row the add-on's own code writes makes it.
  It is not offered to any person, effect or timed move. A row that code **adds** may start in the
  state such a move reaches from the first state, where that move asks nothing (`requires`): adding
  it there is the add and the move in one.

#### The receipt table

One row a phase, written by Adminium: `id`, `source_table` and `line_table` (text, with
`"rules": { "tableRef": true }`), `source_row`, `source_line`, `ledger`, `action`, `posting` (text),
`phase` (`reserve`, `post`, `reverse`), `round` (a whole number), `state` (`planned`, `unplanned`),
`rows` (a whole number), `add_on_version`, `origin` (`staff`, `public`, `system`), `by` (text), `at`
(a date and time) and `held_until` (a date and time that may be empty). Adminium makes its unique
key and its indexes itself.


#### An add-on's own page in a sandbox (`addOn.framedPage`)

Some services can only be used by loading their script in the visitor's browser. Such a script must
never run in an app's page, which holds a guest's session and whose policy allows its own host alone.
The add-on names one script of its package, and the outside hosts that page may reach:

```json
"framedPage": {
  "script": "dist/frame.js",
  "title": "Google reviews",
  "evalScripts": true,
  "hosts": { "script": ["https://maps.googleapis.com"], "connect": ["https://*.googleapis.com"] }
}
```

Adminium serves it at `/x/add-on-frame/<key>`, and its script at `…/frame.js`, while the add-on is
attached to an installed app and switched on there; otherwise both are a 404. The page's own policy:

- **sandboxes it however it is opened** (`allow-scripts allow-popups allow-popups-to-escape-sandbox`),
  so it has no origin, none of the app's storage and no reach into the page around it;
- allows its one script and the listed `https` hosts, by directive (`script`, `style`, `img`, `font`,
  `connect`, `frame`). A host is a name with at most one leading `*.`, and `evalScripts` adds
  `'unsafe-eval'` and `blob:` workers inside the sandbox only;
- lets only this host and the listed websites frame it;
- has no origin of its own, so **a browser sends no `Referer` from it**. A service that checks a key
  against the page's address may refuse it.

The app's own pages keep their policy. The app makes the frame with the same `sandbox` attribute, and
speaks to it by `postMessage`, checking `event.source`.

#### Code that decides

The add-on's package provides the contract `posting-rows`, version 1, as one self-contained
script. Adminium calls its `rows(input)` with the lines, the rows it read and the add-on's
settings, and writes what it answers. See
[A ledger, and code that decides](/guides/add-ons-with-tables/#a-ledger-and-code-that-decides).

### The price question

An add-on that keeps offers declares `addOn.adjuster` and provides the contract `price-adjust`
(`provides: [{ "contract": "price-adjust", "version": 1, "server": "dist/server.js" }]`). Adminium
reads what the adjuster names, asks the add-on's code, and writes the answer. From Adminium 0.3.19.

| Field | Rule |
|---|---|
| `offers` | Up to 6 reads of the add-on's own tables, in order: `{ "as", "table", "by": [{ "column", "from" }], "where"?, "limit"? }`. `from` is `now`, `input.codes` (the keys of the code rows the typed codes found), `setting.<name>` or `<as>.<column>` of an earlier read. The first read's table is the table of offers. |
| `codes` | `{ "table", "column", "where"?, "reserved"? }`: discount codes. `reserved`: 1–8 words of 2–4 capital letters no discount code may start with (a voucher's and a gift card's routing words). |
| `vouchers` | `{ "table", "column", "prefixes", "held"?, "unheld"? }`: vouchers and packs, found by the typed text with its prefix cut (`VC-`). `held`: the column that names a voucher's holder, who may type `held:<key>` instead of the code (0.3.71). `unheld`: the vouchers with no holder that staff may name the same way (0.4.17), see below. |
| `applied` | Where Adminium keeps what was applied: `table`, `source` (`table`, `row`, `line`), `columns` (`offer`, `code`, `voucher`, `name`, `kind`, `amount`, `reason`, `typed`, `at`). |
| `person` | Optional, read only for a proved customer: `groups` (`table`, `member`, `group`, and `active?`: a yes/no column; a row whose `active` says no keeps a person who left the group out of it — needs Adminium 0.4.0), `uses` (`table`, `customer`, `offer`, `state`, `counted`), `orders?`. |
| `ceilings` | Optional: `{ "table", "role", "maxPercent", "maxAmount", "comp"? }` — what each role may take off by hand. |
| `customerKey` | `"hash"`: a customer reaches the add-on as a keyed hash, never as an address. |

The codes and the vouchers are two tables. A discount code written with a reserved start is refused
(`VALIDATION_FAILED`, the code column `reserved`), whichever way it is written; a code Adminium
makes for that column never has one.

**A voucher with no holder, at the desk.** A guest who gave a phone number alone holds a voucher that
names no address, and a till that never shows a code has nothing to type. `unheld` says which of
those vouchers staff may name by their key:

```json
"vouchers": { "table": "vouchers", "column": "code", "prefixes": ["VC-"], "held": "holder_key",
  "unheld": { "where": [
    { "column": "points_member_id", "set": true },
    { "column": "holder_forgotten", "eq": false } ] } }
```

`where` takes 1–4 conditions, and a row meets all of them: a column equal to a value (`eq`), one of
several (`in`), or filled in (`"set": true`). It works for a signed-in member of staff whose role
reads that very row of the vouchers table; the code itself may stay hidden from them (`readable`).
A visitor, an API key and an automation never can, and a voucher that has a holder keeps its rules.
Every other case is the answer an unknown code gets, so trying keys says nothing. A voucher an
order already took stays on it, whoever changes the order next; a code moved to another order is
judged again, for whoever moves it. Left out, no voucher without a
holder is found by its key. Needs Adminium 0.4.17.

### The design question

An add-on that keeps designs declares `addOn.checker` and provides the contract `design-check`
(`provides: [{ "contract": "design-check", "version": 1, "server": "dist/check.js" }]`). Adminium
reads what the checker names, asks the add-on's code, and holds each line to the answer (see
[A design an add-on checks](#a-design-an-add-on-checks)). From Adminium 0.3.43.

```json
"checker": {
  "design": "designs",
  "reads": [
    { "id": "ready", "table": "ready_designs", "by": { "column": "id", "from": "design.ready_id" } },
    { "id": "parts", "table": "ready_parts", "by": { "column": "ready_id", "from": "ready.id" } },
    { "id": "base", "table": "bases", "by": { "column": "id", "from": "design.base_id" } },
    { "id": "areas", "table": "base_areas", "by": { "column": "base_id", "from": "base.id" } }
  ]
}
```

| Field | Rule |
|---|---|
| `design` | The add-on's own table of designs: what a line's design link points at. |
| `reads` | Up to 8 keyed reads of its own tables, in order: `{ "id", "table", "by": { "column", "from" } }`. `from` is `design.<column>` (of the line's design row) or `<id>.<column>` of an earlier read; a read takes the rows whose `column` holds one of those values. `design` is no read's id. |

For each line, at most 400 rows in all are read; past that the line is refused by name. Every
read is keyed: there is no read of a whole table. The add-on's settings row is handed in too. See
[Checking a design](/guides/add-ons-with-tables/#checking-a-design) for the contract and its
testing kit.

### Shapes

A shape is what an app's tables are [built on](#tables-built-on-an-add-ons-shape): named parts, each
with its columns, rules and states, the document profiles made for an app's tables, and the
messages an app built on it sends.

| Field | Required | Rule |
|---|---|---|
| `name` | yes | kebab-case. An app names the shape `<add-on key>/<name>@<version>`. |
| `version` | yes | 1–99. A change an app's tables cannot follow is a new version. |
| `parts` | yes | At least one, keyed by a snake_case part name: `{ "columns", "states"? }`, with 1–60 [columns](#columns) and optional [states](#states). |
| `documentProfiles` | no | Up to 8 [documents](#documents), each naming the `part` it is drawn for instead of a `table`, with no `addOn` and no `feature`. |
| `outbox` | no | `{ "producers", "templates"? }`: 1–16 [producers](#outbox), whose tables are the shape's parts, and up to 16 templates, each an [email template](#emailtemplates) with a `kind` (the producer's) instead of a `key`. |

A part is checked the way an app's tables are, with the parts of all the add-on's shapes as the
tables. A column's `references` names another part of the same shape (`"document"`), or a part of
another of the add-on's shapes (`"quote@1/document"`). A rule in a part that reads a setting reads
one of the add-on's own (`{ "addOn": "<its key>", "setting" }`), since the add-on cannot know an
app's settings row.

A part may also carry the rules an app's table gets: `postings`, `adjust` and `indexes`. A shape
with such a part is not built as new tables: an app adds it to tables it already has, under its own
names, and writes no `builtOn`. A part of such a shape may say what its rows are to a price rule
that prices the same table, with `inAdjust`: `{ "excludes": "<column>" }` (a row that fills the
column takes no reduction, as a gift-card load) or `{ "paidBy": "<column>" }` (a row that fills it
is something sold that pays later, as a voucher). The column is one of the part's. The app's price
rule then names it on its line (`excludes`, `paidBy`); a tool that adds the shape writes it there.

### Steps for Automations

`addOn.steps` gives the owner's rules up to 8 steps of the add-on's own. A step is a **named
write of one row** of one of the add-on's tables: Adminium writes the row through the same door
as a rule's own "create a record", so the table's column rules, its ledgers and the add-on's
outbox do the rest. No code of the add-on runs in a rule.

```json
"steps": [{
  "key": "issue-voucher",
  "name": { "en-US": "Issue a voucher", "…": "…" },
  "does": { "en-US": "Sends a voucher to one person", "…": "…" },
  "inputs": [
    { "key": "to", "kind": "email", "required": true, "label": { "en-US": "Send to", "…": "…" } },
    { "key": "worth", "kind": "choice", "required": true, "label": { "…": "…" },
      "options": [{ "value": "percent", "label": { "…": "…" } }] }
  ],
  "writes": { "table": "vouchers", "values": {
    "holder_email": { "input": "to" }, "worth": { "input": "worth" },
    "note": { "text": "From a rule" }, "issued_note_at": { "token": "now" } } }
}]
```

| Field | Rule |
|---|---|
| `key` | Kebab-case, unique among the add-on's steps. A rule names the step by it. |
| `name`, `does`, each `label` | A text in every one of the eight languages (60, 160 and 60 characters). |
| `inputs` | Up to 8. `kind` is `text`, `email`, `number`, `choice` (with `options`), `record` (with `table`: a row of one of the add-on's tables is picked, and its key is the value) or `person` (whose row of a people table the step is about; see below). `required` makes the rule unfinished until it is filled. `help` is a line under the field, in every language (160 characters). |
| `options[].help` | A line under one choice, in every language (160 characters): the rule editor then draws the choice as cards. |
| `record` inputs: `by`, `where` | `by` names the row by a unique column of its table in place of its key (a survey by its `slug`): the rule keeps that value, and the run finds the row by it and writes its key. `where` (1–3 `{ "column", "eq" }`) holds the rows that may be picked to those values, in the editor's list and at the run: a name that finds none fails the step by name. |
| `writes.table` | One of the add-on's own tables. |
| `writes.values` | A column → `{ "input": key }`, `{ "text": "…" }` (plain text, no braces), `{ "token": "now" \| "ruleName" \| "recordLabel" \| "recordTable" \| "recordKey" }` or `{ "person": key, "field": "email" \| "name" \| "language" \| "company" \| "table" \| "key" }`. |

The validator refuses a step that could not run: a table or column that is not the add-on's, a
column Adminium decides (its key, a `code`, `stamp`, `rollup`, `formula`… rule), an input no
value reads, a column that must hold a value and that nothing fills, and such a column filled
from an input that is not `required`. An input the rule leaves empty is left out of the row, so
the column's own default or rule stands.

What an owner fills an input with is text that may carry `{{record.<column>}}`. A personal column
of the rule's record is read only for an input whose value goes **only** into columns the add-on
marks `personal` itself; such a value is never written to a run's log.

A manifest that gives steps sets `compatibility.minAdminiumVersion` to `0.3.22` or later.

**A step about a person** (a survey's invitation, for one). A `person` input is filled in the rule
with `@record` (the rule's record itself, on a table an app declares in `people`) or
`@link:<column>` (the person one link column of the record names: "the job's main contact"; a
column that copies a link through another counts as that link). One hop, never two; the save
refuses any other table. Its fields fill the step's columns: `email`, `name`, `language` (the
install's own language where the person's table keeps none), `company` (the label of the
company the people declaration links them to), and `table` and `key` (their row as the consent
log names it, so a "no" given by the person's row is heard). The address and the name are
personal: they go only into columns the add-on marks `personal`, and are never written to a
run's log (a test run says "found (kept private)"). A record that names nobody, or somebody with
no address, fails the step by name and writes nothing.

`recordTable` and `recordKey` are the rule's record as other rows name it: its table's stored
name (`<app>:<table>`, what a [record tab](#a-tab-on-another-tables-record)'s `match.table` holds; a column holding
it carries `rules.tableRef`) and its key as text. A table on which a rule runs one of the
add-on's steps counts as `linked` for the add-on's record tabs.

A step's row whose key is a text column nothing else fills is given a fresh id.

`person`, `by`, `where`, `help` and the two record tokens need Adminium `0.3.41`.

### What an add-on tells the assistant

`addOn.assistant` is text, in two parts, and either may be left out:

```json
"assistant": {
  "tables": {
    "vouchers": { "is": "A single-use code issued to one person.", "columns": { "uses_left": "How many times it can still be used." } }
  },
  "questions": [
    { "key": "unused", "text": { "en-US": "Which vouchers were never used?", "…": "…" } },
    { "key": "batch", "page": "offers-voucher-batches", "text": { "…": "…" } }
  ]
}
```

| Part | Rule |
|---|---|
| `tables` | One of the add-on's own tables → `is`, one English line (200 characters) on what a row of it is, and `columns`, a line (160) for a column that needs one. The assistant is given them with the schema, as the add-on's words about its table, wherever it looks at that table. |
| `questions` | Up to 8 questions a person might ask, in every one of the eight languages (120 characters). Shown as starters in the assistant's panel on the add-on's pages, under the add-on's name. With `page` (one of the add-on's page refs, generated or its own) a question is shown on that page only. |

It names no tool, grants no read and switches nothing on. A reader who may not read a table is
told nothing of it; the lines travel as data inside the schema tool's answer, never as
instructions; and no other key is accepted. A manifest that uses it sets
`compatibility.minAdminiumVersion` to `0.3.22` or later.

### Stock words

`addOn.words` names a question a page may ask of one of the add-on's [ledgers](#ledgers) with
nothing written: for each row asked about, is one of it `in`, `low` or `out`. A manifest that uses
it sets `compatibility.minAdminiumVersion` to `0.3.18` or later.

```json
"words": [{ "id": "units-left", "ledger": "units", "action": "use", "input": "what",
            "showLeftBelow": { "setting": "show_left_below" } }]
```

| Field | Rule |
|---|---|
| `id` | kebab-case, unique among the add-on's words. |
| `ledger`, `action` | One of the add-on's ledgers and one of its actions. The add-on's code is asked what that action would do for a quantity of one, in the action's `words` mode. |
| `input` | The action's input that takes the row asked about. |
| `showLeftBelow` | `{ "setting" }`: a column of the add-on's [settings table](#an-add-on-with-tables-of-its-own). A customer is told how many are left only when fewer than the number it holds are, and only for today. Without it, never. |

A customer's page asks through a public entry of the table the rows are of, with
`"kind": "availability"`, `"methods": ["GET"]` and `"words": "<add-on key>:<id>"` in place of a
limit of the table; such an entry takes no `rule`, `showLeft`, `under` or `unlockBy`. The page asks
`GET /public/availability/<entry>?under=<id>,<id>` with up to 60 row ids. The answer lists
`{ "id", "state", "left"? }` for each row a plain read of the same key would show; any other row
is left out. Answers are kept for five seconds. An add-on that cannot answer (switched off, not
loaded, its code failing) says nothing and every row reads `in`: a page never says "sold out"
because an add-on is off, and the save still refuses what is not there.

Staff ask `GET /api/v1/words/<add-on key>/<id>?table=<stored name>&ids=<id>,<id>` and are told the
same, never from a kept answer. A caller who also reads the add-on's stock tables is given the
figure behind the word: the exact count, the batch a use would take and its expiry, and the line
that runs out first. When the add-on cannot answer, staff are told so (`409`), never "in stock".

### A tab on another table's record

`addOn.recordTabs` adds a tab of the add-on's rows to the record page of another table: the stock
a dish uses, on the dish. The tab is declared, not coded. Adminium draws it with the page's own
parts and the reader's own grants. A manifest that uses it sets
`compatibility.minAdminiumVersion` to `0.3.18` or later.

```json
"recordTabs": [{
  "id": "stock", "label": { "key": "kit.tab.stock", "fallback": "Stock" },
  "table": "links", "match": { "table": "source_table", "row": "source_row" },
  "on": "linked",
  "columns": ["item_id", "qty", "note"], "edit": ["qty"],
  "add": { "pick": { "table": "items", "label": "name" } }, "remove": true,
  "empty": { "key": "kit.tab.empty", "fallback": "Nothing is linked yet." },
  "summary": { "words": "units-left" },
  "actions": [{ "id": "use", "label": { "key": "kit.tab.use", "fallback": "Use stock" },
                "child": { "table": "uses", "form": ["qty"] } }]
}]
```

| Field | Rule |
|---|---|
| `table`, `match` | The add-on's own table whose rows the tab lists, and its two columns that say which record a row belongs to: `match.table` holds a table's stored name (`"rules": { "tableRef": true }`), `match.row` the row's key as text. |
| `on` | `"linked"`: every table a [posting rule](#postings) hands in to this add-on as the row asked about. Or up to 24 tables by their stored names. |
| `columns` | 1–8 columns shown. `edit` lists those a reader who may change the rows edits in place. |
| `presence` | Date columns among `columns` shown only as there or not, each `{ "column", "yes", "yesLabels", "no", "noLabels" }`: `yes` and `no` are the words, like `label`, and `yesLabels` and `noLabels` give them per language. The date is never sent to the tab. A tab with `presence` only lists rows: it has no `edit`, `form`, `add`, `remove` or `actions`. From `0.3.71`. |
| `add` | `{ "pick" }`: a row is added by picking a row of another of the add-on's tables, shown by its `label` column. One pick, or two (an item or a kit). |
| `remove` | `true`: a row may be removed from the tab. |
| `form` | 1–8 columns: one row edited as a form, in place of a list. |
| `summary` | `{ "words" }`: one of the add-on's [stock words](#stock-words), whose answer heads the tab. |
| `actions` | 1–2 buttons that add a row of another own table for the same record. |

An app's table has the tab only while the add-on is connected to that app and switched on. A
reader who cannot read the add-on's table has no tab; one who can is offered only what their role
allows. A tab is drawn before any code of the add-on runs, so its words in the other languages
sit beside each message, by tag: `labels` beside `label`, `empties` beside `empty`, and `labels`
on each of its `actions` (`"labels": { "de-DE": "Bestand" }`). A reader whose language is not
there reads the English. The rest of the tab's words are Adminium's.

### A panel on another table's record

`addOn.panels` draws one of the add-on's own screens, from its own bundle, in a tab of the record
page of every table that links into one of its tables through a `rules.addOnLink` column: a
design editor on an order line. From Adminium 0.3.43.

```json
"panels": [{
  "id": "customiser-design", "on": "designs", "client": "dist/panels/design.js",
  "title": { "key": "customiser.panel.design", "fallback": "Design" },
  "titles": { "de-DE": "Entwurf" }, "order": 10
}]
```

| Field | Rule |
|---|---|
| `id` | kebab-case, under the add-on's key (`<key>-…`), apart from its pages' refs: the panel's address and its permission, `page:<id>:view`. A role of the add-on grants it as it grants one of its pages: `page:@<id>:view`. |
| `on` | One of the add-on's own tables. The panel shows on the record page of each table with a `rules.addOnLink` column into it. |
| `client` | The file its route serves; its default export is the panel. A file of its own: never a page's or a slot fill's. |
| `title`, `titles` | Its tab's name, and the name in the other languages, by tag: the tab is named before any of its code runs. |
| `order` | 0–999: where its tab stands among the record's panels, lowest first. |

A panel is shown, and its code served, only while the add-on is installed and — on an app's table
— connected to that app and switched on, and only to a reader who reads the row, holds a grant on
the `on` table, and holds the panel's permission. Its code is served by
`GET /api/v1/add-ons/<key>/panels/<id>/bundle?connection=&table=&row=`, which asks all three
again (the row with the reader's row limits: `404` for a row they do not reach, `403` for a
missing grant or permission), pinned to the fingerprint the add-ons list gives for it, and never
by the open bundle address. The add-ons list names a panel's file only to a reader who holds its
permission.

The panel's default export is handed `{ connectionId, table, row, linked }`: the record's table
and key, and the key of the add-on's row it links to (`null` when the link is empty). It runs with
the [data kit](/guides/add-ons-with-tables/#the-data-kit) of the add-on's own tables: it reads the
tables that hand it rows as the kit's hosts, and writes only its own. A fill of the slot
`record.editor.panel` is drawn as nothing, whether or not its file is there.

### An add-on that works with another

An add-on never requires another, and may name up to 8 in `addOns.suggests`. Naming one lets it
ship a [document](#documents) the other draws and list the other's rows by a
[pair](#a-list-of-an-add-ons-rows). Each works only while
both are installed: a document whose add-on is absent is not made, and is made the moment that
add-on is installed, and an email that would carry it goes without it.

### What a typed code may find

`addOn.lookUp` says which of the add-on's tables a typed or scanned code is looked for in, and
what the answer may carry. Adminium reads the row; the add-on's code does not. A manifest that
uses it sets `compatibility.minAdminiumVersion` to `0.3.18` or later.

```json
"lookUp": {
  "kinds": [
    { "id": "gift-card", "table": "gift_cards", "code": "code", "prefix": "GC-",
      "show": ["label", "status", "balance"],
      "rows": { "table": "card_ledger", "via": "card_id", "columns": ["at", "kind", "amount"] } },
    { "id": "pack", "table": "vouchers", "code": "code", "prefix": "PK-",
      "where": [{ "column": "worth", "eq": "pack" }], "show": ["status", "uses_left"] }
  ],
  "address": { "table": "gift_cards", "column": "owner_email", "show": ["status", "balance"] }
}
```

| Field | Rule |
|---|---|
| `kinds` | 1–6, tried in order. `table` is one of the add-on's own; `code` is a text column with a `code` rule, or a unique one. |
| `prefix` | Two capitals and a dash. A typed value that starts with it is that kind's and no other's; no two kinds share one. |
| `where` | Up to 2 conditions `{ "column", "eq" }` or `{ "column", "in" }` on the row. Two kinds that read one table differ by it. |
| `show` | 1–16 columns of the found row the answer carries. |
| `rows` | One table of history, newest first: `via` is its foreign key to `table`, `columns` 1–8 of its columns. |
| `address` | Rows found by a customer's address instead of a code. `column` carries `normalize: "email"`. |

An answer never carries the code column, a `secret` column or a code kept from staff: a page shows
what was typed. A document kind may also be drawn on `a6`, a card of 105 × 148 mm, beside `a4`,
`letter` and `receipt-80mm`.

### PIN doors

`pinDoors` puts a shared tablet at the door: people touch their name, type a PIN and press a button,
signed in to nothing. Adminium serves the page (`/x/pin`), keeps the tablets and the PINs, and writes
the row. The guide [explains it with an example](/guides/add-ons/shared-tablet/). A manifest that
declares it sets `compatibility.minAdminiumVersion` to `0.4.17` or later. An add-on declares 1 or 2.

Every table a door names is the add-on's own, and none is private, special or read-logged: a shared
tablet never reaches such a table. One with `access: 'named'` may be the table an act makes its row in,
as long as the door reads nothing of it: it is not the table of `people`, `places`, `keepers` or `next`.

| Field | Rule |
|---|---|
| `id` | Kebab-case, unique among the add-on's doors |
| `title` | What the page is called, by language |
| `people.table` | One row for each person and place. Somebody who works at two places has a row for each |
| `people.who` | Whose PIN it is: the same value in two rows is one person with one PIN |
| `people.name` | The short name everybody at the door may read |
| `people.place` | A link to `places.table` |
| `people.where` | Which rows stand on the list: 1–4 of `{ "column", "eq" }`, all of which hold |
| `people.number` | What a person types where the names are switched off |
| `people.here` | `{ "column", "in" }`: who is there now, shown by a green point |
| `people.user`, `people.email` | Their account (a staff column) and their address: a new start code is told there |
| `places` | `table`, `name` and `timeZone` (an IANA name): a day is counted by the clock of the place |
| `keepers` | `table`, `place`, `user` and an optional yes-or-no column `while`: who looks after the tablets, start codes and noted taps of a place, beside whoever may update `places.table`. Where it is `people.table`, a row counts only while `people.where` holds |
| `acts` | 1–6 buttons, see below |
| `sortedUntil` | A moment of the person's row after which no button is likelier than another: all stand large |
| `writes` | The columns Adminium fills in, see below |
| `next` | What is planned: `table`, `row` (a link to `people.table`), `starts`, `ends`, and optionally `while` (`{ "column", "in" }`), `says` (a text: the job), `label` ("Your shift {value}") and `none` (what is said when nothing is planned). It also puts whoever starts or ends within the hour first |
| `shows` | 1–4 values of the person's own row, read after the right PIN: `{ "column", "label", "as"?, "more"? }`. "{value}" in a label is where the value goes; `"as": "minutes"` says a whole number as hours and minutes; `more` is 1–4 further values that open by a touch |
| `settings` | Columns of `addOn.settingsTable` the owner turns the door with: `on` and `names` and `here` (yes or no), `digits` (4 or 6) |

A column in `shows`, `more` or `next.says` is never a secret, a code, a link, a member of staff or
personal data.

**An act** makes one row and changes none:

| Field | Rule |
|---|---|
| `id`, `label` | Its name, kebab-case, and the words on its button |
| `hint` | A smaller second line, for two buttons that do nearly the same |
| `icon` | `in`, `break`, `back` or `out` |
| `done` | What is said once it is written, with "{time}" where the time goes |
| `first` | `{ "column", "in" }`: when the button is the likely one. It then stands large. It is offered at any time |
| `only` | `{ "column", "past": true }`: offered only once this moment has passed. For a button beside the others; at least one act has no `only` |
| `create` | `{ "table", "set" }`: the row, with fixed values. `set` never names a column of `writes` |

**`writes`** names columns of every table an act creates in:

| Field | Column |
|---|---|
| `row` | The link to the person's row |
| `saidAt` | The moment of the press |
| `saidOn`, `dayBefore` | Its day at the place, and the day before it |
| `device` | The tablet's name: a text of 64 characters or more |
| `codeRound` | Which of the person's start codes the PIN goes back to: 1 for the first |
| `doubt` | Why the time may not be true: a nullable choice of `before-seen`, `ahead` and `clock` |
| `late` | Whether the tablet had no signal and sent it later |
| `channel` | `{ "column", "is" }`: how the row came |
| `key` | The press's own key: a unique text of 64 characters or more. Sent twice, it makes one row |

`row`, `saidAt`, `device`, `doubt` and `key` are required. A row made at a door passes the add-on's own
rules like any other. One that a rule refuses is noted for the lead, never lost.

### Live chat

`addOn.chat` names the add-on's own tables that hold a live chat on the owner's website. Adminium
keeps every conversation for the visitor: it draws the window, takes and writes each message, runs
the automatic answers and records what the answerer chose. No code of the add-on runs for a
visitor. The add-on brings the tables and the staff screens. A manifest that declares it sets
`compatibility.minAdminiumVersion` to `0.3.64` or later, files the add-on under the `marketing`
category, and declares no `forms` beside it.

```json
"addOn": {
  "settingsTable": "chat_settings",
  "chat": { "conversations": "conversations", "messages": "messages", "answers": "answers", "choices": "choices" }
}
```

All four are required, each a table of its own. Each has a numbered key: an `int` or `bigint`
column with `"role": "pk"`, which Adminium numbers. A message's key is the point a visitor's window
asks for messages after. Adminium alone writes the conversations, the messages and the choices. No
role may create, update or import them, an app's grant only reads them, and no step writes them;
staff read and delete them. One grant is the exception: `update` on the conversations, for a role or
an app's grant, says who may answer them (take, reply, close, reopen, make an enquiry) through
Adminium's own chat routes. Even then nobody changes a row of the three tables by any other door.
Staff write the answers and the settings row. No public entry of the
add-on opens any of the four tables. A further column of a table Adminium alone writes is nullable
or has a default.

Each table has these columns, by these names, as Adminium reads and writes them. A table may add
its own. A `text` column given here a length takes at least that many characters, or has no
`maxLength`. A column marked "empty" is `nullable`; every other one is not.

**`conversations`**, one row per conversation:

| Column | Type | What it holds |
|---|---|---|
| `started_at` | `timestamptz` | When the visitor opened it. |
| `last_message_at` | `timestamptz` | When its newest message was sent. |
| `state` | `enum` `bot`, `waiting`, `open`, `closed` | With the automatic answerer, waiting for a person, with a person, or over. |
| `language` | `text` 10 | The language the window was drawn in. |
| `name`, `email` | `text` 200, `text` 320, empty | What the visitor typed. Never confirmed. |
| `came_from` | `text` 2048 (so no `maxLength`), empty | The page the window was opened on, without its query. |
| `outside_hours` | `bool` | Started while nobody was in. |
| `taken_by`, `taken_at` | `text` 64, `timestamptz`, empty | The staff member who took it, and when. |
| `last_visitor_at`, `last_staff_at` | `timestamptz`, empty | When the visitor's window, and a staff member, were last seen. The visitor's is their presence. |
| `closed_at` | `timestamptz`, empty | When it closed. |
| `became_table`, `became_key` | `text` 64, `text` 200, empty | The row of an app it became (`<app>:<table>` and its key). |
| `automatic_count` | `int` | How many automatic answers it has had. |

**`messages`**, one row per line of a conversation:

| Column | Type | What it holds |
|---|---|---|
| `conversation_id` | `fk` to the conversations | The conversation. |
| `kind` | `enum` `visitor`, `staff`, `automatic`, `system` | Who wrote it. A `system` line says what happened. |
| `body` | `text` 2000 (so no `maxLength`) | The words. |
| `event` | `text` 30, empty | A system line's word: `taken`, `asked`, `handed-over`, `closed`, `reopened` or `left`; with a support desk also `ticket`, `added`, `handed` (its `answer_ref` is the person it went to) and `passed-on`. |
| `answer_ref` | `text` 64, empty | The answer an automatic message gave. |
| `author_id` | `text` 64, empty | The staff member who wrote it. |
| `drafted` | `bool` | A person sent a reply the assistant drafted. |
| `sent_at` | `timestamptz` | When it was sent. |
| `mailed_at` | `timestamptz`, empty | When it went to the visitor by e-mail, after they left. |

**`answers`**, the answers staff write for automatic replies:

| Column | Type | What it holds |
|---|---|---|
| `ref` | `text` 64, `unique` | The answer's name, which a message and a choice keep. |
| `versions` | `json` | `{ "<language>": { "title", "text", "examples": [...] } }`, the default language required. |
| `active` | `bool` | Offered to the answerer. |
| `position` | `int` | Its place in the list. |

**`choices`**, one row per visitor message the answerer was asked about:

| Column | Type | What it holds |
|---|---|---|
| `conversation_id` | `fk` to the conversations | The conversation. |
| `message_id` | `int` | The visitor's message. |
| `answer_ref` | `text` 64, empty | The answer chosen. Empty when it was handed to a person. |
| `outcome` | `enum` `answered`, `hand-over`, `error`, `budget`, `cap`, `off` | What happened. |
| `model` | `text` 100, empty | The model asked. |
| `tokens_in`, `tokens_out` | `int` | What it cost. |
| `at` | `timestamptz` | When. |

**The settings row.** A chat add-on names its one-row settings table in `addOn.settingsTable`, and
that table has these columns. The row is made from the columns' defaults at install, and a `json`
or `date` column takes no default, so those are empty until staff set them:

| Column | Type | What it holds |
|---|---|---|
| `hours` | `json`, empty | The weekly hours: `{ "mon": [["09:00", "17:30"]], … }`. |
| `time_zone` | `text` 64, empty | The time zone the hours are in. |
| `closed_until` | `date`, empty | Closed until this day, as on a holiday. |
| `welcome`, `outside_words` | `json`, empty | The window's first words, and what it says outside hours, per language. |
| `automatic` | `bool` | Automatic answers are on. |
| `daily_tokens` | `int` | What automatic answers may spend a day. `0` is none. |
| `milo_drafts` | `bool` | The assistant drafts replies for staff on these conversations. |
| `tell` | `json`, empty | Who is told of a waiting conversation: `[{ "kind": "role" or "person", "id" }]`. |
| `transcripts_months` | `int`, empty | How many months conversations are kept; empty keeps them until removed. The add-on ships 12. |
| `theme` | `enum` `light`, `dark`, `visitor` | How the window is drawn: light, dark, or as the visitor's device is set. |
| `takes_app` | `text` 80, empty, optional | The app chats become tickets or rows of, by its key ("Chats become tickets in"). Empty: the first by key. |
| `holidays` | `text` 120, empty, optional | Closed on the public holidays of this Holiday Calendars set: a country, or a country and its area (`GB/england-and-wales`). Empty: no holidays. |

An optional column may be left out: an add-on without it works as before, and an older Adminium
ignores it.

A package that declares chat serves it only when Adminium can vouch for its bytes, as forms are: a
package this build bundles, one downloaded from the catalogue, or a developer's own outside
production. One uploaded by hand installs, and its chat answers "not available".

#### A table opened to a chat

An app opens a table to a question a visitor leaves outside hours through a `publicAccess` entry
under the reserved key `chat`. A visitor who leaves an e-mail and a question then adds a row of the
table:

```json
{ "table": "enquiries", "methods": ["POST"], "key": "chat",
  "writable": ["name", "email", "message"],
  "defaults": { "state": "new", "source": "chat" },
  "anonymous": { "perValue": { "columns": ["email"], "n": 5 }, "perKeyHour": 100, "plainText": ["name"] } }
```

The entry says the words a forms entry may: `table`, `methods` (only `["POST"]`), `key`,
`writable` (at least one), `writableValues`, `defaults`, `requires`, `agrees`, `anonymous`
(required), `requireSetting` and `module`. It names no `source` and no `textConsent`. One `chat` entry per table, and no
entry lets anyone read that table's rows. A table may carry both a `forms` and a `chat` entry. The
app's key and the table's ref, as `<app>:<table>`, fit in 64 characters. No browser key is named
`chat`, and the public API never serves the entry. A manifest that uses it sets
`compatibility.minAdminiumVersion` to `0.3.64` or later. Under an older floor `chat` is not
reserved: an app written for an earlier Adminium that named one of its own keys `chat` keeps it as
an ordinary key.

A chat entry has no map of its own: the row's columns are found by name among `writable`. The
question goes into the first of `message`, `text`, `question` or `body`; the visitor's name into
`name` or `person`; their e-mail into `email`. The entry's `defaults` are written over whatever the
visitor typed, so `"source": "chat"` marks the row. An entry that opens none of the question's
columns takes no question: the question is kept as a conversation in the chat alone. Adminium never
mails the address a visitor types, and records no consent for it.

#### A chat and a support desk

An app that declares a support desk takes chats as tickets, and needs no `chat` entry for
it. A person answering a chat may make a ticket of it or add it to an open ticket they reach,
when they are an active agent of the desk (an active row of its agents, on an active account) and
their role reads its tickets; anyone else is refused with `DESK_NOT_AGENT`. No role needs a create
or change right on the tickets, which the desk alone writes. So an app's agent role answers chats
and makes their tickets with `page:@live-chat:view` and a `tables` hold on the chat's tables. A
question left outside hours becomes a ticket that nobody has taken yet. A ticket made from a
chat is nobody's customer, out of every portal, and
its address is not confirmed. Replies to the chat are not e-mailed while that lasts. The chat's
lines are kept on the ticket's `chatLines` table, staff-only, and later lines follow them. Before
the chat's transcript is deleted, any line the ticket is missing is copied. When the chat is
attached to two or more apps that take chats, the settings' `takes_app` names the one a chat goes
to.

### Landing pages

`addOn.landing` names the add-on's own tables that hold landing pages and their funnels. Adminium
draws a live page for a stranger, from its published copy, and no code of the add-on runs for one.
The add-on brings the tables, the editor and the staff screens. A manifest that declares it sets
`compatibility.minAdminiumVersion` to `0.3.65` or later, files the add-on under the `marketing`
category, and declares neither `forms` nor `chat` beside it. (`addOn.pages` is another word: the
add-on's own staff screens.)

```json
"addOn": {
  "landing": { "pages": "pages", "funnels": "funnels" }
}
```

Both are required, each a table of its own, and each has a numbered key: an `int` or `bigint`
column with `"role": "pk"`. A funnel's step and a link to another page name a page by it. Staff
write both tables: a role or an app's grant may create, update and delete them. No public entry of
the add-on opens either table. A further column is nullable, has a default, is decided by a rule
(a `stamp`, a `code`), or is a time or a date with `"role": "updated_at"` or `"role": "created_at"`,
which Adminium stamps on every write:

```json
{ "ref": "updated_at", "type": "timestamptz", "role": "updated_at" }
```

Each table has these columns, by these names. A table may add its own. A `text` column given here a
length takes at least that many characters, or has no `maxLength`. A column marked "empty" is
`nullable`; every other one is not.

**`pages`**, one row per page:

| Column | Type | What it holds |
|---|---|---|
| `name` | `text` 200 | Staff's own name for the page. A stranger never sees it. |
| `slug` | `text` 80 | The last part of its address, `/x/pages/<slug>`. |
| `state` | `enum` `draft`, `live`, `off` | Being written, served to strangers, or switched off. |
| `language` | `text` 10 | The one language the page is written in. |
| `draft` | `json` | The page as staff are writing it. It may carry Milo's marks. |
| `published` | `json`, empty | The page as published. Strangers see only this. |
| `published_at` | `timestamptz`, empty | When the published copy was written. Adminium sets it. |
| `updated_at` | `timestamptz` | When the row last changed. |

**`funnels`**, one row per funnel:

| Column | Type | What it holds |
|---|---|---|
| `name` | `text` 200 | The funnel's name. |
| `steps` | `json` | At most 8 steps, in order: `[{ "kind": "page", "key": "<row key>" }]` for a page, and `{ "kind": "form", "key": "<row key>", "addOn": "<forms add-on key>" }` for a form (two forms add-ons may hold the same row key). |
| `rule_id` | `text` 64, empty | The rule picked as what happens after the funnel. |

**A slug** is lower-case letters, digits and dashes, 1 to 80 characters, with no dash at either
end. It is never one of the addresses' own words (`api`, `assets`) nor a word a sign-in, a code, the
staff side or a bill is known by: `login`, `log-in`, `logon`, `signin`, `sign-in`, `account`,
`password`, `reset`, `verify`, `verification`, `auth`, `oauth`, `sso`, `2fa`, `admin`, `wp-admin`,
`billing`, `payment`, `payments`, `invoice`, `support` or `security`. A page is published only at a
slug no other page of its table holds (judged again under a lock as the row is written, so two
publishes at one moment cannot both take it). When two installs serve the same slug, the oldest
install with a live page at it answers.

**Publishing.** Adminium seals the columns that publish a page, whoever writes the row and through
whatever door. A write that sets `state` to `live`, writes `published` or `published_at`, or moves a
live page to another slug, is refused unless the row it leaves has a `published` copy that is a
whole page document, carries no Milo mark, and has a slug that keeps the rule above and that no
other page holds.
The refusal is a `422` whose `details.reason` is `landing-unparsable`, `landing-marked` or
`landing-slug`. Adminium writes `published_at` itself whenever `published` changes, and ignores a
value the client sends. Switching a page `off`, or back to a `draft`, is always allowed. Milo never
publishes: a change it proposes may write a page's `draft`, and never its `state`, `published` or
`published_at`, whatever the person's own rights (`403`, reason `landing-assistant`). Every block
Milo adds or changes in a `draft` is marked (`"milo": true`) as it is written, so a person looks at
each before the page can be published.

**The page document**, in `draft` and `published`, is read by `@adminium/add-on-contracts/landing`
on both sides:

```json
{ "v": 1, "title": "Open day", "description": "Sit in the new booths and try the desks.",
  "picture": { "file": "<file id>", "alt": "The showroom in Leeds" },
  "blocks": [
    { "id": "intro", "kind": "hero", "heading": "Open day at our Leeds showroom",
      "text": "Thursday 18 September, 10:00 to 19:00.",
      "button": { "label": "Book a time", "link": { "kind": "form" } } },
    { "id": "book", "kind": "form", "form": "7", "addOn": "forms" }
  ] }
```

`title` holds up to 70 characters and `description` up to 200. A page holds at most 60 blocks.
Every block has an `id` of its own on the page (letters, digits, `_` and `-`, up to 40), and Milo
marks a block it drafted with `"milo": true` until a person has looked at it. The blocks:

| Kind | Fields |
|---|---|
| `hero` | `heading` (120), `text` (600), `button` (`label` 60 and `link`), `picture` |
| `heading` | `text` (120). Its level is the page's to decide. |
| `text` | `text` (5000): paragraphs, split at a blank line. |
| `picture` | `picture` |
| `button` | `label` (60), `link` |
| `columns` | `columns`: 2 or 3 of `heading` (120), `text` (2000), `picture` |
| `features` | `title` (120), `items`: 1 to 12 of `icon`, `heading` (120), `text` (600) |
| `quote` | `text` (600), `who` (120) |
| `questions` | `title` (120, written in the page's language, "Questions and answers" by default), `items`: 1 to 20 of `question` (200), `answer` (2000) |
| `spacer` | `size`: `s`, `m` or `l` |
| `form` | `form`, the key of a form in the forms add-on's forms table, and `addOn`, that add-on's key |

`button`, `picture` and `heading` of a column, and a feature's `title` and `icon`, are optional; the
rest are required. A feature's `icon` is one of `check`, `star`, `heart`, `shield-check`, `clock`,
`calendar`, `map-pin`, `phone`, `mail`, `truck`, `leaf`, `sparkles`, `zap`, `wind`, `volume-x`,
`move`, `users`, `wrench`, `thumbs-up` and `lock`. There is no footer block (the page's footer is
Adminium's), no pay link and never a block of code.

Every text is plain text, with no HTML, no markdown and no link inside it. Markup typed into a text
is shown as the characters typed. A text holds no control character, and only `text`, a hero's
`text`, a column's `text`, a feature's `text`, a quote and an answer may hold a line break.

A **link** is one of `{ "kind": "url", "href": "https://…" }` (an absolute `https:` address of up to
2048 characters, with no user or password: `http:`, `javascript:` and `data:` are refused),
`{ "kind": "page", "key": "<row key>" }` (another page of this add-on) or `{ "kind": "form" }` (the
form block on this page, which the page then must have).

A **picture** is `{ "file": "<file id>", "alt": "…" }`, with a description read aloud of up to 300
characters, or `{ "file": "<file id>", "decorative": true }` for one that is only decoration. The
file is one the page owns, named by its id, never an address or a `data:` URL.

The page has one main heading: the first hero's, else the first heading's, else its `title`, drawn
for screen readers only. Every other heading of a block is a section's, and an item under a titled
block is under that section.

A package that declares landing pages serves them only when Adminium can vouch for its bytes, as
forms and chat are.

**The site format (`format: 2`).** On a server with sites switched on, an add-on may write its pages in
the site page format instead, by saying so in its block, with `compatibility.minAdminiumVersion`
`0.3.96` or later:

```json
"addOn": {
  "landing": { "pages": "pages", "funnels": "funnels", "format": 2 }
}
```

`format` is `1` (the page document above, the default) or `2`. The choice is the install's: two
installs of one add-on, on two databases, can be at different versions and formats. At format 2:

- `draft` and `published` hold a site document (`"v": 2`) in its landing profile, read by
  `@adminium/site`. A version 1 page written to either column is converted as it is written, its
  Milo marks carried onto the sections that held them.
- The seal checks the same three things of a site document: it parses in the landing profile, no
  section carries an `ai` mark, and the slug keeps the rule. Through the assistant's door, every
  section Milo adds or changes (any text or picture under it) is marked `"ai": true`, and a mark is
  never taken off.
- `POST /api/v1/landing/<add-on>/draft` answers the draft as a site document; a format 1 install
  still gets a version 1 page.
- When an install is updated to a version that writes format 2, Adminium moves its stored pages as
  part of the update: every valid version 1 copy is rewritten in the site format, in one
  transaction, its dates kept, and the version 1 copy of each row is kept by the server first. A
  row holding neither format is left as it is and named in the audit row
  (`landing.converted`). `adminium pages restore-v1 <install>` writes the kept copies back, for an
  install put back on an older version.

Visitors are served the site format on such a server, whichever format a page is stored in: the
pages door draws it, and an app's customer side reads it from `_pages/` only when it asks for it
(see "Showing pages in a customer side").

**Visits as funnel steps.** An add-on whose `compatibility.minAdminiumVersion` is `0.3.98` or later
may read more of what Adminium counts, as a funnel's steps: `GET /api/v1/landing/<add-on>/visits/steps`
lists what may be a step (each app's site with its pages and counted buttons and links, each app's
counted entries with their most seen rows, and the add-on's own pages' counted buttons and links),
and `GET /api/v1/landing/<add-on>/visits?kind=site-page|row-view|click` answers one kind's views or
clicks per day. These are counts summed over every visitor, never one visitor's visits, and each
answer says whether its measure is counted now (Analytics › Tracking). Who may read them is who may
read the add-on's funnels and, for an app's site, the Analytics grant, and for its counted rows,
also the read of their table. An add-on with an older floor, or an older Adminium, is answered 404:
offer these steps only once the steps read answers. The kinds, the floor and the answers' shapes are
in `@adminium/add-on-contracts/landing` (`VISIT_STEP_KINDS`, `VISIT_STEPS_FLOOR`). A button or link
of a page marked **Count clicks** (`"measure": "<name>"` in the site format) has its clicks counted
on a live page, under that name, for visitors who said yes to measuring.

#### The pages door

A live page answers at `/x/pages/<slug>`, on the public address, on every host mapped to the add-on
pages and on an app's customer domain alike. Its data is read from `/x/pages/api/<slug>` and its
pictures from `/x/pages/api/<slug>/pictures/<file id>`. A page answers only while its row is `live`,
its `published` copy is a whole page document with no Milo mark, its add-on is switched on and
vouched for, the privacy notice is set, and visitors can reach the server (the forms door's own
check). Anything else, a draft, a page switched off, a slug nobody has, a copy that no longer reads,
answers one same "This page isn't available." `?preview=1` draws the page's `draft`, marks and
all, for a signed-in person who may read the whole pages table (a role held to some of its rows is
refused); it sends nothing, counts nothing, is never indexed, and its pictures are never cached.
Every other request to the door is a stranger's, whatever cookie it carries: a signed-in person's
session is not read there. A host's home page may be a live page: `/x/pages/<slug>`, never the door's `api`.

**The head.** Adminium writes the page's head on the server, so a link preview, which runs no
script, sees the page: `<html lang dir>` from the page's language, `<title>` from `title`, the
description, `og:title`, `og:description`, `og:type`, `og:url`, `og:locale`, `og:image` (the
sharing `picture`, as an absolute address), `twitter:card` (`summary_large_image` with a picture,
else `summary`) and `<link rel="canonical">`. Every value is escaped.

**Where it is indexed.** A page has one canonical address: the mapped pages host whose home it is,
else the first mapped pages host by name, else the public address. A live page asked on that host
may be indexed; everywhere else it answers `noindex` and names the canonical address. A preview,
a form, the chat and every page of a trial are always `noindex`.

**Pictures.** A page shows only pictures it owns. Choosing one for a page, from Files or from the
person's computer, makes a copy of it for that page: a PNG, JPEG, WebP or GIF of at most 5 MB,
read again and stripped of what the camera wrote beside it; never an SVG. The door serves a copy
only while the live page that owns it names it, and keeps it in a browser five minutes, so a page
switched off stops showing it. The add-on's editor makes the copy through
`POST /api/v1/landing/<add-on>/pictures?page=<page key>` (the picture as the body, or
`{ "file": "<file id>" }` for a file of Files the person may read), for someone who may change the
pages; a picture refused answers `422`, reason `picture-refused`. `GET /api/v1/landing/<add-on>/status`
names the add-on's install (what its pages' view counts are read under), the time zone the counts'
days are in and how many months they are kept, and says whether visitors can reach the pages, whether the privacy notice is set, the public address,
the mapped pages hosts and, with `?page=<page key>`, the page's address on each and which host it
is home of.

## Validation

Adminium validates a manifest when a package is uploaded or downloaded from the catalogue, and
refuses an invalid one before anything is written. The refusal lists every problem,
each with the path of the field (`requiredSchema.tables.0.columns.2.default`) and a message. The
checks are:

- **The schema.** Every field on this page, its type and its limits. Every object is strict, so a
  misspelled or unknown field is an error.
- **Cross-references.** Every name the manifest uses must be declared in it, and be of the right
  type: a rule's columns, a formula's inputs, a setting a rule reads, a capacity's or a booking's
  tables and columns, a table's states and the child tables tied to them, a public entry's table
  and columns, a public key's role, the outbox's columns and templates, a document's columns, an
  add-on a shape or a document needs, a page's feature, an option list, a foreign key's target. A `PATCH` without a claim, a writable column that Adminium decides, and an
  `availability` entry on a table with neither `capacity` nor `booking` are refused, along with
  every rule stated in the sections above.
- **Policy.** The publisher must be `adminium`, or `local` for an app installed from a file, and the key must not be reserved.
- **The version floor.** An app or add-on whose `minAdminiumVersion` is newer than the server is
  refused with a message naming both versions, including when an older server cannot parse a
  newer manifest.
- **The install plan**, against the operator's database: name lengths for that database (63 bytes
  on Postgres and SQLite, 64 on MySQL, including foreign key names `fk_<table>_<column>`), role
  names, page forms, email template blocks, public endpoints, and tables that are taken.

There is no published JSON Schema file for manifests. The schema itself is published as the
`@adminiumjs/manifest` npm package. Its `validateManifest(document)` runs the schema,
cross-reference and policy checks and returns every issue, so an app's own CI can refuse a bad
manifest before it is released.

Beside `issues`, `validateManifest` returns `warnings`: advice that never refuses a manifest. A
manifest with warnings validates. Today there are four:

- a column that is neither nullable nor given a `default`, a role or a rule that fills it will be
  `NOT NULL` once installed, so every new row must give it a value, and a draft saved half-filled
  is refused;
- a `text` column in a [unique set](#columns-unique-together) with no `normalize` (and no `code`
  rule): MySQL compares text ignoring case and accents, Postgres and SQLite do not, so give it
  `normalize: "email"` or `"trim"`;
- a [setting](#settings) whose key reads like bank details and is not `secret`: a setting that is
  not secret is published to the customer side;
- a capped balance whose `of` is a formula reading a column that stays writable while the capped
  rows can exist: a bulk edit or an import settles the balance without the cap (see [Totals that
  count and climb](#totals-that-count-and-climb)).

Keep warnings apart from issues in your CI, so that new advice never fails a build.

```json
{ "ok": true, "manifest": { … }, "warnings": [
  { "path": "requiredSchema.tables.2.columns.4",
    "message": "\"invoices.client_id\" has no default and is not nullable, so it will be required at install: every new row must give it a value" } ] }
```
