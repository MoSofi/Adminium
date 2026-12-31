---
title: CLI reference
description: Every adminium command and flag — new, dev, build, start, check, app, workspace, pull, eject, try, migrate, introspect, generate-prompt, apply-llm-response, export-zip, import-zip.
---

```
adminium [command] [options]
```

Run with **no command** to create a project: it asks for a folder name and runs
[`new`](#new). Inside a project, it lists the project's commands instead. The
setup wizard that used to run here is now [`try`](#try).

On npm the CLI is published as **`@adminiumjs/adminium`** — the scoped name is
the only correct install spec (`npx @adminiumjs/adminium`); the binary it
installs is `adminium`. The unscoped npm name `adminium` is an unrelated
third-party package, so never run `npx adminium`.

On a server, add the version (`npx @adminiumjs/adminium@0.3.99 start`). Without
one, npx installs any newer release it finds, and with no terminal attached it
does so without asking. See
[A VPS without Docker](/self-hosting/vps/) for a pinned install under systemd,
and [Deploy a project](/projects/deploy/) when the server runs a project — a
project pins its version in `package.json` and does not have this problem.

You can also run the CLI from a
[source checkout](/getting-started/quickstart/#run-from-a-source-checkout)
(`node apps/server/dist/cli/index.js`) or through the
[Docker image](/getting-started/docker/), whose entrypoint is the same CLI.

CLI subcommands call the same services Admin's HTTP routes call — one code
path, two front doors. A run created by `generate-prompt` is the same kind of row
Admin creates; an introspection from the CLI is the same snapshot.

## Global options

| Flag | |
|---|---|
| `-h`, `--help` | Show help. `adminium <command> --help` for one command. |
| `-v`, `--version` | Show the version |

## Environment

| Variable | |
|---|---|
| `ADMINIUM_SECRET` | **Required.** Derives the key encrypting stored DSNs and API keys. With none set, the one `adminium try` kept in `<data dir>/secret` is used. |
| `ADMINIUM_META_URL` | Meta store DSN (`postgres://`, `mysql://`, `sqlite:<path>`) |
| `ADMINIUM_DATA_DIR` | Writable data directory (default `./data` inside a project, else `~/.adminium`) |
| `PORT`, `HOST` | Listen address (default `4600`, `0.0.0.0`) |
| `ADMINIUM_PROJECT_DIR` | The project folder, for a command run from outside it. It must hold `adminium.config.ts`. The project's Dockerfile sets it. |
| `ADMINIUM_API_KEY` | The API key [`pull --from`](#pull) reads a server with |

**Flags override the environment.** Full list:
[Environment variables](/self-hosting/env-vars/).

## Exit codes

| Code | |
|---|---|
| `0` | Success |
| `1` | Error — usage, unreachable database, missing file, bad configuration |
| `2` | `apply-llm-response`: validation failed. `check`: the project has a problem. |
| `3` | `apply-llm-response`: nothing accepted |
| `78` | Refused to start because of the environment |

`2` and `3` are a published contract, meaningful only for
[`apply-llm-response`](#apply-llm-response) and, for `2`, [`check`](#check).

`78` is sysexits(3)'s `EX_CONFIG`: the setup is in a state Adminium will not act
on — a meta store migrated by a **newer** Adminium (a rollback), a pre-upgrade
snapshot that could not be written, or a Node version too old to load the
database driver. Re-running cannot fix any of them, so a supervisor should stop
rather than retry:
[`RestartPreventExitStatus=78`](/self-hosting/vps/). Everything else uses
`0` / `1`.

---

## Project files

A project keeps its pages and schema customizations as files, beside
`adminium.config.ts`. This is the short version;
[Page files](/projects/page-files/) is the long one:

| File | What it holds |
|---|---|
| `pages/<address>.json` | One page: its template, title, data source, place in the sidebar and settings. The file name is its address, `/p/<address>`. |
| `schema/<database>.json` | One database's customizations: labels, hidden and excluded tables and columns, masks and relations, and who set each. |
| `hooks/<name>.ts` | Code that runs before or after a record is saved. See [Hooks and actions](/projects/hooks-and-actions/). |
| `actions/<id>.ts` | A button on records that runs your code. |
| `pages/<address>.tsx` | A page written in React, at `/p/<address>`. See [Pages and widgets](/projects/pages-and-widgets/); [`eject`](#eject) turns a page file into one. |
| `widgets/<name>.tsx` | A table cell or dashboard card written in React, which page files use as `project.<name>`. |

Files name a database by its key in `adminium.config.ts` (`"database":
"main"`) and never hold an id from one install, so the same files work on
every machine. Each file's `"$schema"` points at a JSON Schema in the
installed package, so an editor can complete it. Pages that installed add-ons
and apps bring are not written to files.

In [`dev`](#dev) the files are the master copy. On a server they change only
with a deploy: [`start`](#start) applies them, and pages edited in Admin there
are kept until you [`pull`](#pull) them.

---

## `new`

```
adminium new [name] [--database <url> | --sample | --import <folder>] [--yes]
```

Creates a [project](/projects/): a folder you open, edit and commit. With a
name, it creates `<name>/`, which must not exist yet or must be empty. Without
one (or with `.`), the current folder becomes the project.

In the current folder nothing that exists is changed. Missing files are added,
`package.json` and `.gitignore` are added to, and when the folder already has
`dev`, `build`, `start` or `check` scripts, Adminium's go in as `adminium:dev`
and so on. It refuses your home folder, the filesystem root, and a folder that
is already a project.

It then writes `.env` with a new `ADMINIUM_SECRET` and
`ADMINIUM_PUBLIC_API_ORIGINS=self` (not over an existing instance), starts a git repository,
installs the dependencies with the package manager that ran it, and prints what
to run next.

A folder whose `data/` already holds an Adminium instance keeps it, and
`--import` copies one in first (`~/.adminium` after [`try`](#try), for
example). Its secret is never replaced: `new` takes it from `.env` or the
environment, asks for it, or stops, and it checks that the secret opens the
instance's stored connection strings before changing anything. The instance's
connections become the project's databases: the oldest is `main`, the others
are named after their connection. `adminium.config.ts` lists them, each
reading its URL from `.env` (`DATABASE_URL`, then `<KEY>_DATABASE_URL`). Those
variables start empty, because the URLs stay stored, encrypted, in the
instance. Its pages and schema customizations are written to `pages/` and
`schema/`.

| Flag | Default | |
|---|---|---|
| `--database <url>` | asked, or none | The database the admin is built from, written to `.env` as `DATABASE_URL` |
| `--sample` | | Create a small demo company database (SQLite) and use it |
| `-y`, `--yes` | | Answer every question with its default |
| `--no-install` | | Do not install dependencies |
| `--no-git` | | Do not start a git repository |
| `--package-manager <name>` | the one running `new` | `npm`, `pnpm`, `yarn` or `bun` |
| `--import <folder>` | | Copy the instance in this data folder into the project first |
| `--from <template>` | | Start as a remix of a site template: `key@x.y.z` from the templates list, or a template file (`.tgz`). It shows what the site will do and asks first. Refused with `ADMINIUM_EXPERIMENTAL_SITES=off` |
| `--adminium <spec>` | this version | Adminium to install: a version, or a tarball path |

`--database` and `--sample` are refused for an existing instance, which brings
its own databases.

The project gets:

| File | |
|---|---|
| `adminium.config.ts` | Which databases the admin is built from, and other settings |
| `.env`, `.env.example` | The secret and the database URLs. `.env` stays out of git. |
| `package.json` | `@adminiumjs/adminium` pinned to an exact version; `dev`, `build`, `start`, `check` and `pull` scripts; `esbuild`, which builds the project's code, and `@types/react`, for editors |
| `Dockerfile` | Builds the project on the official image, at the same version |
| `tsconfig.json`, `.gitignore`, `.dockerignore`, `README.md` | |

---

## `dev`

```
adminium dev [--port <n>] [--host <addr>]
```

Runs the project: it builds, then runs [`start`](#start) for it. When
`adminium.config.ts`, a file it imports, or `.env` changes, it builds again and
restarts the server. A failed build or a crash does not end it; it waits for
the next change. Stop it with Ctrl-C.

A change to a file in `hooks/` or `actions/`, or to a file one of them
imports, rebuilds only those and swaps them into the running server without a
restart. If they no longer build, the server keeps the ones it has.

A change to a page or widget written in React (`pages/*.tsx`, `widgets/*.tsx`,
or a file they import) rebuilds the browser code, and open dashboards load the
new files and draw them again. A page's state starts over.

A change to a file anywhere under `apps/` checks and rebuilds the
[apps in the project](/projects/apps/#run-it-from-the-folder). The running
server installs a new app, applies a changed manifest in place (the app keeps
serving, and its rows stay), and an open screen of the app reloads. An app that
does not build is named with its file and field, and keeps what it had. What
holds data and was taken out of a manifest is never dropped on the way: Admin
asks.

Under `dev` the server listens on this computer only: `HOST` defaults to
`127.0.0.1` (a `HOST` in the environment or `.env`, or `--host`, still wins).
The public API answers the server's own pages (`ADMINIUM_PUBLIC_API_ORIGINS`
defaults to `self`), and it is switched on when an app's public access is
given, so a customer side works with nothing to set. On any other address,
such as `--host 0.0.0.0` to try it from a phone, the public API also needs
`ADMINIUM_TRUST_PROXY=1`, and `dev` says so when it starts: without it a
customer side answers 404 "Route not found" to everything.

The [project files](#project-files) are the master copy while it runs:

- a saved page or schema file is applied at once, and open dashboards reload;
- an edit made in Admin, or by a command such as `apply-llm-response`, is
  written to its file, and a page created or deleted in Admin creates or
  deletes its file;
- deleting a file deletes its page;
- when a file and the database both changed, the file wins, and `dev` says so;
- a file with a mistake is not applied. `dev` names the file and the field, and
  the page keeps its last good version.

The first run of a new project generates pages from its databases and writes
their files. A database that already has page files is only read, and its
pages come from the files.

| Flag | Default | |
|---|---|---|
| `-p`, `--port <n>` | `PORT` or 4600 | Port to listen on |
| `--host <addr>` | `HOST` or 127.0.0.1 | Address to bind (this computer only) |
| `--log-level <level>` | `ADMINIUM_LOG_LEVEL` or info | Server log level |

---

## `design`

```
adminium design [folder] [--port <n>] [--no-open]
```

Opens Adminium Designer in your browser, signed in: describe an app, and a model you choose writes
it into `apps/<key>/` while Adminium checks it, applies it and shows it.

- Outside a project it makes one first, in `folder` (default `my-app`), as `new` would, with a
  database file of its own (`data/app.sqlite`) and no questions.
- The server runs in this process, on this machine only (`127.0.0.1`, whatever `HOST` says), on the
  first free port from 4700 unless `--port` names one. It answers to `127.0.0.1:<port>`,
  `localhost:<port>` and `[::1]:<port>` and nothing else; the preview of what is built is served on
  `localhost`, the Designer itself on `127.0.0.1`.
- The first time, it makes the project's owner with no password. The link it opens signs that
  owner in, once, within fifteen minutes; a second tab or a copied link shows "This link has been
  used", and running the command again makes a new one. Give the owner an address and a password with
  [`owner set`](#owner) before the project runs anywhere else. A project whose owner has a
  password gets no link: sign in as usual.
- The folder is the master copy, as under [`dev`](#dev). Files you change by hand are picked up at
  the Designer's next turn.

`--no-open` prints the link instead of opening the browser. Stop it with Ctrl-C.

## `app approve-build`

```
adminium app approve-build [key] [--yes]
```

For an app that builds its screens with a command of its own (a copy the Designer made with
**Make it yours**): shows the two commands in `apps/<key>/build.json`, the install and the build,
and asks whether they may run. They run in the app's folder, as you, whenever the project is built.
Until they are approved the app is listed with that as its problem and is not built.

The approval is of their exact words, kept in `.adminium/approved-builds.json`. Change a character
of `build.json` and it has to be given again. `--yes` approves without asking, for a script that has
shown the commands another way.

For an app with a [phone app](/guides/apps/phone-app/) (`apps/<key>/mobile/`) it asks the same of
Expo's install and build, then installs the phone app's packages. That approval is of the phone
app's package list and settings as they read (`package.json`, its lock file, `app.json`,
`index.ts`, `tsconfig.json`): change one and it is asked again. A phone side whose folder holds a
file Expo would run as configuration is refused, with the file named.

## `owner`

```
adminium owner set [--email <address>] [--password-stdin]
```

Gives the owner [`design`](#design) made an email address and a password. Asks for both; with
`--password-stdin` the password is the first line of standard input. Run it inside the project.
It works once: after that the owner changes their password in the dashboard like anyone else.

[`start`](#start) on a project whose owner has no password yet says so and names this command.

## `pages`

```
adminium pages restore-v1 <install> [--data-dir <dir>] [--meta-url <dsn>]
```

When a Landing pages add-on's new version moved its pages to the site format, each page's version 1
copy was kept. `restore-v1` writes them back to the install's pages (its id, as Admin › Add-ons
shows it), keeping their dates: the way back for an install put on an older version of its add-on.
It prints how many pages it wrote back, and the pages that are no longer there. See
[the site format](/reference/manifest/#landing-pages).

## `install`

```
adminium install [--check] [--update]
```

Installs the packages the project in this folder lists: from `package-lock.json` when there is
one (`npm ci`), else a plain install, and never a package's own install scripts. When it
finishes it writes `node_modules/.adminium-install.json`, which says what was installed and for
which kind of computer.

`--check` installs nothing. It says whether an install is needed and why (nothing installed, an
install that did not finish, packages installed on another kind of computer, or a list of
packages that changed since), and exits `0` when everything is in place and `3` when it is not.

`--update` first sets the project's own Adminium packages (`@adminiumjs/adminium` and
`@adminiumjs/public-client`) to the version of the Adminium that runs the command, then installs.
Use it after you update Adminium, so that the project's code and the server agree.

You rarely run this yourself: on a terminal, your package manager does the same job. The
Adminium desktop app runs it before it opens a project.

## `folder-facts`

```
adminium folder-facts
```

Prints, as one line of JSON, what the project folder holds: whether `.env` has the key, whether
the data is there, which Adminium last changed it, and the names of the people, API keys and
public keys in it. Nothing of the folder is built, imported or changed, so it is safe to run on
a folder someone sent you before you decide to open it.

You rarely run this yourself. The Adminium desktop app runs it before it opens a project.

## `build`

```
adminium build
```

Compiles `adminium.config.ts` into `.adminium/build/`, which `start` loads, and
records which Adminium version built it. It also bundles each file in `hooks/`
and `actions/`, with the npm packages it imports, into
`.adminium/build/server/`; packages with native code stay imports. Pages and
widgets written in React are bundled for the browser into
`.adminium/build/client/`. Each app under `apps/` is checked, its manifest put
together into `.adminium/build/apps/<key>/app.json`, and its screens built
beside it; a server runs the apps from there and builds nothing. It needs the
`esbuild` dev dependency that `new` adds. Run it before deploying; the
project's Dockerfile runs it in its build stage.

An app that does not build is printed with its problems, and the command exits
`2`; the rest of the project is still built.

It fails, naming the file, when a page file and a React page share an
address (`pages/orders.json` beside `pages/orders.tsx`), when a page or widget
has no default export or its settings are not valid, and when its top-level
code needs a browser.

---

## `check`

```
adminium check
```

Checks a project without starting it, for CI:

- `adminium.config.ts` loads and is valid (it is built first when the build is
  out of date);
- the settings the server would start with are valid;
- every database URL parses;
- every [project file](#project-files) is valid, names only databases the
  config lists, and holds no id from one install;
- `.adminium/build` was made by this Adminium version;
- every built hook and action loads, is valid, and names a database the config
  lists;
- the pages and widgets written in React build, and every page file that names
  a project widget names one that exists, of the right kind: a `cell` widget
  on a table column, a `card` widget on a dashboard;
- each app under `apps/` builds, with each problem named by its file and field;
  an `apps` setting for an app that is not there, and a `database` the config
  does not list, are named too, and an app that declares public access the
  config has not allowed on a server is a warning;
- the Dockerfile's image tag equals the Adminium version `package.json` installs.

Exits `2` when something is wrong, naming the file and field of a broken
project file. It needs no database. A missing `ADMINIUM_SECRET` is only a
warning, since CI usually does not have it.

→ [Pull and check](/projects/pull-and-check/#check), with a GitHub Actions
workflow

---

## `app`

```
adminium app <command> [key] [options]
```

Works on an app in this project's `apps/<key>/` folder — see
[An app in your project](/projects/apps/). `[key]` may be left out when the
project holds one app. `adminium app <command> --help` prints a command's own
options.

### `app new`

```
adminium app new <key> [--name <text>] [--staff] [--customer] [--mobile] [--no-install]
```

Writes a small working app into `apps/<key>/`: two tables, a dashboard page for
each, one role and sample data, with its manifest as part files, a README and a
test file (`node --test apps/<key>/tests/app.test.mjs`). The app carries the publisher `local`. It then runs the same check as
`app check`.

| Flag | Description |
|---|---|
| `--name <text>` | The app's name as people read it. Default: made from the key |
| `--staff` | Add screens for staff in `apps/<key>/staff/` |
| `--customer` | Add public screens for customers in `apps/<key>/customer/`, and an `access.json` that grants them one table |
| `--mobile` | Add a phone app for customers in `apps/<key>/mobile/` (an Expo project), and an `access.json`. Asking for it is your yes to installing Expo's packages (about 350 MB) and building with Expo on this computer: see [A phone app for an app](/guides/apps/phone-app/) |
| `--no-install` | Do not install the packages the screens need |

With a side, `react` and `react-dom` (and `@adminiumjs/public-client` for a
customer side) are added to the project's `package.json` when they are not
there, and the project's package manager installs them. With neither flag the
app is its tables and pages alone, and nothing is installed.

With `--mobile` the project's `package.json` gains nothing: the phone app has its own, in
`apps/<key>/mobile/`, and its packages are installed there with npm and no install scripts. With
`--no-install` they are left for [`app approve-build`](#app-approve-build). The phone app's
preview, and the code that opens it on a phone, are in [`adminium design`](#design).

### `app check`

```
adminium app check [key] [--json] [--split]
```

Puts the app's manifest together — one `manifest.json`, or the part files in
`manifest/` — and validates it exactly as an install does, naming the file and
field of each problem. It also checks that the app runs on this Adminium, that
every side the manifest declares has its code in `apps/<key>/<side>/src/`, and
that the sample data fits the app's tables. It ends by listing, table by table,
what the customer side may reach. It needs no database and exits `2` when
something is wrong.

| Flag | Description |
|---|---|
| `--json` | Print the result as JSON: `ok`, the problems with their file and field, and the public access |
| `--split` | Rewrite a single `manifest.json` as a `manifest/` folder of parts. Nothing is written unless the parts compose back to the same manifest |

### `app build`

```
adminium app build [key]
```

Checks the app, then bundles each side in `apps/<key>/<side>/src/`, entered at
`main.tsx`, into `.adminium/build/apps/<key>/<side>/`: an `index.html`, the
script and stylesheet under `assets/` with a hash in their names, files from
the side's `public/` folder as they are, and `surface.json` when the side has a
`nav.json`. It needs the `esbuild` dev dependency and the project's packages
installed. An app with no screens of its own builds nothing.

### `app try`

```
adminium app try [key] [--add-ons <dir>] [--keep] [--json]
```

Packs the app, then proves the package installs and is served. It starts a
fresh Adminium in a temp folder, with an empty SQLite database and nothing
listening on a port, and does what a person does in Admin through the same
routes: uploads the package with its fingerprint, checks the tables, installs,
and adds the sample data. It then:

- reports any page the install had to create empty, because its table cannot
  back its template;
- opens each side and every file its page names;
- reads the app's first table as the signed-in person, and checks the staff
  side is refused to someone who is not signed in;
- asks the public API, with the browser key the customer side is served, for
  each table `access.json` grants to read, and sends an empty row to each it
  grants to add to (which must be refused for its values, not for access);
  then for the tables it does not grant, for a table outside the app, and
  without the key — each of which must be refused.

It prints one line per step and exits `2` when a step fails, with the server's
own words for a refusal. Nothing in your project or its database is changed.
It does not run the screens in a browser, send an email, draw a document or
move a row through its states: open each screen once after installing.

This is `adminium app try`. Plain [`adminium try`](#try) is another command:
the setup wizard for running Adminium without a project.

| Flag | Description |
|---|---|
| `--add-ons <dir>` | A folder of add-on packages (`<key>-<version>.tgz`, each with its `.tgz.integrity`) for an app that requires one |
| `--keep` | Keep the throwaway Adminium's folder, and print where it is |
| `--json` | Print the steps as JSON |

### `app pack`

```
adminium app pack [key] [--out <dir>]
```

Checks the app, builds its sides, and writes `<key>-<version>.tgz` with its
fingerprint in `<key>-<version>.tgz.integrity`, in `.adminium/packs/` unless
`--out` says otherwise. The package holds the manifest as one `manifest.json`,
each built side, and `seeds/`. Packing the same files twice gives the same
bytes. A link or a hidden file in `seeds/` is refused, and so is a package
larger than an upload takes (32 MB). The project's hooks and actions are not
part of an app package.

Install the file from **Admin → Hosted apps → Install an app**: upload it and
check it against the fingerprint on the review. See [Installing apps](/self-hosting/installing-apps/).
The package also carries the app's source, stripped of anything that runs when it is built.

### `app save`

```
adminium app save --connection <id> --key <key> [--name <name>] [--version <x.y.z>]
                  [--label <text>] [--answers <file>] [--out <file>] [--plan]
```

Saves what was built on one database as an app file of your own: its tables,
pages and views, roles, rules, mails, documents, reports, payments setup and
public access. Another Adminium installs it through **Install an app → Upload
file**. It is the same save as the dashboard's **Save as app**, run with host
access.

The version is the last saved version + 1 (1.0.0 the first time); a version
saved before is never saved again. Secrets, people and history never go in. The
command lists what the owner fills in after installing, and what it could not
carry. When something needs a choice (a column type with no app form, a personal
view, a value that looks like a secret), nothing is written: give the answers in
an `--answers` JSON file shaped as `{ "include": …, "rows": …, "answers": … }`
and run it again. `--plan` prints the list and writes nothing.

It writes `<key>-<version>.tgz` (or `--out`) and prints its fingerprint. What
travels, Check's groups and who may save what are in
[Save as app](/guides/your-own-apps/save-as-app/).

## `skin`

```
adminium skin <command> [folder] [options]
```

Works on a shop's skin: a folder holding `skin.json` (colours, faces, words
and each slot drawn in blocks), a CSS file per slot and the OFL fonts it
brings, for one app. See [Shop skins](/guides/shop-skins/).

### `skin new`

```
adminium skin new <app> [folder] [--from <folder|key|look>] [--name <text>] [--author <text>] [--version <x.y.z>] [--package <file>] [--add-ons <dir>]
```

Writes a skin folder for the app (default `./<app>-skin`): `skin.json`
against the skin contract of the app's released version, a neutral palette
that passes the contrast checks in both themes, no slot drawn yet (the app
draws each in those colours until you redraw it), a `local-` manifest,
`AUTHORS.txt` and `SOURCES.txt`. `--from` copies another skin folder, a
catalog skin (`skin-<app>-<name>`, downloaded and checked against the skins
list), or one of the app's built-in looks by its id (`skin list` names them):
the released app is started wearing that look on a throwaway Adminium, its
home opened in Chromium (Playwright must be installed), and its colours and
faces read off the page; what the copy can't take (the look's own drawings,
above all) is printed. `--from` is read in that order: a folder that exists,
a catalog key, a look. `AUTHORS.txt` says what the skin is based on. Look at
`skin list` first.

### `skin list`

```
adminium skin list --app <key> [--json] [--version <x.y.z>] [--package <file>] [--contract <file>]
```

Lists the catalog's skins for the app, each with whether it fits the skin
contract of the app's released version, who made it and the languages it has
in full; then the app's built-in looks (id and name), each a start for
`skin new <app> --from <id>`; and, run inside a project whose database opens,
the skin packages installed there for the app (key, version, own or catalog).
`--json` carries the looks as `looks` and, in a project, the installed ones as
`installed`. Look here before making a new skin: install one that fits as it
is, or start a copy from one that is close.

### `skin check`

```
adminium skin check [folder] [--catalog] [--fix] [--browsers] [--json] [--app <key>] [--version <x.y.z>] [--package <file>] [--contract <file>]
```

Reviews the folder against the skin contract of the app's released version
(read from its package), the review the Designer and the catalog run: the
format's own checks, what each font file really is (its family and licence
from its name table; no colour or symbol fonts), the OFL text beside each
font and its line in `SOURCES.txt`, complete languages, invisible marks and
promises in the words, sizes. Exits `2` when something must be fixed. The drawn
half runs in `skin preview --review`.

| Flag | Description |
|---|---|
| `--catalog` | Hold it to the catalog's standards: no pictures or pages, each font the upstream file `SOURCES.txt` names, 600 KB of fonts in all |
| `--fix` | Make the repairs that need no judgement (a default language, invisible marks, a picture block), write them to the folder, and check again. A fix never adds a licence |
| `--browsers` | Read the CSS in Chromium and WebKit (Playwright must be installed) |
| `--json` | Print the review as JSON |
| `--contract <file>` | Check against a `skin-contract.json` on disk, with no download |

### `skin pack`

```
adminium skin pack [folder] [--catalog] [--out <dir>]
```

Reviews the folder and packs it only when nothing must be fixed. A shop's own
package keeps the folder's `manifest.json`, or is given one with a `local-`
key and the publisher `local`; upload it in Admin › Add-ons with the
fingerprint written beside it. With `--catalog` it is a submission for the
form at adminium.dev, packed without a manifest.

### `skin preview`

```
adminium skin preview [folder] [--app <key>] [--version <x.y.z>] [--package <file>] [--add-ons <dir>] [--currency <code>] [--port <n>] [--review] [--shots <dir>] [--path <p>]…
```

Starts a throwaway Adminium on `127.0.0.1` with an empty SQLite database,
installs the app's released package and its sample data, and wears the folder
as the app's skin. The package is the version the marketplace offers (or
`--version`), downloaded from `downloads.adminium.dev` and kept only when its
sha512 is the marketplace's; the add-ons it requires come the same way. The
folder is read again on every request: save a file, then reload the page.
Nothing of yours is changed, and Ctrl-C ends it.

| Flag | Description |
|---|---|
| `--app <key>` | The app the skin is for. Default: `skin.json`'s `of.app` |
| `--version <x.y.z>` | The released version to show it on. Default: the one the marketplace offers |
| `--package <file>` | An app package already on disk (`<key>-<version>.tgz`), in place of a download |
| `--add-ons <dir>` | A folder of add-on packages the app needs (`<key>-<version>.tgz` with `.tgz.integrity`), in place of a download |
| `--currency <code>` | The currency the shop shows its prices in, `GBP` for example. Default: the one its sample data says, or none |
| `--port <n>` | The loopback port. Default: a free one |
| `--review` | Open each page in Chromium and run the kit's drawn review (hosts readable and uncovered, every word shown and readable, axe), print what to fix, and stop. Exits `2` when something must be fixed |
| `--shots <dir>` | Write a phone and a desktop shot of each page, light and dark, and stop |
| `--path <p>` | A customer page to review or shoot, under the customer side (repeat it). Default: its home |
| `--json` | With `--review`: print the findings as JSON |

`--review` and `--shots` need Playwright where the command runs
(`npm i -D playwright && npx playwright install chromium`).

## `words`

```
adminium words <command> [folder] [options]
```

Works on a package's words: the `translations/` folder of an app or an
add-on, with `index.json` and one file per part and language. See
[A package's words](/guides/package-words/).

### `words check`

```
adminium words check [folder] [--json]
```

Reads the folder as a server reads it: `index.json`, then every part in every
language it lists. It refuses a key a server cannot store (dotted words of
letters, digits, `_` and `-`, at most 120 characters, no two that differ only
by case), a word whose key the English lacks, a language missing words unless
it is listed as partial, a placeholder the English does not have, and plural
forms the folder's form does not allow. Run it in the package folder, or name
the package folder or its `translations/` folder. A server uses a package's
words only when this finds no error, and `adminium app pack` packs no folder
with one.

| Flag | Description |
|---|---|
| `--json` | Print what was found as JSON |

Exits `2` when it finds an error.

### `words pull`

```
adminium words pull <language> [folder] --from <url> [--scope <scope>] [--install <key>]
```

Writes the words people changed on a server for this package in one language
into its files: a pulled word replaces the file's, every other word stays. A
language the folder did not have is added to `index.json` and listed as
partial. The server is not changed. It needs `ADMINIUM_API_KEY`, in the
environment or the folder's `.env`, with a role that may edit translations.

| Flag | Description |
|---|---|
| `--from <url>` | The server the words were changed on |
| `--scope <scope>` | Whose words: `app:<key>` or `addon:<key>`. Default: read from the folder's `manifest.json` |
| `--install <key>` | One install's words (`shop~b`). Default: the words every install shares |

### `words accept`

```
adminium words accept <file> [--repo <checkout>] [--force] [--reviewed]
```

Writes a file a server saved with
[**Export for Adminium**](/guides/translations/#export-for-adminium) (format
`adminium-words/1`, named `<package>-<version>.<language>.adminium-words.json`)
into the package's own repository, for a signed-off pull request:

- the core's words go into `packages/i18n/locales/<language>/<part>.json`, and
  each word's status into that language's `.meta.json`, with `srcHash` made
  from the English the sender translated, so a word written against older
  English shows as outdated there;
- an app's or an add-on's go into `translations/<part>/<language>.json`, and
  their status into `translations/status/<language>.json`
  (`{ "<part>": { "<key>": { "status", "srcHash" } } }`).

A word whose key the repository no longer has is dropped and named. A word
marked `reviewed` is never overwritten silently: the command prints the
repository's English, the English the sender translated, the repository's word
and the sender's, and leaves it unless `--force`. A word that fails the
package's checks (placeholders, plural forms) is skipped and named. A language
the repository does not have yet is not added: the file is parked in
`packages/i18n/incoming/<language>/` (the engine) or
`translations-incoming/<language>/` (a package), for whoever adds the
language.

Accepted words are marked `contributed`: a person wrote them, but one sender
is not a review, even one who ticked that they speak the language fluently.
`reviewed` comes only from a second person: `--reviewed` is for the pull
request's sign-off.

| Flag | Description |
|---|---|
| `--repo <checkout>` | The repository: the engine's, an app's or an add-on's. Default: the current folder |
| `--force` | Write over words marked reviewed too, after reading the three-way view |
| `--reviewed` | Mark the accepted words reviewed: the sign-off of a second person |

Exits `3` when the file had words and none was written, and `2` when the
accepted words leave the folder with an error `adminium words check` finds.

## `template`

```
adminium template <command> [folder|name] [options]
```

Works on a site template: a site to start from, as data (an app's tables and
pages, its site, made-up sample rows and pictures), which a remix copies into
a new app of someone's own. Nothing in a template runs. A template folder
holds the template's `manifest.json` (an add-on in the `template` category,
MIT) beside `app/`, `site/`, `seeds/` and `assets/pictures/`. A name in
place of a folder is one under the project's `templates/`. `template
preview` refuses where sites are switched off
(`ADMINIUM_EXPERIMENTAL_SITES=off`).

### `template new`

```
adminium template new <app> [folder] [--from <key|file>] [--key <key>] [--name <text>] [--author <text>] [--version <x.y.z>] [--yes]
```

Copies a site app of the project into a template folder (default
`templates/<app>`): its manifest parts, its site's working copy and fonts,
its sample rows and its pictures, as files. No row of a database, nothing that
runs and not the published copy; what was left out is printed, and the folder
is reviewed once. The key defaults to `template-<app>`, the version to
`1.0.0`. The folder is a copy: make a new one when the app has changed.
`--from` starts from another template (a catalog key, `key@x.y.z` for one
version, or a template file): it is remixed into a new site app first, named
`<app>` or after the template, once you say yes to what its site will show,
take in and send (`--yes` says it for you). `--author` names who makes it
(the publisher's name); `--author Adminium` is Adminium's own publisher, and
any other name that reads as Adminium's is refused.

### `template list`

```
adminium template list [--json]
```

Lists the project's template folders (key, version, name, and the app each
was made from), what the Designer published as templates, and the catalog's
templates. Where the catalog can't be read, the templates that came with this
Adminium (`ADMINIUM_BUNDLED_TEMPLATES`) are listed in its place, and said so.

### `template check`

```
adminium template check [folder|name] [--catalog [--confirm-own]] [--json]
```

Reviews the folder as the package it would be, the review its pack, every
remix and the catalog's reviewer run: only an app's parts, its site, sample
rows and pictures; no code, no keys; sample addresses and phone numbers only
ones kept for examples; pictures credited under a licence a template takes,
fonts under the OFL. Exits `2` when something must be fixed. `--catalog`
holds it to the catalog's standards (fonts as their upstream files, pictures
cleaned and described, words checked), and flags each picture marked `own`
until `--confirm-own` says you took or made each yourself, without AI, and may
share it under the template's licence.

### `template pack`

```
adminium template pack [folder|name] [--catalog [--confirm-own] | --app] [--out <dir>]
```

Cleans the pictures (what a camera wrote beside them, a place or a device, is
taken out), reviews the folder and packs it only when nothing must be fixed,
into `<key>-<version>.tgz` with its fingerprint beside it (default: the
folder above the template). With `--catalog` it is held to the catalog's
standards first.

With `--app` it packs the site itself, as an app with its site published, into
`<app>-<version>.tgz`. An Adminium that already runs takes that file in Studio,
Apps, so several sites can stand in one Adminium. It is the site as the template
has it: to change the site, make a project from the template instead.

### `template preview`

```
adminium template preview [folder|name] [--port <n>] [--add-ons <dir>]
```

Reviews the folder, then starts a throwaway Adminium on `127.0.0.1` with an
empty SQLite database and sites on, installs the template's app with its site
published, and loads its sample rows. Its forms draw under a stand-in privacy
notice, "Template preview (not a real business)", at an address that leads
nowhere: only the throwaway server has it. Nothing of yours is changed; Ctrl-C
ends it. Run it again to see a change.

## `workspace`

```
adminium workspace <command> [options]
```

A workspace groups some of this server's databases. `adminium workspace
<command> --help` prints a command's own options.

### `workspace list`

```
adminium workspace list
```

Prints each workspace, its id and name, and the databases it holds. A database
may be in several workspaces, or in none.

### `workspace save`

```
adminium workspace save --workspace <id|name> [--out <file>] [--label <text>]
                        [--answers <file>] [--plan]
```

Saves every database of a workspace as one **workspace file**: one app per
database, each an ordinary app file with its own next version, as
[`app save`](#app-save) makes it. It is the same save as the dashboard's
**Save workspace**, run with host access. A workspace file holds at most eight
apps and 128 MB.

The server settings (the look, languages, wording, system emails) travel with
no app unless the `--answers` file names the database they come from. The
`--answers` JSON file is shaped as `{ "label": …, "instanceFrom": <connection
id>, "apps": [{ "connectionId", "key", "name", "include", "rows", "answers" }] }`;
without `apps`, every database of the workspace is saved, each under the key it
was last saved with, or one made from its name. When an app needs a choice,
nothing is written. `--plan` prints each app's list and writes nothing.

It writes `<workspace>.workspace.tgz` (or `--out`) and prints its fingerprint
and each app's. A workspace file is installed from the dashboard only: **Install
an app → Upload file** reads it and asks, per app, which database it goes on.
See [Workspace files](/guides/workspaces/files/).

## `pull`

```
adminium pull [--from <url>]
```

Writes the project's [page and schema files](#project-files).

Without `--from`, from the project's own database: every page and schema file
is written, and the file of a page that no longer exists is deleted. A file the
database has not seen yet is kept; the next `dev` applies it.

With `--from`, from a server running the project: it asks that server for the
pages changed there (`GET /api/v1/project/export`) and writes only those files,
deleting the file of a page deleted there. It reads `ADMINIUM_API_KEY` from
`.env` or the environment: an API key whose role has *Read pages and schema
changes for a project pull* (the built-in Admin role has it). The server is not
changed. Its notes about changed pages clear once the pulled files are
deployed to it.

```bash
npm run pull -- --from https://admin.example.com
```

A page changed both on the server and in your folder comes back as the
server's copy; `git diff` shows what to merge. Neither form changes a page.

| Flag | Default | |
|---|---|---|
| `--from <url>` | | A server running this project |

→ [Pull and check](/projects/pull-and-check/)

---

## `eject`

```
adminium eject <address>
```

Turns a page file into a page written in React: it writes
`pages/<address>.tsx` and deletes `pages/<address>.json`.

```bash
npx @adminiumjs/adminium eject orders
```

The new file holds the page file's settings as a constant, and draws them
with the UI kit's `GeneratedPage`, so the page looks and works as before. From
there it is yours to change; see
[Pages and widgets](/projects/pages-and-widgets/#starting-from-a-generated-page).

The page keeps its address, its place in the sidebar, who can see it and its
saved views: `dev`, or a server's next start, gives the page's row to the new
code instead of deleting it. Regenerating the database no longer changes the
page. To undo, restore the page file and delete the `.tsx` file (with
`git restore` and `git rm`, for example).

It needs no database. It refuses an address that has no page file, one that
is already code, a page file that is not valid, and a page that is turned off.

---

## `try`

```
adminium try [--browser|--terminal] [--port <n>] [--host <addr>]
```

Tries Adminium without a project: walks through connecting a database and
generating an admin app, then starts the server. Its data goes to `./data`
beside a project of another kind, or to `~/.adminium`. `adminium init` is the
same command. It refuses to run inside an Adminium project.

| Flag | Default | |
|---|---|---|
| `--browser`, `--terminal` | asked | Where to continue the setup |
| `--no-open` | | Do not launch a browser; just print the URL |
| `--bridge` | off | Let [adminium.dev](https://adminium.dev/generate/) hand this instance a connection string, for the length of this run. It prints a pairing code the hand-off needs. See [`ADMINIUM_BRIDGE_ORIGINS`](/self-hosting/env-vars/#adminium_bridge_origins). |
| `--log-level <level>` | `ADMINIUM_LOG_LEVEL`, else warn | Server log level once it starts |
| `-p`, `--port <n>` | `PORT` or 4600 | Port to listen on |
| `--host <addr>` | `HOST` or 0.0.0.0 | Address to bind |
| `--data-dir <path>` | | Data directory |
| `--meta-url <dsn>` | | Meta store DSN (skips the meta question) |
| `--name <name>` | prompted | Connection name |

Requires an interactive terminal. Non-interactive? Configure via the environment
and run [`start`](#start).

---

## `start`

```
adminium start [--port <n>] [--host <addr>]
```

Boots Adminium against the configured meta store, applying any pending
migrations first. With nothing configured it falls back to an embedded SQLite
meta store under the data directory and says so.

Inside a project, `start` also:

- loads the project's `.env`, where a variable already set in the environment
  wins;
- loads the config from `.adminium/build/`. When that build is missing, out of
  date, or made by another Adminium version, it builds first. Without esbuild,
  a TypeScript config stops there and asks for `npm run build`;
- keeps its data in the project's `data/` folder, unless the config's `dataDir`,
  `ADMINIUM_DATA_DIR` or `--data-dir` says otherwise;
- connects the databases the config lists, and ignores `ADMINIUM_SOURCE_URL`;
- applies the [project files](#project-files). A file changed since the last
  start is applied, unless its page was also changed on this server. That page
  keeps the server's version, and Admin → Pages marks it until you
  [`pull`](#pull) it and deploy. Admin also offers to keep the server copy or
  use the project's. A file with a mistake is not applied, and the log says why;
- loads the project's [hooks and actions](/projects/hooks-and-actions/)
  from the build before it accepts requests. A file that does not load is
  skipped and listed in Admin → Settings → Project;
- installs each [app the build carries](/projects/apps/#on-a-server), or
  applies it again when its manifest changed since the last start, before it
  accepts requests. On a server it gives an app no public access unless
  `adminium.config.ts` allows it, installs no add-on for it, changes no table
  the app did not make, and drops nothing.

The project is the nearest folder, from the current one upwards, that holds
`adminium.config.ts`, or the folder `ADMINIUM_PROJECT_DIR` names.

| Flag | Default | |
|---|---|---|
| `-p`, `--port <n>` | `PORT` or 4600 | Port to listen on |
| `--host <addr>` | `HOST` or 0.0.0.0 | Address to bind |
| `--meta-url <dsn>` | `ADMINIUM_META_URL`, else embedded SQLite | Meta store DSN |
| `--data-dir <path>` | `ADMINIUM_DATA_DIR`, else `./data` inside a project or `~/.adminium` | Data directory |
| `--log-level <level>` | `ADMINIUM_LOG_LEVEL` or `info` | `fatal`\|`error`\|`warn`\|`info`\|`debug`\|`trace` |
| `--static-root <path>` | `ADMINIUM_STATIC_ROOT`, else the bundled build | Serve the dashboard build from this directory |
| `--skip-migrate` | off | Do not apply pending meta migrations on boot |

```bash
adminium start --port 8080 --host 127.0.0.1 --log-level debug
```

---

## `migrate`

```
adminium migrate [--status]
```

Applies any pending `adminium_*` migrations to the meta store, in order. Safe to
re-run: already-applied migrations are skipped via the ledger. `start` and the
setup wizard run this for you; call it directly when you upgrade Adminium in a
deployment that boots against a pre-migrated store.

| Flag | |
|---|---|
| `--status` | List migrations and whether each is applied; apply nothing |
| `--meta-url <dsn>` | Meta store DSN |
| `--data-dir <path>` | Data directory |

```bash
adminium migrate --status
```

```
migration                 applied  note
0001_init                 yes
0007_add_widget_layouts   no
```

The `note` column carries `CHECKSUM DRIFT` (an applied migration no longer
matches this version) or `unknown to this version` (the store was written by a
newer Adminium — you downgraded). Both are alarms:
[Upgrading](/self-hosting/upgrades/).

---

## `introspect`

```
adminium introspect --connection <id> [--out <file>]
```

Reads the source database schema — never its rows — classifies it, and stores a
snapshot. Re-running with an unchanged schema is a no-op: the checksum matches
and no new snapshot is written.

| Flag | Default | |
|---|---|---|
| `-c`, `--connection <id>` | **required** | Connection id to introspect |
| `-o`, `--out <file>` | | Also write the snapshot schema to this JSON file |
| `--timeout <ms>` | `30000` | Introspection budget in milliseconds |
| `--data-dir <path>` | | Data directory |
| `--meta-url <dsn>` | | Meta store DSN |

```bash
adminium introspect --connection prod-db --out schema.json
```

```
Snapshot snp_01HQ8 stored — 24 tables, checksum a3f2c1d90e4b.
Proposed 7 PII mask override(s) — masking is on by default.
Wrote /work/schema.json
```

The `--out` file is [JSON IR](/guides/schema-import/json-ir/), so it re-imports.

---

## `generate-prompt`

```
adminium generate-prompt --connection <id> [--sections <list>] [--locales <list>]
                        [--sampling] [--out <file>]
```

Creates a BYO run from the connection's latest snapshot and writes the prompt.
Paste it into any chat model, save the reply, and feed it back with
[`apply-llm-response`](#apply-llm-response).

Nothing leaves this machine: BYO runs record no provider and no model, and the
prompt carries schema metadata + aggregates only — never your rows, unless you
opt in with `--sampling`.

| Flag | Default | |
|---|---|---|
| `-c`, `--connection <id>` | **required** | Connection id to build the prompt for |
| `--sections <list>` | all sections | Decision groups to request, e.g. `labels,enums,relations` |
| `--locales <list>` | `en_US` | Output locales, e.g. `en_US,de_DE` (`en_US` is always included) |
| `--sampling` | off — sample-free | Opt in to including sampled example values in the prompt |
| `-o`, `--out <file>` | print to stdout | Write the prompt here (chunked runs get `<name>.<n>.<ext>`) |
| `--data-dir <path>` | | Data directory |
| `--meta-url <dsn>` | | Meta store DSN |

Prints the `runId` and a token estimate.
→ [BYO round-trip](/guides/llm-assist/byo-prompt/)

---

## `apply-llm-response`

```
adminium apply-llm-response --run <runId> --file <response.json>
                           [--chunk <n>] [--yes-above <0..1>] [--dry-run]
```

Feeds a saved model reply back into its run: validates it, prints the diff
against the heuristic baseline, and applies the rows at or above the confidence
threshold in one transaction.

Your own edits are never overwritten (`user > llm > heuristic`), and applying the
same run twice writes no duplicates.

| Flag | Default | |
|---|---|---|
| `-r`, `--run <runId>` | **required** | Run id from `generate-prompt` |
| `-f`, `--file <path>` | **required** | The saved model response |
| `--chunk <n>` | unchunked | Which chunk this file answers, for chunked runs |
| `--yes-above <0..1>` | `0.8` | Accept suggestions at or above this confidence |
| `--dry-run` | off | Validate and print the diff; write nothing |
| `--data-dir <path>` | | Data directory |
| `--meta-url <dsn>` | | Meta store DSN |

**Exit codes: `0` applied · `2` validation failed · `3` nothing accepted.**

→ [BYO round-trip](/guides/llm-assist/byo-prompt/)

---

## `export-zip`

```
adminium export-zip [--connection <id>] [--out <file>] [--include-secrets]
```

Bundles the server plus its configuration — connections, snapshots, overrides,
pages and dashboards, views, settings, roles — so it can be restored or replayed
elsewhere.

:::caution[Configuration, not source code]
Adminium interprets configuration at runtime and does not emit a generated app.
There is no source in this bundle. See [Export & restore](/self-hosting/export-zip/).
:::

| Flag | Default | |
|---|---|---|
| `-c`, `--connection <id>` | the whole instance | Export only this connection |
| `-o`, `--out <file>` | `./adminium-export.zip` | Destination archive path |
| `--include-secrets` | off | Include encrypted DSNs and provider keys in the bundle |
| `--data-dir <path>` | | Data directory |
| `--meta-url <dsn>` | | Meta store DSN |

→ [Export & restore](/self-hosting/export-zip/)

---

## `import-zip`

```
adminium import-zip <file> [--dry-run] [--owner <email>] [--password-stdin] [--local-owner] [--json]
```

Restores a bundle produced by [`export-zip`](#export-zip) — the other half of the
same flow. The meta-store migrations run first, then every config document is
replayed forward to the version this build understands, so a bundle exported by
an older Adminium imports cleanly.

Resources are matched on natural keys rather than raw ids, so a re-import updates
what is already there instead of duplicating it. Everything happens in one
transaction: a bundle that fails halfway leaves no half-restored instance behind.

| Flag | Default | |
|---|---|---|
| `<file>`, or `-i`, `--in <file>` | **required** | Bundle to import |
| `--dry-run` | off | Validate and report; write nothing |
| `--data-dir <path>` | | Data directory |
| `--meta-url <dsn>` | | Meta store DSN |
| `--project-dir <folder>` | `ADMINIUM_PROJECT_DIR` | Where an export file's project folder goes |
| `--owner <email>` | the only Super Admin | Export file: who gets a new password. Required without a terminal when the file holds more than one |
| `--password-stdin` | off | Export file: read that password from the first line of standard input |
| `--local-owner` | off | Export file: `--owner` is also this computer's owner, whom the desktop app signs in without a password |
| `--json` | off | Export file: say the outcome, or the refusal, as one line of JSON |

`import-zip` also reads the **Export everything** file (from Admin, or
`adminium archive create --export`) into a fresh instance. The file carries no
passwords, so the import gives one Super Admin a new one: asked twice in a
terminal, or read with `--password-stdin`. Everyone else signs in through a
password reset; connection strings, mail and AI keys are entered again. See
[Export everything from Admin](/self-hosting/export-everything/).

With `--json` an export file's import prints one line of JSON instead of
sentences: with `--dry-run`, what the file holds and its Super Admins (so an app
can ask who signs in first); after an import, who was given the password; on a
refusal, `{"ok":false,"refused":…}`, where `full-archive` means the file is a
whole-server archive for [`archive restore`](#archive). The desktop app's
**File → Open a project…** runs it this way.

An export never says who a desktop app signs in without a password: that is
`--local-owner`'s to say, on the computer that imports it. When the file carries
a project folder, the import writes the `.env` its config reads, as `new` does:
each project database's variable (`DATABASE_URL`, …) set to the SQLite file it
restored, or empty when the connection string must be entered again, and the
names `.env.example` lists, empty. Nothing of the original `.env` travels.

Trial a restore before committing to it:

```bash
adminium import-zip adminium-export.zip --dry-run
```

That reads the archive, checks the manifest, replays and validates every config
document, and prints what *would* be written — without touching the database.

:::note[A bundle from a newer Adminium is refused]
Not partially read. A build that does not understand a document's version would
silently drop the parts it cannot see, and a silent partial restore is worse than
a failed one. Upgrade this instance instead.
:::

If the bundle was exported without `--include-secrets` (the default), connections
that are **new** to this instance import without credentials and need their
connection string entered once. Connections already configured here keep the
credentials they have — a no-secrets bundle has nothing to replace them with, so
it does not try.

→ [Export & restore](/self-hosting/export-zip/)

---

## `archive`

```
adminium archive create <file> [--export] [--without-your-database]
adminium archive restore <file> [--project-dir <folder>] [--hold] [--keep-api-keys] [--drop-secrets] [--dry-run]
```

A whole instance in one file: the meta store (from any engine, restorable into
any), uploads kept on this server, local SQLite databases, the project folder
and the list of installed catalog apps and add-ons. `restore` puts it back into a
**fresh** instance only: an empty data dir and meta database, before the first
start.

| Flag | Default | |
|---|---|---|
| `--export` | off | `create`: leave out password hashes, secrets, keys and tokens; the file is read back by [`import-zip`](#import-zip) |
| `--without-your-database` | off | `create`: leave out the connection string of the user's own database (`ADMINIUM_YOUR_DATABASE`); `restore` lists it as a draft, and the next boot fills it from the environment |
| `--project-dir <folder>` | `ADMINIUM_PROJECT_DIR` | `restore`: where the project folder goes (new or empty) |
| `--hold` | off | `restore`: public pages hidden (the operator's hold, which Admin cannot lift), mail off, the Designer off |
| `--keep-api-keys` | off | `restore`: keep the archive's API keys |
| `--drop-secrets` | off | `restore`: restore under a different `ADMINIUM_SECRET`, without the encrypted secrets |
| `--dry-run` | off | `restore`: check everything, write nothing |
| `--data-dir <path>` | | Data directory |
| `--meta-url <dsn>` | | Meta store DSN |

For a trial run as an operator project (`ADMINIUM_OPERATOR_PROJECT=on`), these two
commands also run with the switch and `ADMINIUM_PROJECT_DIR` but neither
`ADMINIUM_TRIAL_MODE` nor `ADMINIUM_HOSTED_MODE`, beside the stopped trial: the project
comes from the environment, and nothing in its folder is read or run. `restore` then
puts the folder at `ADMINIUM_PROJECT_DIR` (or `<ADMINIUM_DATA_DIR>/project`). Every other
command, `start` included, refuses the switch outside trial and hosted mode.

→ [Back up and move an instance](/self-hosting/archive/)

---

## `check-source`

```
adminium check-source < dsn.txt
```

For an operator who offers trials on their own server: checks a database the
way a trial would connect it as the user's own, before the trial is made. One
connection string on stdin (never an argument, which every process on the
machine can read). It must be on a database port (1024 or above, not a known
non-database service), at public addresses only (none in
`ADMINIUM_DATABASE_DENY_ADDRESSES`), and over TLS unless the string turns it
off. Reads the catalog only, never a row, within 15 seconds. Needs no meta store
and no `ADMINIUM_SECRET`.

It prints one JSON line:

```json
{"ok":true,"class":"ok","engine":"postgres","version":"16.4","tables":[{"id":"public.orders","schema":"public","name":"orders","columns":["id","total"],"links":["public.customers"],"estimate":1200}],"schemas":["public"]}
```

`class` is one of `ok`, `auth`, `unreachable`, `dns`, `tls`, `refused-by-us`,
`ipv6-only`, `no-database`, `no-permission`, `too-many` (more tables than a
trial takes; the first 500 are listed) and `empty`. `columns` lists up to 200
names, `links` up to 50 referenced tables, `schemas` up to 100.

Exit codes: `0` when the class is `ok`, `1` for every other class, `78` when
`ADMINIUM_DATABASE_DENY_ADDRESSES` is not a list of addresses and CIDR ranges.
The command is left out of `adminium --help`.
