---
title: After you deploy
description: What to do once Adminium runs on Railway, Render, Fly.io or a DigitalOcean Droplet — updates, backups, email, a domain and AI keys, per host.
---

Each page below picks up where a host's deploy ends: the first-run wizard is
open in your browser. Finish it first. A fresh instance has no default
password, and the first person to open it creates the first super admin.

- [Railway](/self-hosting/after-deploy/railway/)
- [Render](/self-hosting/after-deploy/render/)
- [Fly.io](/self-hosting/after-deploy/fly/)
- [DigitalOcean 1-Click Droplet](/self-hosting/after-deploy/digitalocean-droplet/)

DigitalOcean App Platform has no page here and no deploy button: it has no
disk, so installed apps and most add-ons are lost at every deploy. Its manifest
and the reasons are in
[`deploy/README.md`](https://github.com/MoSofi/Adminium/tree/main/deploy).

## The same everywhere

**Keep a copy of `ADMINIUM_SECRET`.** Every host stores it as a variable or a
secret, but some never show it again. It encrypts every password and API key
Adminium keeps; a backup cannot be read without it, and changing it makes them
unreadable for good.

**Update to an exact version, and back up first.** Each update is a new image
tag such as `0.3.49`. Migrations run when the new version starts and only go
forward: an older version refuses to start on a newer meta store, so the backup
is the way back. Adminium snapshots an embedded SQLite meta store to
`/data/backups` before it migrates; the host's own backup covers the rest. More
in [Upgrading](/self-hosting/upgrades/).

**Email goes out over SMTP**, set in **Studio → Settings → Email**. Several
hosts block the usual ports; each page says which ones work. Links in emails
use **Address in email links** on the same page. Adminium fills it in from the
first address an admin signs in on, which is usually the host's own address,
so change it when you add a domain of your own. See
[Links in emails](/guides/email/#links-in-emails).

**AI is optional and uses your own key.** Add it in **Settings → AI**, or set
one of the `ADMINIUM_AI_*` variables on the host, which keeps the key out of
the database and never shows it. See
[the `ADMINIUM_AI_*` block](/self-hosting/env-vars/#the-adminium_ai_-block).

**One instance.** The disk belongs to one instance, and live updates are shared
inside one process. Do not scale out to two.
