# Adminium: facts for hosts that package it

For managed hosts that build their own listing from a project's image, such as
[Elestio](https://elest.io) and [PikaPods](https://www.pikapods.com). Everything
here is true of the published image 0.3.48; send this page, or link it, when a
host asks.

## The short version

| | |
|---|---|
| What it is | Adminium, a free, open-source admin panel and back office. One long-running Node.js web server. |
| Licence | AGPL-3.0-only. Self-hosting, including as a paid hosting service, is allowed under its terms. |
| Source | https://github.com/MoSofi/Adminium |
| Website, docs | https://adminium.dev · https://docs.adminium.dev |
| Image | `ghcr.io/mosofi/adminium:<version>`, multi-arch (`linux/amd64`, `linux/arm64`). Pin an exact version (`0.3.48`); never deploy `latest`. Each release is a new tag: https://github.com/MoSofi/Adminium/releases |
| Port | `4600` over plain HTTP (set `PORT` to change it). One port; it serves the web UI, the API and live updates (Server-Sent Events, so the proxy must not buffer responses). |
| Volume | One, mounted at `/data`. It holds the meta store (SQLite), uploaded files, installed apps and add-ons, and pre-upgrade snapshots. **It must persist.** Start at 1 GB. |
| User | Runs as uid 1000 (`node`), not root. The volume must be writable by uid 1000; on a root-owned mount the server exits at once with `Could not open Adminium's meta store at /data/meta.db`. |
| Memory | **1 GB** for the container. 512 MB is not enough. |
| CPU | 1 shared vCPU is fine. |
| Health check | `GET /api/v1/readyz`: 200 when ready, 503 while the meta store is unreachable. Liveness: `GET /api/v1/healthz` (always 200 with `{"ok":true}` while the process runs). Allow 40 s at start: the first boot migrates before listening. |
| First run | Open the URL and finish the wizard in the browser, which creates the first super admin. There is no default password. Whoever opens a fresh instance first gets that account, so the person deploying should open it right away. |
| Replicas | One. Live updates are shared inside one process, and the volume belongs to one instance. |

## Environment variables

| Name | Required | Value |
|---|---|---|
| `ADMINIUM_SECRET` | **yes** | 64 random hex characters (`openssl rand -hex 32`), generated once per instance and **never changed**: it derives the key that encrypts every stored password and API key. Show it to the user and tell them to keep a copy; a backup is unreadable without it. |
| `ADMINIUM_DATA_DIR` | yes | `/data` (also the image's default) |
| `ADMINIUM_TRUST_PROXY` | yes, behind your TLS proxy | `on`. Without it the session cookie loses `Secure` and the audit log records the proxy's address. |
| `ADMINIUM_TRUSTED_PROXIES` | only if your proxy connects from outside private ranges | The default, `loopback,uniquelocal`, trusts `127.0.0.0/8`, `::1`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16` and `fc00::/7`. If your proxy reaches the container from any other address (for example `100.64.0.0/10`), add it, or `ADMINIUM_TRUST_PROXY=on` has no effect. |
| `ADMINIUM_SOURCE_URL` | no | A `postgres://` or `mysql://` URL of a database for the user's own data. If you offer a database beside the app, set it here: the first boot connects it and the wizard skips its database step. Never the same database as `ADMINIUM_META_URL`. |
| `ADMINIUM_META_URL` | no | Leave unset (SQLite on the volume). Set to a separate Postgres or MySQL database only if you prefer it; then back that database up yourselves, since Adminium takes no snapshot of it. |

Every variable: https://docs.adminium.dev/self-hosting/env-vars/

## Things your users will ask

- **Email:** Adminium sends over SMTP only (Studio → Settings → Email). If
  your network blocks ports 25, 465 or 587, say which port works (many
  providers also listen on 2525). If you offer an SMTP relay, say so.
- **Updates:** change the image tag to the next exact version. Migrations run
  on boot and only go forward, so snapshot the volume first; an older version
  refuses a newer meta store.
- **Backups:** a snapshot of `/data` plus the `ADMINIUM_SECRET` is a full
  backup of Adminium itself. The user's own database is backed up separately.
- **Custom domain:** nothing to set in Adminium. Point the domain at your
  proxy; Adminium learns the address for email links from the first admin
  who signs in on it (or Studio → Settings → Email → Address in email links).
- **AI:** optional; users bring their own key (Anthropic, OpenAI, an
  OpenAI-compatible server, or Ollama) in Studio → Settings → AI, or as
  `ADMINIUM_AI_*` variables.

## A Compose file to start from

Both hosts work from Docker Compose. This is the whole service:

```yaml
services:
  adminium:
    image: ghcr.io/mosofi/adminium:0.3.48
    restart: unless-stopped
    ports:
      - '4600:4600'
    environment:
      ADMINIUM_SECRET: '${ADMINIUM_SECRET}' # generated once per instance
      ADMINIUM_DATA_DIR: /data
      ADMINIUM_TRUST_PROXY: 'on'
    volumes:
      - adminium-data:/data
volumes:
  adminium-data:
```

## Contact

Questions about the image: open an issue at
https://github.com/MoSofi/Adminium/issues. We try every listing a host
publishes before we link to it.
