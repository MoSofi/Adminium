---
title: After you deploy a DigitalOcean Droplet
description: Set a domain, update, back up, send email from, and add AI keys to Adminium on the 1-Click Droplet.
---

The 1-Click Droplet runs three containers with Docker Compose from
`/opt/adminium`: Adminium, a PostgreSQL for your data (already connected), and
Caddy in front. One command looks after them: `adminium-droplet`. Run it as
root over SSH or in the Droplet console.

:::caution[Status]
The image recipe is in
[`deploy/digitalocean-droplet`](https://github.com/MoSofi/Adminium/tree/main/deploy/digitalocean-droplet).
Its stack has run locally; the image has not yet been built or listed on
DigitalOcean.
:::

```text
adminium-droplet status            what runs, which version, which address
adminium-droplet domain <name>     serve on <name> with HTTPS
adminium-droplet ip                go back to serving on the IP
adminium-droplet update <version>  back up, then move to an exact version
adminium-droplet backup            back up now (also runs every night)
adminium-droplet logs              follow Adminium's log
```

## Your passwords

`/root/.digitalocean_passwords` holds three values, made by this Droplet on its
first boot:

| | |
|---|---|
| `SETUP_PASSWORD` | The browser asks for it (user name `setup`) on `http://<IP>`, so nobody else can reach the first-run wizard before you do. A domain is served without it. |
| `ADMINIUM_SECRET` | Encrypts every password and key Adminium stores. Copy it off the Droplet. Never change it. |
| `DATA_DB_PASSWORD` | The `app` user of your PostgreSQL. |

## A domain and HTTPS

On the IP, Adminium is served over plain HTTP. For HTTPS:

1. At your DNS provider, add an A record for the name (say
   `admin.example.com`) with the Droplet's IP.
2. When it resolves, run `adminium-droplet domain admin.example.com`. It
   refuses while the name points elsewhere, because Caddy could not get a
   certificate for it.
3. Open `https://admin.example.com`, and in **Studio → Settings → Email**
   change **Address in email links** to it. It still holds the IP address you
   first signed in on.

## Update

```bash
adminium-droplet update 0.3.49
```

It refuses `latest`, takes a backup, moves the version in `/opt/adminium/.env`
and restarts Adminium, which migrates on start. To go back, restore that backup
([below](#restore)): an older version refuses a newer meta store.

Ubuntu installs its security updates by itself (`unattended-upgrades`). For
PostgreSQL and Caddy:

```bash
cd /opt/adminium && docker compose pull data-db caddy && docker compose up -d
```

## Back up

Every night at 03:17 (and before every update), `adminium-droplet backup`
writes a folder to `/var/backups/adminium` and keeps the newest seven:

| File | What |
|---|---|
| `meta.db` | Adminium's meta store: users, settings, pages, connections |
| `app.dump` | Your data (`pg_dump --format=custom`) |
| `data.tar.gz` | Files, installed apps and add-ons |
| `env` | The version and the secrets |

**These copies are on the same disk as the Droplet.** Also turn on
DigitalOcean's Droplet backups (**Backups** in the Droplet's menu, a paid
extra), or copy the folder somewhere else, for example with
`scp -r root@<IP>:/var/backups/adminium .`.

### Restore

From one backup folder, here `/var/backups/adminium/<stamp>`:

```bash
cd /opt/adminium
B=/var/backups/adminium/<stamp>
docker compose stop adminium
rm -f /var/lib/adminium/meta.db-wal /var/lib/adminium/meta.db-shm
cp "$B/meta.db" /var/lib/adminium/meta.db
tar -xzf "$B/data.tar.gz" -C /var/lib/adminium
chown -R 1000:1000 /var/lib/adminium
docker compose exec -T data-db pg_restore -U app -d app --clean --if-exists < "$B/app.dump"
docker compose start adminium
```

If the version changed since that backup, first set `ADMINIUM_VERSION` in
`/opt/adminium/.env` back to the one in `$B/env`.

## Email

DigitalOcean blocks outbound SMTP on ports 25, 465 and 587 on every Droplet.
Use a provider that also listens on **2525** (Postmark, Brevo, Mailgun and
SendGrid do) and set it in **Studio → Settings → Email**. DigitalOcean support
can open a port on request; their docs promise nothing.

## AI keys

Add a key in **Settings → AI**. It is stored encrypted with
`ADMINIUM_SECRET`.

## Your data

Your tables are in the PostgreSQL container, database `app`. It has no open
port. To reach it from your computer, tunnel through SSH:

```bash
ssh -L 5433:<data-db address>:5432 root@<IP>
```

where `<data-db address>` is the output of
`docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' adminium-data-db-1`
on the Droplet. Then connect to `localhost:5433` as `app` with
`DATA_DB_PASSWORD`.

## Size

Adminium, PostgreSQL, Caddy and Docker share the Droplet's memory: use 2 GB or
more. The first boot adds 1 GB of swap. The login message warns below 2 GB;
**Resize → CPU and RAM only** grows it without touching the disk.
