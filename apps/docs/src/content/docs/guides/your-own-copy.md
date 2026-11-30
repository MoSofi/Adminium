---
title: Your own copy of an app
description: How the owner of a self-hosted server makes an installed app their own, in place or for its customer screens only, what stops when they do, and how their own build of the customer screens is served.
---

An app from the catalogue takes its publisher's updates. If you want to change it in ways a setting or a
[skin](/guides/shop-skins/) can't, you can make it your own. There are two kinds of own copy:

| | What you get | What you lose |
|---|---|---|
| **The whole app** | The install detached where it is: the same app, tables and data, now yours to change from the app's source | **Every** update of the app, security fixes included |
| **The customer screens** | Your own build of the app's customer screens, served for that install in place of the app's | Updates to those screens. A change to the app's public API can break your build |

Try a skin first: it changes the look and keeps every update.

Own copies need Adminium 0.3.83 or later, a **Super Admin**, a **self-hosted server or the desktop app**
(trial mode and the hosted profile refuse, and so does a server whose operator has switched own builds off),
and the app installed on **one database only**. An app you made yourself is already yours.

## Making one

On the app's page in Studio, **Make your own copy** (the whole app) is beside Update, and **Your own
customer screens** is a card below. Each opens a warning that says what stops, and that going back is a
migration. Type the app's name to accept.

Who made the copy, when and from which version are kept with the install, shown on its page and written to
its Activity and to the audit log (`app.forked`, `app.customer-forked`).

## The whole app

The install keeps its key, its tables, its data, its pages and its address. From then on:

- no update is offered, from the catalogue or from a file on the server, and the app can't be downloaded
  from the catalogue again;
- a file of the app from its publisher is refused (`PUBLISHER_CHANGED`); a file of your own (publisher
  `local`) installs over it as a newer version;
- the app can't be installed on a second database;
- an archive and its restore keep it your own copy.

The page says "Your own copy of {app} {version} · takes no updates", and **What changed since you
forked** lists the publisher's releases since then, with the line the catalogue gives each one and a
**Security fix** mark where one was flagged. Applying them is up to you.

When the app's file carries its source (`source/`), **Make it editable here** copies it into your
project folder, as for an app you made, and the folder's `manifest.json` names the publisher `local`.
For an app that still takes its publisher's updates this card says to make your own copy first.

If the server loses the app's files (a restore from an export, say), upload the publisher's file of the
version you run to put them back; it stays your copy.

Going back means uninstalling your copy (the tables and their rows stay) and installing the app from the
catalogue again; your changes don't come along.

## The customer screens

Your build is a `.tgz` made by `npm pack` of a folder holding the built customer side under `customer/`
and a `package.json`:

```sh
mkdir my-shop && cp -r dist/customer my-shop/customer
echo '{"name":"my-shop","version":"1.0.0","files":["customer"]}' > my-shop/package.json
(cd my-shop && npm pack)
```

Upload it on the **Your own customer screens** card. Before it is taken, Adminium checks it as it checks a
package:

- every file is under `customer/` (and `package.json`), with `customer/index.html` among them;
- only files a browser loads: pages, scripts, styles, JSON and source maps, pictures, fonts, media,
  PDF and WebAssembly. No hidden files (an `.env` would be served to anyone), no `node_modules`;
- at most 20 MB packed, 48 MB unpacked, 16 MB per file and 1,500 files;
- plain files only, nothing that climbs out of its folder.

Nothing in it runs on the server. It is served at the app's own customer address and domains, with the same
headers, in place of the app's screens; the staff screens and the rest of the app keep their updates. Until
a build is uploaded, or if its files are not on the server, customers see the app's own screens and the card
says so. A new upload replaces the last one. Uninstalling the app removes the build.

The app's source is linked on the card when the catalogue names it.

## Through the API

| Route | |
|---|---|
| `GET /api/v1/apps/{key}/fork` | What is offered (and why not), the copy, the build, and the publisher's releases since |
| `POST /api/v1/apps/{key}/fork` | `{ "kind": "app" \| "customer", "confirm": "<the app's name>" }` |
| `POST /api/v1/apps/{key}/fork/customer-build` | The build, as a raw `application/octet-stream` body |

Each picks its install as every app route does (`X-Adminium-Install` or `?connectionId=`). The refusals
are listed in the [error reference](/reference/errors/#your-own-copy-of-an-app).
