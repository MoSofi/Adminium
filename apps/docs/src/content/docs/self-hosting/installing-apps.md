---
title: Installing apps
description: One Install button per app. A new install lists the apps adminium.dev offers; what that sends, how to switch it off, the one dialog and the wizard behind More choices, and uploading a file.
sidebar:
  order: 11
---

An **app** is a whole product Adminium hosts for you — an appointment desk, a client portal, a
box office — served at `/apps/<key>/<side>/` and backed by tables in *your* database. Apps are
installed and managed from **Admin → Hosted apps**.

Whatever an app's source, the way in is the same: its sha512 hash is verified against a pinned
value, the archive is unpacked under hardened limits, its manifest is validated, and **every table
it needs is checked and shown to you before a single one is created**. Nothing is served until you
press **Install**.

This page covers where app packages come from and what each source sends over the network, then
installing, updating and uninstalling. Running an installed app — its switches, addresses, sample
data, roles and public access — is covered under [An app's settings page](/guides/apps/settings/).
Add-ons, which extend a deployment rather than being one, have
[their own page](/self-hosting/installing-add-ons/) and their own switch.

Installing, updating and uninstalling an app all need the **Install and manage apps and add-ons**
permission.

## Three sources, one pipeline

| Source | Network | Where it comes from |
|---|---|---|
| **Bundled** | none | Tarballs in the folder [`ADMINIUM_BUNDLED_APPS`](#adminium_bundled_apps) names, seeded into the app store at boot. |
| **Uploaded** | none | A `.tgz` you upload yourself, checked against the fingerprint you paste on the review. |
| **The list from adminium.dev** | on for a new install; a switch | Released apps listed by adminium.dev, downloaded from `downloads.adminium.dev`. |

No build Adminium publishes carries a bundled app set — not the Docker image, not the desktop app,
not a source checkout — so with the list off the shelf is empty until you upload an app. That is
expected, not a misconfiguration. An image you build yourself can carry one.

## The list from adminium.dev

The shelf lists the apps adminium.dev offers beside what is on the server. Each has one button,
**Install**. It downloads the app and opens **one dialog**: the database it goes into, what it
adds there, and the add-ons it brings, with **Cancel**, **Install** and **More choices**.

- With one database connected, the dialog takes it and reads the app's plan against it at once.
  Nothing is added until you press Install.
- **More choices** opens the full wizard on the same downloaded app: another database, a table
  prefix, sharing tables with an app you already have, sample data. Where the dialog cannot decide
  for you (more than one database, or none yet), More choices is its main button and it says why.
- An add-on the app requires is listed in the dialog, and is downloaded by the dialog's own
  **Install** (the dialog says so before you press it): then the app is checked once more. What an
  add-on itself adds can only be read once it is on the server: if it makes tables of its own, the
  dialog shows them and Install is pressed once more; if it adds nothing to the database, the app
  is installed at that one press. If the check no longer stands, the dialog says why and installs
  nothing.
- Cancel leaves the downloaded file on the server; the next Install opens the dialog at once.

**On a new install the list is on.** The server asks adminium.dev for it once when it starts (when
it holds no list, or one older than a day), once a day after that, and when the page opens on a
list older than a day. **Check for newer** asks at once. Browsing itself is a disk read.

**A server installed before 0.3.16 keeps what it had.** If its list was off it is still off after
the upgrade and asks adminium.dev for nothing; the shelf shows one button, **Show what is
available**, with a line on what showing it sends.

The switch is in the shelf's header and is **separate from the add-on list's switch**: a deployment
may want one and not the other. Switching it off stops the cached list being offered at all, even
though the file stays on disk. Two things outrank the switch, so the list stays off even when it
is switched on:

- `ADMINIUM_NETWORK_FEATURES=off` — the air-gap answer, which covers this exactly as it covers
  webhooks, OAuth and provider-API AI. Set before the first start, a new install never asks.
- The desktop app's air-gap mode.

### What is sent, and to whom

| When | To | What it learns |
|---|---|---|
| The list is read (at start, daily, **Check for newer**) | `adminium.dev` | Your server's **IP address**, the **time**, and its **Adminium version**. |
| You press Install on an app | **Cloudflare**, which serves `downloads.adminium.dev` | The same, plus the **app and version** you pulled. |

Where the add-on list is on as well, the start-up and daily refresh ask for both lists in one
request (`GET /api/v1/marketplace`); a list that is off is never asked for.

With the list on, exactly **two hosts** are ever contacted, both pinned in code — the same two
that serve add-ons:

| Host | What it serves |
|---|---|
| `adminium.dev` | The app catalogue — `GET /api/v1/marketplace/apps`, a JSON document listing each released app's newest version your Adminium can install, the sha512 its release recorded, its name and one-line description in eight languages, the minimum Adminium it needs, and the add-ons it requires. Apps the site lists as **coming soon** appear with that badge and nothing to download. |
| `downloads.adminium.dev` | The app files themselves, one `.tgz` per released version, under `/apps/`. |

There is no third host, no redirect following, and no `latest` resolution. The server builds each
download address itself from the app's key and exact version —
`https://downloads.adminium.dev/apps/<key>/<key>-<version>.tgz` — and the downloaded bytes must
match the sha512 the feed carries before anything is unpacked. That value comes from the release
ledger, never from the download host, so the folder that serves the file is never the one vouching
for it.

## An app that needs a newer Adminium

Every released app declares the oldest Adminium it can run on. A release that needs a newer one than
you are running is **listed, with the version it needs, and cannot be installed** — the card says so
and the button does not offer to try. It is listed rather than hidden so that an app you have read
about does not simply go missing; upgrade Adminium and it becomes installable.

## Installing an app

**Install an app** (an upload) and **More choices** (in the one dialog) open the wizard. It has four steps:
**Bundle**, **Database**, **Schema plan** and **Done**.

1. **Bundle.** For an upload, the `.tgz`. For an app from the shelf, the app you picked.
2. **Database.** The connection the app's tables go into, and the one it reads afterwards. Only a
   writable connection that is already connected can be chosen. The step says which version is
   being installed, and a database that already has the app reads **Installed** with its version.
3. **Schema plan.** The table check, the app's public access and the sample data box, described
   below. Nothing has been written yet.
4. **Done.** Which version went onto which database, which tables were created, which were used as
   they were, and which pages were made.

An uploaded file shows **Check against the fingerprint published with the release** on the review.
Paste the `sha512-` fingerprint from where you got the file: if it does not match, Install stays
off. A file you or someone else saved with **Save as app** gets a longer review; see
[Installing your own app](/guides/your-own-apps/install/).

### Check the tables

The **Check the tables** screen lists every table the app needs, under its real name in that
database, with one badge each:

| Badge | What it means | What happens |
|---|---|---|
| **New** | No table has that name | It is created. **Create preview** shows the statement |
| **Yours from an earlier install** | Adminium recorded it for this app before, for example before an uninstall that kept the tables | It is used as it is, with its rows |
| **Shared with** *another app* | Another installed app uses a table of the same declared shape | Both apps read and write the same rows |
| **Name taken** | A table with that name exists and no app recorded it | You choose what to do with it, below |

When the app uses an existing table, the check also lists the changes it needs before the app can
write to it. Only changes that lose nothing are offered: adding a missing column, making a column
wider (a longer text column, text instead of a short one, a bigger integer), letting the key number
new rows by itself, and adding allowed values. **No column is removed and no data is lost.** Any
other difference is refused, with the table and column named.

### A table whose name is taken

Adminium never takes over a table it did not make without asking. **Install** waits until each
taken table has an answer:

- **Use it and keep its data.** The app reads and writes the rows already there. This is offered
  only when it is safe. A table with a required column the app never fills is refused, because the
  database would reject every row the app saves; the screen names those columns and says so.
- **Rename the existing table out of the way.** Your table gets a new name (by default the old one
  plus `_old`), and a fresh table is created for the app. Adminium updates its own pages, grants,
  column rules and public endpoints that pointed at the old name, as a
  [schema rename](/guides/schema/editing-your-schema/#what-follows-a-change-and-what-does-not)
  does. Not offered when another app records that table.
- **Use a different prefix for this app.** Every table of the app gets the prefix you type, lower
  case and ending in `_`, and the whole check runs again. **Use the usual prefix** goes back.

Picking an answer checks the tables again at once. After typing a new name or a prefix, press
**Check again**; **Install** waits until the check on screen matches your answers.

### Apps whose tables are prefixed

Most apps name their tables with a prefix made from the app's key: an app with the key `pos` makes
`pos_menu_items`, not `menu_items`, so its tables cannot collide with yours or with another app's.
The app reads its tables under whatever real names the install gave them. An app whose tables are
not prefixed uses the names it declares.

A name longer than the database allows (63 bytes on PostgreSQL and SQLite, 64 on MySQL) is refused
at the check, and a shorter prefix fixes it.

### Public access and sample data

Two boxes can sit under the table check:

- **Public access**, when the app has customer screens. It lists what they will be able to do
  through the public API, and **Allow this public access** is ticked. See
  [An app's public access](/guides/apps/public-access/).
- **Sample data**, when the app ships some. **Add sample data** is **not** ticked. When ticked,
  the records are added after the install finishes, and a failure there does not undo the install.
  See [Sample data](/guides/apps/sample-data/).

When the app's roles reach tables of an add-on it works with, that add-on's row on the **Add-ons**
card says how many of its tables they get. Open it to see each table, the roles, and the columns
each one reads, changes or fills in. What the app asked for and the add-on does not allow is listed
as not given. See [What an app's roles may hold of its tables](/guides/add-ons-with-tables/#what-an-apps-roles-may-hold-of-its-tables).

### If the database changed in the meantime

**Install** sends the check you looked at. If a table was created, dropped or changed after the
check was made, the install is refused with `SCHEMA_DRIFT`: "The database changed since this
install was checked." The wizard runs the check again and shows the new one. Nothing was written.

For an app that works with add-ons, the check also covers those add-ons on this server: one added,
updated, or still arriving when the check was made refuses the install the same way. From 0.3.52
the refusal says which of the two moved, in `details.changed`: `"database"`, or `"add-ons"` when
only the add-ons did, and the message then says the database did not change. A check made before
you updated Adminium may no longer match either. In each case, check again and install from the
new check.

A script that installs an app just after a first boot should wait for `/api/v1/readyz` first: until
the add-ons that come with Adminium are all in place it answers `503`, with
`checks.packages: "seeding"`, and a check made then would not match the install.

### An install that stops part way

MySQL cannot undo a table it has created, so no engine rolls an app install back. Adminium records
each step instead. If one fails, the install answers `409` with the code `APP_INSTALL_INCOMPLETE`
and names the step it stopped at: the tables, reading them back, the pages, the app's starting
rows (`seeds`), or finishing. The
screen shows **The install stopped part way**, what was already made, and what the database said.

**Nothing is removed.** **Try again** runs the same install again and finishes from where it
stopped: tables that were made are recognised as this install's own, and nothing is created twice.
**Back to Schema plan** checks the tables again first. An install that stopped part way is not
served until it finishes.

### A page whose address is taken

When a page on the database already has the address one of the app's pages uses, the review asks
what to do with each: **Replace it** (only a page nobody edited), **Rename the page here**, or
**Skip it**. Install waits for an answer. See
[Pages whose names are taken](/guides/your-own-apps/install/#pages-whose-names-are-taken).

### The same app on another database

An app can be installed once on each database, each copy with its own settings, roles, templates
and keys. Install it again and pick another database, or upload its file again and choose **Install
on another database**. Every copy runs the same version. See
[An app on several databases](/self-hosting/apps-per-database/).

## Updating

When a newer version of an installed app is available — already on disk, or offered by the
catalogue — the installed row and the app's own page offer **Update**. It downloads the version
first if it has to, then checks the tables again:

- **The same check, for what is new.** When the new version needs a table the installed one did
  not have, needs a change to an existing table, or finds a name taken, **Update** opens the table
  check before anything runs. A version that needs nothing new applies straight away.
- **A newer add-on comes along when you say so.** When the new version needs a newer version of an
  add-on it works with, the check lists it on the **Add-ons** card with **Update it too** ticked:
  that copy of the add-on is updated with the app. Unticked, **Update** waits. Through the API,
  send `"addOns": [{ "key": "…", "version": "…", "update": true }]`. When the add-on also runs on
  another database (another app's copy, on an older version), the check says so instead: every
  copy runs one version, so update every copy on the Add-ons page first, then the app.
- **Unique rules as a fresh install has them.** A column the app keeps unique that the table lets
  repeat is given its rule by the update. If rows already repeat a value there, the check names
  the column and nothing runs until they differ.
- **The table names stay.** An update uses the database and the table names the install already
  has. It never offers a different prefix; moving an app to other names is an uninstall and an
  install.
- **A refused update says why.** When the new version cannot be applied to this database, the
  message lists each reason, and the installed version keeps running untouched.
- **Pages follow the version, except yours.** New pages are added and untouched ones rebuilt. A
  page someone edited is left exactly as it is.
- **Public access follows the version, with your say.** When the new version adds to what the
  app's customers can do, or turns a staff screen's key into one a shared link opens, the check
  shows it on the **Allow this public access** card, and it is given only if you tick it. Through
  the API, send `"publicAccess": true` with the update; without it nothing new is given. What the
  version no longer declares is taken back from the app's keys on every update, and a key it no
  longer declares is revoked.
- **Endpoints that would show visitors more are shown first.** When the new version changes a
  public endpoint the app's key already uses so that visitors would see or do more (a new column,
  a column they could not fill before, a new method, a filter loosened, a check, a limit or a sign-in
  dropped, and anything else that is not known to be narrower), whether that key is the
  app's guest key or a shared link's own key, the check says so on the **Lets visitors see or do
  more** card, in one sentence for each table (“In “orders”, visitors could also fill in legal
  version”), for the app's own endpoints and those of an add-on it updates or serves. **Update**
  waits until you tick **Allow it**. Only someone who may manage API keys can allow it. Through the API, send
  `"publicWider": true` with the update; without it the update is refused with `PUBLIC_WIDER` and
  nothing runs. Each widening is written to the audit log (`public-endpoint.widen`). An endpoint
  the new version narrows, or does not change, is saved without a question.
- **Roles that lose an add-on's table are shown first.** When the update brings a newer add-on that keeps a table
  from every role not naming it, the check lists the table, the roles in use that reach it today and what each loses.
  A version that no longer keeps such a table is listed too, with the roles that reach it from then on. So is a version
  that shows who changed a row to fewer roles, or to more. Pressing
  **Update** goes on. Through the API, send the check's `tablesClosedMark` as `tablesClosed` with the update; without
  it, or once the list is another (a newer version, a role given to somebody since), the update is refused with
  `TABLES_CLOSED` and nothing runs.
- **Roles that get more of an add-on's tables are shown first.** When the new version's roles
  would read or change more of an add-on's tables than the running version's (a new action, a new
  column, or every column where before it was some), the check lists what is new, and pressing
  **Update** allows it. Through the API, send `"roleTables": true` with the update; without it the
  update is refused with `ROLE_TABLES_WIDER` and nothing runs. The same holds when an add-on's new
  version gives the roles more (its `appGrants` widened): an update of the add-on itself, or an
  app's install or update that brings it along, lists each app's role that gets more, and is
  refused without `"roleTables": true`.
- The app keeps its place: same row, same database connection, same mounts. Older versions of the
  package are removed from disk only after the update succeeds, and only when no copy runs them.
- **Every copy moves together.** An app installed on several databases has one **Update every
  copy**: each copy is updated in turn, through its own check. See
  [One version for every copy](/self-hosting/apps-per-database/#one-version-for-every-copy).
- **An update that stops part way is finished, not undone.** The copy's row says where it stopped,
  and **Finish the update** runs it again from there, even after a reload.

Uploading a file of an installed app routes it: a newer file offers **Update every copy**, the same
version offers **Install on another database**, and an older one is refused, naming each database's
version.

## Tables made before prefixes

An app that started prefixing its tables in a later version may still be installed under the old,
plain names. Its row on **Installed apps**, and the **Data** card on its settings page, then say
**This install uses the old table names.** and offer **Rename to** *prefix*….

The dialog lists every table with its new name before anything runs. **Rename tables** renames
them all in one schema change, and Adminium updates its own pages, grants, column rules, public
endpoints and table records to the new names. Open dashboards and the app's screens read the new
names without a restart.

## Sideloading: air-gapped installs

An install with no outbound network can still add an app. On any connected machine, download the
file from the app's page on [adminium.dev/marketplace](https://adminium.dev/marketplace), or
straight from its address:

```bash
curl -fO https://downloads.adminium.dev/apps/<key>/<key>-<version>.tgz
```

Note the sha512 fingerprint shown beside the Download link — the same value the app's own
`RELEASES.json` records, written there only after the release pipeline read the file back from
`downloads.adminium.dev`. Move the file to the air-gapped machine, choose **Install an app** on the
Hosted apps page, upload it, and paste the fingerprint into **Check against the fingerprint
published with the release** on the review. The key and version are read from the manifest inside
the bundle; you never type them.

Sideloading is a first-class source, not an escape hatch: the uploaded bytes go through the same
hash verification, hardened unpack and schema plan as a bundled or downloaded one. A tarball that
does not match the fingerprint you pasted cannot be installed.

## An app you made yourself

An app made in [a project of your own](/projects/apps/) runs from the project's folder under
`adminium dev` and `adminium start`, with nothing to upload: the installed list marks it **From this
project's folder**, and the folder, not Admin, installs, changes and removes it
([Run it from the folder](/projects/apps/#run-it-from-the-folder)).

To install it on another Adminium, it installs the same way as a sideloaded one.
`adminium app pack` writes the file and its fingerprint:

```
.adminium/packs/repairs-0.1.0.tgz
.adminium/packs/repairs-0.1.0.tgz.integrity
```

Choose **Install an app**, upload the `.tgz`, and paste the contents of the `.integrity` file into
the fingerprint check on the review. From there the install is the one described above: the
database, the table check, public access and sample data. On a project server, **Download** on the
app's row does the same as `app pack` from the dashboard.

An app saved from a database with [Save as app](/guides/your-own-apps/save-as-app/) installs the
same way, with a longer review: see [Installing your own app](/guides/your-own-apps/install/).

Such an app carries the publisher `local`, and Adminium says so. A file that says where it was made
reads **Your own app** with "Made at *label* on *date*"; one that does not shows **Made on this
install. It does not come from adminium.dev, and nobody else has checked it.** Three rules keep a
self-made app from passing for anything else:

- it cannot replace an installed app from another publisher, and an app from another publisher
  cannot replace it: the upload is refused with `PUBLISHER_CHANGED`. Uninstall first, or give your
  app another key;
- it cannot take the key of an app the online catalogue lists (`KEY_IN_CATALOG`), and a different
  self-made app under the same key is refused (`LINEAGE_DIFFERS`);
- the online catalogue never delivers one: a download whose manifest says `local` is discarded.

An app with no screens of its own, only tables and dashboard pages, may be installed this way when
its publisher is `local`. It is listed as installed with no sides, and is not marked **Missing**.

To keep a self-made app on a host with no persistent disk, put its `.tgz` and `.tgz.integrity` in
the folder [`ADMINIUM_BUNDLED_APPS`](#adminium_bundled_apps) names, as for any other app.

## On a host with no persistent disk

An installed app's files are kept in `ADMINIUM_DATA_DIR/apps`. The meta store only records that the
app is installed, and a [storage destination](/self-hosting/env-vars/#adminium_storage_url) does not
hold it. So on a host that empties the data directory on every deploy — DigitalOcean App Platform,
or a container with no volume — **every installed app is lost at the next deploy**:

- Admin lists it under **Installed apps** marked **Missing**, with a line saying its files are not
  on this server. The shelf shows the same badge in place of the green "Installed".
- Its `/apps/…` addresses answer `503` with the code `APP_FILES_MISSING`. Before 0.3.0 they
  answered the dashboard's "page not found" page with **HTTP 200**, so an uptime check that read
  only the status code stayed green; a check on `/apps/<key>/<side>/` now goes red, which is what
  you want it to do.
- The tables it created in your database are kept, with their rows.
- The boot log names it: `installed app is not on this server …`, with its key and version.
- The cached catalogue is gone too, so the shelf is empty until **Check for newer** runs again.
  A lost app you uploaded yourself is never in that feed, so before 0.3.0 it appeared in no list
  at all while the install record still said it was there; it is now listed as Missing regardless.

To bring an app back, choose **Install an app**, upload the same version's file, check its
fingerprint, and confirm. The plan reuses the tables the app already has: nothing is created twice
and nothing is dropped. The shelf cannot do this for you: it shows the app as missing and offers
no download.

To keep apps across deploys, run Adminium where the data directory is on a persistent disk, or build
your own image that carries the app files in `/app/apps-bundle` — see
[`ADMINIUM_BUNDLED_APPS`](#adminium_bundled_apps). Each boot then copies them back.

## Uninstalling

**Uninstall**, on the installed row or in the **Danger zone** of the app's page, opens a dialog
that lists what goes and what stays, read from the server before anything happens.
When the app is installed on several databases, it acts on one copy only ("Uninstall Invoices &
Receipts from kiln"), and the app's files leave the server with its last copy.

| Removed | Kept |
|---|---|
| The app's files | Its tables, and every record in them |
| The pages it made that nobody edited, with their grants | Pages you edited, as ordinary pages |
| Its browser key, revoked, and the public endpoints it made | Its entries in the audit log |
| Its roles | |
| Its settings, placement, name and extra instances | |
| The column rules it wrote, unless someone changed them | |
| Its domains | |

Removing an app's role takes it from everyone who holds it, and **deletes** the API keys bound to
it. When a role has members or keys, the dialog says how many before you confirm.

### Deleting its tables too

Tables and data are kept unless you tick **Also delete its tables and data** and type the app's key
to confirm; the button then reads **Uninstall and delete data**. Only the tables this app created
and no other app uses are dropped, and the dialog lists them. A table the app found and used, or
shares with another app, is always kept. This cannot be undone, and it needs Super Admin: the
option is not shown to anyone else.

What an add-on kept about the deleted rows (which stock a dish took, which gift card paid an order)
stays in the add-on's tables, set aside under the old table's name, and is never taken for a later
row's. The audit log says how many rows of each table were set aside.

If you deleted the tables by mistake, put the database back from a copy first, and then install the
app over its tables. Rows and links from the copy belong together again and stay as they are.

An Adminium before 0.4.15 set nothing aside when it deleted the tables. For an app that was installed
again after that, the first start of 0.4.15 sets the old receipts aside, once. It leaves an app alone
whose tables hold rows from before the uninstall: they came back with a copy. Where a table's rows do
not say when they were made, it is left too, and the server's log and the audit log name it.

### After an uninstall

- **A reinstall recognises the kept tables.** Installing the same app into the same database
  again shows them as **Yours from an earlier install** and uses them, with their rows.
- **A domain mapped to the app stops serving.** Its DNS still points here, so every request to
  it answers `503` with the code `SURFACE_UNAVAILABLE` until you attach the host to an app again.
  It never falls back to the dashboard.

## `ADMINIUM_BUNDLED_APPS`

Where the boot seed looks for the bundled set. Default: `./apps-bundle`, relative to the server's
working directory. The published Docker image has no such folder. Its working directory is `/app`,
so an image you build from it can add `/app/apps-bundle` and needs nothing set:

```dockerfile
FROM ghcr.io/mosofi/adminium:<version>
COPY apps-bundle/ /app/apps-bundle/
```

Each app is a `<key>-<version>.tgz` next to a `<key>-<version>.tgz.integrity` file holding its
`sha512-…` fingerprint, the one shown beside its Download link. Every file is checked against its
fingerprint at boot, and a version already in the store is skipped. Put in the exact version you
install: a version the image does not carry is lost again at the next deploy on a host with no
persistent disk. See [Environment variables](/self-hosting/env-vars/#adminium_bundled_apps).
