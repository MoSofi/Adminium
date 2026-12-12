# Deploy manifests

One-click / managed-platform deploy configs for the published Adminium image
(`ghcr.io/mosofi/adminium:<version>`, always an exact version). Docker Compose
(the repo-root `docker-compose.yml`) remains the reference deployment; these
adapt it to hosts that provision and bill the infrastructure for you.

| File | Platform | Meta store | Your data | Files, apps and add-ons | `ADMINIUM_SECRET` | Tried live |
|------|----------|-----------|-----------|-------------------------|-------------------|------------|
| [`railway.md`](railway.md) (template spec) | Railway | SQLite on a volume | Railway Postgres | the volume | template `secret()` | not yet |
| [`render.yaml`](render.yaml) | Render | SQLite on a 1 GB disk | Render Postgres | the disk | generated once (`generateValue`) | not yet |
| [`fly.toml`](fly.toml) | Fly.io | SQLite on a volume | your own, in the wizard | the volume (one machine, one region); files may go to Tigris | `fly secrets set` (one-time) | not yet |
| [`digitalocean-droplet/`](digitalocean-droplet/) (1-Click image) | DigitalOcean Droplet | SQLite on the disk | local PostgreSQL | the disk | made on first boot | not yet (stack run locally) |
| [`do-app.yaml`](do-app.yaml) | DigitalOcean App Platform, **README only** | managed Postgres (no local disk) | your own, in the wizard | **files need a destination; apps and add-ons are lost on every deploy**, unless [your own image](#apps-and-add-ons-on-a-host-with-no-disk) carries them | app-level secret (one-time) | not planned |
| [`partner-facts.md`](partner-facts.md) | Elestio, PikaPods (they package it) | their choice | their choice | their volume | they generate it | not yet |

"Tried live" means the [live-account checklist](#live-account-checklist) passed
on a real account on that date. Only a row with a date gets a deploy button on
the website or in the README. After each deploy, the
[After you deploy](https://docs.adminium.dev/self-hosting/after-deploy/) page
for that host covers updates, backups, email, a domain and AI keys.

Six invariants hold on every platform:

- **`ADMINIUM_SECRET` must be stable forever.** It derives the encryption key for
  every stored DSN and API key; change it and all stored secrets become
  undecryptable. Where the platform can generate-and-persist it (Render, the
  Railway template, the Droplet's first boot), it does; otherwise you set it once
  with `openssl rand -hex 32`.
- **The meta store must be durable.** Platforms with a persistent disk keep the
  embedded SQLite store on the mounted volume; platforms without one (App
  Platform) wire `ADMINIUM_META_URL` to a managed Postgres/MySQL.
- **Files need a durable home too, and it is a separate decision.** Uploads,
  record attachments, export artifacts, the branding logo and imported schema
  files all go through one storage seam, which writes to
  `ADMINIUM_DATA_DIR/files` — this server's own disk — unless a destination is
  configured. On a platform with a disk or a volume, that is the disk or the
  volume, and there is nothing to set. **On App Platform there is no local disk,
  so a destination is required**, and it has to exist before the first boot:
  point `ADMINIUM_STORAGE_URL` at a DigitalOcean Space, any other S3-compatible
  bucket, or a WebDAV server. Fly is the special case — `fly storage create`
  provisions Tigris and writes the five secrets Adminium's first-boot seed
  reads, so nothing else is needed there. Grammar and per-host recipes:
  [environment variables](https://docs.adminium.dev/self-hosting/env-vars/).
- **Installed apps and add-ons live on the disk, and nothing else can hold
  them.** Their packages are kept in `ADMINIUM_DATA_DIR/apps` and
  `ADMINIUM_DATA_DIR/add-ons`. The meta store only remembers that they are
  installed, and a storage destination does not take them. Render, Fly,
  Railway and the Droplet keep them on the disk or volume above.
- **Every one of these platforms terminates TLS at its own edge, so every one
  needs `ADMINIUM_TRUST_PROXY=on`.** The platform forwards plain HTTP to your
  container and describes the original request in `X-Forwarded-*`. Adminium does
  not believe those headers until you say a proxy is in front, and the default is
  off because on a directly-reachable process they are attacker-controlled. Left
  off behind one of these edges, `request.protocol` is `http`
  (`apps/server/src/auth/sessions.ts`, `isSecureRequest`), and three things are
  quietly wrong: the session cookie is set **without `Secure`**, the audit log
  records the platform's proxy instead of the client, and every per-IP rate limit
  shares one bucket, so one noisy client throttles everybody. Turning it on is
  safe on all of them because the container's port is reachable only through
  the edge. Leave `ADMINIUM_TRUSTED_PROXIES` at its default — `loopback,uniquelocal`
  covers private addresses, including Fly's `fdaa::/16` and the Docker network
  Caddy uses on the Droplet — **except on Railway**, whose edge is reported to
  connect from the shared-address range `100.64.0.0/10`, which the default does
  not cover; the Railway template adds it. Checked locally on 2026-11-06: from a
  `100.64.0.0/10` peer, the default list leaves the cookie without `Secure`, and
  the list with that range sets it. Never set the list while trust is off,
  which stops the boot on purpose.
  → [Behind a reverse proxy](https://docs.adminium.dev/self-hosting/reverse-proxy/)
- **1 GB on every managed host here** (the Droplet, which also runs PostgreSQL,
  Caddy and Docker, needs 2 GB). The size you pick here is the limit on **your
  container**: the platform's orchestrator, its container runtime and its TLS edge
  run outside it and are not charged to you. Adminium holds about 245 MB of
  JavaScript heap from the moment it boots, and the image gives Node a 512 MB heap
  ceiling (`NODE_OPTIONS=--max-old-space-size=512`); 1 GB backs that with room for
  the rest of the process. **512 MB is not enough:** Node then picks a heap
  ceiling near 256 MB on its own, which a few hours of use fill, and none of these
  instances has swap. Render has no 1 GB plan, so its file asks for `standard`
  (2 GB).

  **The 2 GB the docs ask for is for a machine you run yourself.** On a VPS with
  Compose, `dockerd`, `containerd`, a Caddy container and the distribution's own
  daemons all come out of the same memory as the server — see
  [A VPS without Docker](https://docs.adminium.dev/self-hosting/vps/). 1 GB with
  swap turned on also works there.

  Pick a bigger size for a **large schema**: the first boot's cost scales with
  table and column count rather than row count.

## Railway

Railway builds templates in its dashboard, from no file, so
[`railway.md`](railway.md) is the template written out field by field: the
image, the volume, the variables (with `ADMINIUM_SECRET` generated by
Railway's `secret()` function), Railway Postgres for the user's data, and the
two Railway-only settings, `RAILWAY_RUN_UID=0` and the wider
`ADMINIUM_TRUSTED_PROXIES`. It also works as the recipe for setting the
service up by hand.

## DigitalOcean: a 1-Click Droplet, and App Platform kept README-only

The DigitalOcean listing is the [1-Click Droplet](digitalocean-droplet/):
Adminium, a local PostgreSQL for the user's data and Caddy on one Droplet, with
a disk that keeps installed apps and add-ons.

App Platform keeps its manifest ([`do-app.yaml`](do-app.yaml)) for people who
want it, and **never gets a deploy button** on the website or in the README.
It has no persistent disk: every deploy starts with an empty data directory, so
every installed app, and every add-on the image does not carry at that exact
version, is lost on each deploy (next section), and files need a storage
bucket set up before the first boot. A button would send a newcomer straight
into that. The Droplet does the same job without the loss.

## Apps and add-ons on a host with no disk

App Platform starts every deploy, and every container it replaces, with an
empty data directory. After that:

| | |
|---|---|
| **Comes back by itself** | The add-ons bundled in the image, at the version the image bundles. |
| **Is gone** | Every installed app, and every add-on the image does not carry at that exact version: one you uploaded, one you updated past the image's copy, or one a newer image now bundles at a newer version. In that last case the Add-ons page offers **Upgrade**, which brings it back. |
| **What Studio shows** | Both are listed, marked **Missing**, with a line saying their files are not on this server. The Apps shelf shows that badge in place of the green "Installed"; the installed add-ons list shows it beside the version, where a gone add-on used to read as healthy down to its green "Connected" badge (the credential outlives the volume, the files do not). |
| **What a lost app's URL answers** | `503` with the code `APP_FILES_MISSING`. It used to answer the dashboard's "page not found" page with **HTTP 200**, so an uptime check reading only the status stayed green. A check on `/apps/<key>/<side>/` now goes red, which is the point. |
| **What the log says** | One error per lost package, with its key and version: `installed add-on is not on this server …` or `installed app is not on this server …`. |
| **Kept** | Everything in the managed database (users, settings, pages, the install records), the tables an app created in your database, and files in your storage destination. |

To put a lost add-on back, upload the same package again on the Add-ons page.
To put a lost app back, upload or download the same version and install it
again; its tables are kept and reused. Both steps have to be repeated after
every deploy.

To stop losing them, build your own image from the published one and put the
exact packages you install into the two folders the boot copies from. The
image's working directory is `/app`, so no variable is needed:

```dockerfile
# An exact version, never latest.
FROM ghcr.io/mosofi/adminium:<version>
# <key>-<version>.tgz, each next to a <key>-<version>.tgz.integrity file that
# holds its sha512- fingerprint (shown beside the Download link on
# adminium.dev/marketplace). COPY adds to the add-ons the image already carries.
COPY add-ons-bundle/ /app/add-ons-bundle/
COPY apps-bundle/ /app/apps-bundle/
```

For example, for the Client Portal app:

```bash
mkdir -p apps-bundle
curl -fo apps-bundle/clients-0.1.1.tgz https://downloads.adminium.dev/apps/clients/clients-0.1.1.tgz
echo 'sha512-…' > apps-bundle/clients-0.1.1.tgz.integrity
```

Push that image to a registry App Platform can pull from, point the `image:`
block in `do-app.yaml` at it, and install the app from the shelf as usual.
Each boot then checks every file against its fingerprint and copies it back.
Rebuild the image before you update a package: a version you install that the
image does not carry is lost again at the next deploy.

**Not supported — and why:** Netlify and Vercel run functions/serverless, not a
long-lived process with a persistent meta store, so Adminium-the-server does not
run there. (The marketplace *example frontends* are static SPAs and deploy to
either fine — that is separate.)

**Status:** these are drafts written against the published image and each
host's documentation of November 2026. The Droplet's Compose stack and the
Railway trust setting were checked locally (2026-11-06); nothing here has been
deployed on a live account yet. The repo README presents Docker/Compose as the
verified path and the managed options as "bring your own account, config
here" until the checklist below passes for a host.

## Live-account checklist

What the owner runs on real accounts before a host gets a "Tried live" date and
a button. One run per host, on the current release (0.3.48 when written).
Budget: a few dollars per host; delete everything afterwards.

### The checks every host shares

Run these on each deployed instance, in this order. "Pass" means every line
holds.

| # | Do | Passes when |
|---|---|---|
| C1 | Open the host's URL right after the deploy finishes. | The first-run wizard opens over HTTPS. Where the host brought a database (Railway, Render, Droplet), it opens on the **account** step: the database is already connected. |
| C2 | Finish the wizard. In the browser's developer tools → Application → Cookies, look at `adminium_session`. | It is marked **Secure**. If not, the trust-proxy setting does not match the host's edge: find `remoteAddress` in the host's log lines for your requests and report it. |
| C3 | In Studio → Audit log, find your sign-in. | Its address is your own public IP (compare with any "what is my IP" page), not a private or `100.x` address. |
| C4 | `curl -s -o /dev/null -X POST https://<host>/api/v1/auth/login -H 'content-type: application/json' -H 'X-Forwarded-For: 203.0.113.9' -d '{"email":"nobody@example.com","password":"wrong-password-1"}'`, then look at the audit log. | The failed sign-in shows your own IP, **not** `203.0.113.9`. If it shows `203.0.113.9`, the edge passes a client's header through unchanged: note it; the engine then needs to read the host's own header (Railway sets `X-Real-IP`). |
| C5 | Where the host brought a database: Studio → your connection → schema editor, create a table `deploy_check` with one text column. | The table appears with its page; adding a row works. |
| C6 | Install one app from the Apps shelf, upload a logo in Studio → Settings (the **Upload logo** button), and add a row in `deploy_check`. | All three show. |
| C7 | Restart the service from the host's dashboard. Then redeploy the same version. | After each, you are still signed in or can sign in, and C6's app, logo and row are all there; the Add-ons page shows no **Missing** badge. |
| C8 | After 30 minutes of light use, read the memory graph. | Under 900 MB, with no restarts from running out of memory. |
| C9 | Delete the project, service, app or Droplet and any database and volume it made. | The host's billing page shows nothing left running. |

### Railway

1. Build the template in Workspace settings → Templates exactly as
   [`railway.md`](railway.md) says. Do not publish it yet.
2. Deploy it from its template URL into a fresh project.
3. Before opening the URL: in **adminium → Variables**, `ADMINIUM_SECRET` is
   64 hex characters; in the deploy log, the line
   `Seeding the source connection from ADMINIUM_SOURCE_URL (postgres://…@postgres.railway.internal…)`
   appears and the healthcheck passes.
4. Run C1–C8. C2 and C4 are the ones in doubt here: they test the
   `100.64.0.0/10` assumption.
5. Change the image tag to the same version in Settings → Source and deploy:
   the volume and data survive (part of C7).
6. Passes: steps 3–5 and C1–C8. Then publish the template, put its button in
   the README and on the website, and record the date in the table above.
   C9 last.

Fails that are likely and what they mean: the container restarts with
`Could not open Adminium's meta store at /data/meta.db` →
`RAILWAY_RUN_UID=0` is missing. Cookie without `Secure` → the edge's address is
outside the trusted list (see C2).

### Render

1. The button reads `render.yaml` only at a repository's root, so test the file
   where it is: Render dashboard → **New → Blueprint** → this repository →
   Blueprint path `deploy/render.yaml`.
2. Apply it. It creates the web service, the disk and `adminium-postgres`.
3. In the deploy log, look for the source seeding line and a passing health
   check on `/api/v1/readyz`.
4. Run C1–C8.
5. Check whether the Blueprint is set to sync from this repository
   automatically. If it is, a release that changes `render.yaml` would upgrade
   every instance made from the button, which pinning the version is meant to
   prevent. Decide from that where the button's `render.yaml` lives: the repo
   root, or a small repo of its own.
6. Passes: steps 3 and C1–C8, plus the decision in step 5. C9 last.

The likely fail: the service exits at once with
`Could not open Adminium's meta store at /data/meta.db … unable to open
database file`. That means Render mounts the disk owned by root and the image
(uid 1000) cannot write to it; Render's docs do not say which. It needs an
image change (start as root, fix the owner of `/data`, then drop to `node`),
not a Blueprint change. Checked locally: on a root-owned `/data` the image
fails exactly this way.

### Fly.io

```bash
cp deploy/fly.toml /tmp/fly-check.toml   # edit `app` to a free name
fly apps create <name>
fly volumes create adminium_data --size 1 -a <name> -r iad
fly secrets set ADMINIUM_SECRET=$(openssl rand -hex 32) -a <name>
fly deploy -c /tmp/fly-check.toml
fly ssh console -a <name> -C 'ls -ld /data'
```

1. The last command shows `/data` owned by `node`. (Fly is said to give the
   volume to the image's user; this confirms it.)
2. Run C1–C4 and C6–C8 (Fly brings no database, so skip C5 or connect one of
   your own).
3. `fly volumes snapshots create <volume-id>` works, and
   `fly deploy --image ghcr.io/mosofi/adminium:0.3.48` redeploys with
   everything kept.
4. Passes: steps 1–3. Then run check C9: `fly apps destroy <name>`.

### DigitalOcean 1-Click Droplet

Needs Packer (`brew install packer`), a DigitalOcean API token, and a
subdomain you can point (for example `droplet-check.adminium.dev`).

1. Build: `cd deploy/digitalocean-droplet && packer init adminium.pkr.hcl &&
   packer build -var adminium_version=0.3.48 adminium.pkr.hcl`. Passes when
   the build ends with a snapshot and `99-img-check.sh` reports no `[FAIL]`.
2. Create a Droplet from the snapshot: 2 GB, your SSH key.
3. SSH in as root within the first minute: the login waits with "Please wait
   while we get your droplet ready...", then lets you in. The login message
   shows the address and the first-login script asks for a domain; press
   Enter.
4. `cat /root/.digitalocean_passwords` shows three values;
   `adminium-droplet status` shows the version and `Ready: yes`.
5. Open `http://<IP>`: the browser asks for a password. Without it: 401. With
   `setup` and `SETUP_PASSWORD`: the wizard on the account step.
6. Run C1, C3, C5, C6 on the IP (C2 cannot pass over plain HTTP).
7. Point the subdomain's A record at the IP, then
   `adminium-droplet domain droplet-check.adminium.dev`. `https://` on it
   works with a valid certificate and no password prompt. Run C2 and C4 there.
8. `adminium-droplet backup`, then follow the restore steps on
   [After you deploy](https://docs.adminium.dev/self-hosting/after-deploy/digitalocean-droplet/#restore):
   the `deploy_check` row and the app are still there.
9. `reboot`: everything comes back by itself, as in check C7. `ufw status` shows only
   SSH, 80 and 443.
10. Passes: steps 1–9. Then submit the snapshot in the Vendor Portal with the
    listing text in [`digitalocean-droplet/README.md`](digitalocean-droplet/README.md),
    and destroy the Droplet (keep the snapshot until the listing is live).

### Elestio and PikaPods

They build their own listings, so the test waits for them.

1. Send [`partner-facts.md`](partner-facts.md) with the request to list
   Adminium: PikaPods at hello@pikapods.com; Elestio through the contact on
   elest.io. (Asking for a listing is not joining a revenue-share programme;
   that stays an owner step after the business is registered.)
2. When a listing exists, deploy it on your own account and run C1–C4 and
   C6–C9. Note which SMTP ports work there.
3. Passes: C1–C4 and C6–C8 hold. Only then link the listing.

PikaPods' rules say an app must not compete with its author's own paid hosting
unless other hosting is promoted too. That matters only if Adminium ever sells
its own hosting.

