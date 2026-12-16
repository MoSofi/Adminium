# DigitalOcean 1-Click Droplet

The recipe for Adminium's listing on the DigitalOcean Marketplace: a Packer
template that turns a fresh Ubuntu 24.04 Droplet into a snapshot DigitalOcean
can publish. A Droplet made from it runs:

| Container | What it is |
|---|---|
| `adminium` | `ghcr.io/mosofi/adminium:<version>`, pinned in `/opt/adminium/.env`. Meta store in SQLite under `/var/lib/adminium`. |
| `data-db` | PostgreSQL 16 for the user's own data, database `app`, data under `/var/lib/adminium-db`. Connected on the first boot through `ADMINIUM_SOURCE_URL`, so the wizard skips its database step and can create tables at once. |
| `caddy` | The only container with open ports (80, 443). Serves the Droplet's IP over plain HTTP behind a setup password until a domain is set, then HTTPS on the domain with a certificate it renews itself. |

**Status:** the Packer template validates (`packer validate`, Packer 1.11), the
scripts pass `shellcheck`, and the Compose stack ran locally on 2026-11-06:
the setup password answered 401 without the password and let the wizard
through with it, the local database was connected under `NODE_ENV=production`,
and a table created through the schema editor landed in it. No image has been
built on a DigitalOcean account, and no Droplet has been made from one. The
owner's test is in [the live-account checklist](../README.md#live-account-checklist).

## It does not wait for the engine change

The plan for this image expected it to need a change to the loopback guard
first, because a production server refuses a source database at `localhost`
(`apps/server/src/connections/dsn.ts`). This image does not hit that guard:
Adminium reaches PostgreSQL by its Compose service name, `data-db`, on the
Docker network, not at `localhost`. The guard compares the host name as written
and only refuses `localhost`, `::1` and `127.x`. The engine change still
matters for an npm install under systemd with PostgreSQL on the same machine.

## Files

| Path | Ends up at | Does |
|---|---|---|
| `adminium.pkr.hcl` | | The Packer template |
| `scripts/01-install.sh` | | Docker and Compose from Ubuntu's own packages, `sqlite3`, `ufw`; pulls the three images; writes `ADMINIUM_VERSION` |
| `scripts/02-ufw.sh` | | Firewall: SSH (rate-limited), 80, 443 and 443/udp |
| `scripts/03-force-ssh-logout.sh` | | Holds root logins until the first boot is done (DigitalOcean's pattern) |
| `scripts/90-cleanup.sh` | | DigitalOcean's cleanup, plus purging the droplet agent, which their check refuses |
| `scripts/99-img-check.sh` | | Runs DigitalOcean's current image check; the build fails if it does |
| `files/opt/adminium/docker-compose.yml` | `/opt/adminium/` | The three containers |
| `files/var/lib/cloud/scripts/per-instance/001_onboot` | same | First boot: generates `ADMINIUM_SECRET`, the database password and the setup password; adds 1 GB of swap; starts everything; lets root in |
| `files/etc/update-motd.d/99-one-click` | same | The login message: the address, where the passwords are, a warning below 2 GB of memory |
| `files/opt/adminium/first-login.sh` | `/opt/adminium/` | Runs once at root's first SSH login and offers to set the domain |
| `files/usr/local/bin/adminium-droplet` | same | `status`, `domain <name>`, `ip`, `update <version>`, `backup`, `logs` |
| `files/etc/cron.d/adminium-backup` | same | A nightly `adminium-droplet backup`, keeping 7 |

No secret is in the image. Each Droplet makes its own at first boot and writes
them to `/root/.digitalocean_passwords` (mode 600) and `/opt/adminium/.env`.

## Build the image

On a machine with Packer 1.11 or newer, with a token of the team that owns the
Vendor Portal account (the snapshot must be in that team):

```bash
cd deploy/digitalocean-droplet
export DIGITALOCEAN_TOKEN=...
packer init adminium.pkr.hcl
packer build -var adminium_version=0.3.48 adminium.pkr.hcl
```

It runs on the smallest Droplet (`s-1vcpu-512mb-10gb`, as DigitalOcean's own
images do) in `fra1` for about ten minutes, then snapshots it as
`adminium-<version>-<date>` and deletes the Droplet. DigitalOcean cannot shrink
a disk, so the snapshot's 10 GB is the floor and every Droplet size can use it.
A failing `99-img-check.sh` stops the build; read its `[FAIL]` lines.

Build a new image for every Adminium release you want the listing to offer:
the version is baked in. Droplets already made are not affected; their owners
move with `adminium-droplet update <version>`.

## The listing

Submit through the [Vendor Portal](https://cloud.digitalocean.com/vendorportal)
after DigitalOcean approves the vendor account
([apply](https://marketplace.digitalocean.com/vendors)).

| Field | Value |
|---|---|
| Name | Adminium |
| Summary | A free, open-source admin panel and back office, with its own PostgreSQL, on one Droplet. |
| Software included | Adminium 0.3.48 (AGPL-3.0 at that version, MIT in later ones; https://github.com/MoSofi/Adminium); PostgreSQL 16 (PostgreSQL Licence); Caddy 2 (Apache-2.0); Docker (Apache-2.0); Ubuntu 24.04 |
| Recommended size | 2 GB memory or more (`s-1vcpu-2gb`). Adminium, PostgreSQL, Caddy and Docker share the memory; 1 GB is too little. |
| Support | Adminium's GitHub issues. The listing must say that DigitalOcean does not build or support Adminium; the login message already says so. |
| Managed database option | Off. The image brings its own PostgreSQL. |

Getting started text:

> 1. Create the Droplet, 2 GB of memory or more. Setup takes about a minute after it boots.
> 2. Log in over SSH (or the Droplet console) as root. The login message shows the address. The setup password is in `/root/.digitalocean_passwords`. Keep a copy of that file: `ADMINIUM_SECRET` in it encrypts everything Adminium stores.
> 3. Open `http://<your Droplet's IP>`, sign in to the setup prompt as `setup` with that password, and finish Adminium's wizard. Your PostgreSQL database is already connected.
> 4. For HTTPS, point a domain's A record at the Droplet and run `adminium-droplet domain admin.example.com`.
> 5. Email: DigitalOcean blocks outbound SMTP on ports 25, 465 and 587 on Droplets. Use a provider that listens on 2525 (Postmark, Brevo, Mailgun, SendGrid) in Studio → Settings → Email.
>
> More: https://docs.adminium.dev/self-hosting/after-deploy/digitalocean-droplet/

DigitalOcean pays no revenue share on 1-Click Droplets; its referral programme
pays account credit only. The listing is there for reach, not commission.
