---
title: Back up and move an instance
description: adminium archive create writes a whole instance into one signed file; adminium archive restore brings it back on another server, on any meta-store engine.
sidebar:
  order: 10
---

```bash
adminium archive create ./adminium-archive.zip
```

One file holds the whole instance, as far as one file can:

| In the archive | Not in the archive |
|---|---|
| The meta store: people (with their password hashes), roles, pages, settings, apps' rows of configuration, audit log. From SQLite, Postgres or MySQL; it restores into any of the three. Copied consistently from a running instance: every table as it was at one moment. | Adminium itself. Install the same or a newer version on the new server. |
| Uploads kept on this server's disk (`<data dir>/files` and every `local` storage destination) | Uploads in S3 or WebDAV: they stay where they are, and the restored instance reads them there. |
| Local SQLite databases you connected, copied safely while the server runs | Databases on other hosts. Back those up with their own tools (`pg_dump`, `mysqldump`). |
| The project folder: Designer-built apps, sides and sites, pages, lists | The project's `.env` files, its `.adminium/` folder, `data/`, `node_modules/` and `.git/`. Copy `.env` yourself if you need it. A file that holds any of them was not made by Adminium, and a restore refuses it. |
| A list of installed catalog apps and add-ons with their versions | The packages themselves: after a restore they show as **Missing** in Admin until they are downloaded again (from Admin, or all at once by the [operator endpoint](/self-hosting/operator-endpoint/#post-apiv1operatorreinstall)), and each is checked again when it is. |
| Secrets (connection strings, mail and AI keys), still encrypted with `ADMINIUM_SECRET` | Sessions, password-reset and invitation links, add-on trust, the Designer's live switch, and **Allow databases on this server**. |

The file holds password hashes and encrypted secrets: keep it as safe as the server. It also holds every
row of a local SQLite database as it is, health answers and proofs included, and keeps what somebody withdraws
after it was made: see [What Adminium cannot close](/guides/apps/health-questions/#what-adminium-cannot-close).

### Archiving a running instance

You do not need to stop the server. The meta store is read inside one read-only
transaction (SQLite: one transaction; Postgres: `REPEATABLE READ, READ ONLY`;
MySQL and MariaDB: a consistent snapshot), so the archive holds every table as
it was at one moment: a change saved while the archive is being made is in all
of its tables or in none of them, never half of it. People keep working
meanwhile. On a SQLite meta store, the server cannot save a change while the
meta store is being read (usually well under a second): a change waits for the
read to end, up to SQLite's own wait of five seconds, and fails after that.

Uploads, local SQLite databases and the project folder are copied after the
meta store. A file uploaded during the copy is not in the archive; a file
deleted during it travels as a row without its bytes, and `archive create`
names it.

## Restore on another server

Restore into a **fresh** instance, before its first start: an empty data dir,
and an empty database if the meta store is Postgres or MySQL. An instance that
already has people in it is refused; there is no flag to merge two instances.

```bash
export ADMINIUM_SECRET=…        # the same secret the old server had
export ADMINIUM_DATA_DIR=/var/lib/adminium
export ADMINIUM_META_URL=postgres://adminium:…@db:5432/adminium   # optional
adminium archive restore ./adminium-archive.zip --project-dir /srv/my-project
adminium start
```

The restore migrates the empty store to the archive's version, loads it, and
migrates the rest of the way, so an archive from an older Adminium restores
into a newer one. An archive from a newer Adminium is refused.

Try it first with `--dry-run`: it checks the signature, every file and every
row, and writes nothing. A file whose names would land on one file on a disk
that ignores case (`Readme.txt` and `README.txt`), or that names one path as a
file and as a folder, is refused before anything is written.

If the old instance goes on running, the restored one must not share its bucket or WebDAV server: emptying
the trash in one deletes the files of the other, and the daily sweep does that by itself. Copy the files to a
bucket of their own, and enter that one under **Settings → Storage** in the restored instance before anybody
uses it.

After the restore:

- Everyone signs in again; no session survives. Passwords are unchanged.
- API keys are dropped. Pass `--keep-api-keys` to keep them.
- Connection strings, storage addresses and app domains are checked again, as if
  they were typed in. One that fails (a database on `localhost` in production,
  say) is switched off and named; enter it again in Admin. Database, S3 and
  WebDAV hosts are looked up on the new server and follow its
  [`ADMINIUM_NETWORK_POLICY`](/self-hosting/env-vars/#adminium_network_policy);
  a database host also passes when the new server's
  [`ADMINIUM_DATABASE_HOSTS`](/self-hosting/env-vars/#adminium_database_hosts)
  names it;
  `local` folders follow its
  [`ADMINIUM_STORAGE_DIRS`](/self-hosting/env-vars/#adminium_storage_dirs).
- Local SQLite databases land in `<data dir>/databases/`, and their connections
  point there.
- Download catalog apps and add-ons again from Admin → Add-ons, or have the
  [operator endpoint](/self-hosting/operator-endpoint/#post-apiv1operatorreinstall)
  fetch them all with `POST /api/v1/operator/reinstall` once the server is up.
- Switch the Designer on again if you use it.
- With a MySQL or MariaDB database connected: start the new server in the old one's
  [time zone](/guides/connect/mysql/#time-zone), or the times saved before show hours off.
- A line to a bookkeeping service sends nothing until someone with the permission
  for the books looks at it and lets it go on.

### Invoices sent after the backup was made

A backup knows nothing of what happened after it. Look through your sent mail from that moment on before
you send the next invoice. This goes for an archive as for a backup made with your database's own tools.

- **If your app's data was put back too, an invoice number can be given again.** The invoices sent since
  the backup are gone from the app, and the next one you send gets the number of the first of them. Two
  different invoices then carry one number, maybe with two customers. Adminium cannot see this: nothing in the data
  says that there was another invoice. Find the last number you sent in your sent mail and, in the
  settings of Invoices & Receipts, set the first invoice number to the one after it before you send a new
  invoice. The invoices from your sent mail stay the real ones: keep them for your books.
- **If only Adminium's own database was put back** (your app's data is in another one), the invoices are
  still there, but the [original](/reference/manifest/#the-one-original-of-an-issued-row) of each one sent
  since is not. Such an invoice is drawn anew when it is opened, and may look different from the one you
  sent. If your customer already received an invoice, that one counts: take it from your sent mail.

When an e-invoice is missing like that, the record's documents say so once it is opened, and the owners get
a notice, at most one a day for each app. Your customers do not see it. Adminium goes by the time: a running server
notes every minute that it runs, from its first e-invoice on, and an invoice sent while its database knows of no running server is one
the backup did not have. Ordinary invoices sent while it ran never get the notice. In these cases nothing is said:

- your app's data was put back too, as above;
- the backup is older than your first e-invoice. If e-invoices were switched on after it was made, the setting went
  with it, so switch them on again;
- the invoice was issued on the very day e-invoices were switched on;
- it was sent within the first minutes after the backup was made, or the last before it was put back;
- your app keeps no moment at which an invoice was sent, only the one at which it was written, and that was before the backup.

The other way round, the notice can come for an ordinary invoice sent between the backup and the day it was put
back: when e-invoices were on at the time of the backup and were then off, or your app could not make them, for a while.

If you run two servers on one database, keep their clocks right. When they are more than ten minutes apart, Adminium
can take the time between them for one without a server.

### A copy that is only for trying things out

Restoring an archive holds what would go out to your books. So does restoring a
backup made by the desktop app, opening an exported project, and
`adminium new --import`. **Copying the database and the data folder by hand does
not**: such a copy has the same
secret and the same address as the real server, so it cannot tell that it is
not the real one, and a test sale made on it could reach your real books.

A server that did not run for more than a day looks in your books before it
sends anything. It goes on by itself when nothing was sent there in its name
meanwhile, and the audit log says that it looked. When something was, another
copy is at work: it stops, names the document, and waits for you. A copy
younger than a day does not look.

Give a test server its own `ADMINIUM_SECRET`. It then cannot open the saved
sign-in, and nothing is sent. The page for the books shows the server's name and
the last document sent, so you can see whether another server is at work.

## The signature, and `ADMINIUM_ARCHIVE_KEY`

Every archive is signed, and a restore refuses one that is unsigned or was
changed after it was made. By default the key is made from `ADMINIUM_SECRET`, so
moving a server needs nothing new: you carry the secret anyway, or no encrypted
connection string would open.

Set `ADMINIUM_ARCHIVE_KEY` (at least 32 characters, the same on every server)
when each instance has its own secret, or when you may need to restore without
the old one. Then:

```bash
adminium archive restore ./adminium-archive.zip --drop-secrets
```

restores under a different `ADMINIUM_SECRET`: people, passwords, pages and files
come back, and every encrypted value is dropped. Enter connection strings, mail
and AI keys again. A restore under a different secret without `--drop-secrets`
is refused.

## Restore for evidence: `--hold`

```bash
adminium archive restore ./adminium-archive.zip --hold
```

Restores with every public page hidden (forms, `/x/` pages, the mail door, pay
pages, guest links, customer sides and the public API all answer 404), mail off
(the SMTP setting is not restored), the public API, every app's customer side and
the Designer off, to look at an instance without running it. The pages are hidden
by the same hold as the [operator endpoint's](/self-hosting/operator-endpoint/)
hide switch, kept where no Admin setting reaches, so a Super Admin of the restored
instance cannot show them again; only `POST /api/v1/operator/public-pages` does.
To run the instance, restore the archive again without `--hold`.

## Export everything

```bash
adminium archive create ./adminium-export.zip --export
adminium import-zip ./adminium-export.zip --project-dir ./my-project
```

The same contents without password hashes, secrets, API keys and tokens, and
unsigned: a file to hand to someone, or to move your work to a server you set up
from scratch. A Super Admin can also download it from Admin; see
[Export everything from Admin](/self-hosting/export-everything/), which also
says how the import gives you a password to sign in with.

Not the same as [`export-zip`](/self-hosting/export-zip/), which carries eight
configuration resources and none of your people, files or apps.

## From the desktop app

The desktop app's own backups (**File → Back up now…**) restore on the desktop
only. To move a desktop install to a server, run `adminium archive create`
against the desktop's data directory, then restore the archive on the server.

## Limits

- One archive holds up to 4 GB. Keep large uploads in an S3 or WebDAV
  destination, which an archive leaves where it is.
- A meta table with more than 500,000 rows (a long audit log) is refused; back
  such a meta store up with the database's own tools.
