# Railway template

Railway builds templates in its dashboard. There is no file a template can be
loaded from, and Railway's config-as-code (`railway.json`) is deprecated and
stops being read on 2026-12-01, so this page is the template: enter it exactly
as written. Railway's docs: [create a template](https://docs.railway.com/templates/create),
[publish and share](https://docs.railway.com/templates/publish-and-share).

**Status:** written against the published image 0.3.48 and Railway's docs of
November 2026. Not yet deployed from a live account. The owner's test is in
[the live-account checklist](README.md#live-account-checklist).

## Where to build it

Workspace settings → **Templates** → **New Template**. The template has two
services, Adminium and Postgres.

## Service 1: `adminium`

| Setting | Value |
|---|---|
| Source | Docker image `ghcr.io/mosofi/adminium:0.3.48`. An exact version, never `latest`: Railway pulls the tag again on a redeploy, and a newer engine migrates the meta store with no way back. Change the tag here for every release. |
| Volume | Right-click the service → **Attach Volume** → mount path `/data` |
| Healthcheck path | `/api/v1/readyz` (it answers 503 until the meta store is reachable; Railway only calls it while a deploy starts) |
| Public networking | **Generate domain**, target port `4600` |
| Replicas | 1. Railway refuses replicas on a service with a volume, and Adminium's live updates are shared inside one process. |
| Restart policy | On failure |
| Auto updates | Off. Moving the image on its own would migrate the meta store without the backup step. |

Variables:

| Name | Value | Why |
|---|---|---|
| `ADMINIUM_SECRET` | `${{secret(64, "abcdef0123456789")}}` | Railway runs the function once, when someone deploys the template, and stores the result as an ordinary variable. 64 hex characters, the same shape as `openssl rand -hex 32`. Never change it afterwards: it derives the key that encrypts every stored DSN and API key. |
| `ADMINIUM_DATA_DIR` | `/data` | The volume. Meta store, files, installed apps and add-ons. |
| `PORT` | `4600` | Stated, so the generated domain and the image agree on one port. |
| `ADMINIUM_TRUST_PROXY` | `on` | Railway's edge ends TLS and forwards plain HTTP. Without this the session cookie is set without `Secure`. |
| `ADMINIUM_TRUSTED_PROXIES` | `loopback,uniquelocal,100.64.0.0/10` | **Railway only.** Railway does not publish where its edge connects from. Its forum points to the shared-address range `100.64.0.0/10`, which the default list (`loopback,uniquelocal`) does not include, so with the default `ADMINIUM_TRUST_PROXY=on` would have no effect. The service is reachable only through the edge and the project's private network, so trusting this range trusts nobody else. The live test checks it. |
| `RAILWAY_RUN_UID` | `0` | Railway mounts volumes owned by root, and the image runs as the unprivileged `node` user (uid 1000), which could not write to `/data` otherwise. This is Railway's documented fix. It runs the container as root. |
| `ADMINIUM_SOURCE_URL` | `${{Postgres.DATABASE_URL}}` | The database for the user's own data (an empty one, so a new user can create tables at once). Adminium connects it on the first boot, and the wizard skips the database step. `DATABASE_URL` points at `postgres.railway.internal`, the private network, so the traffic is not billed as egress. |

Do not set `DATABASE_URL` on the Adminium service. Adminium does not read it
and prints a warning when it is set.

## Service 2: `Postgres`

Add Railway's own **PostgreSQL** database from the template composer and keep
its default name, `Postgres`, because the reference above uses it. Its
variables and volume come with it. Do not give it a public TCP proxy.

This database is the user's data. Adminium's own state (the meta store) stays
in SQLite on the Adminium volume, where Adminium snapshots it before every
upgrade. Never point `ADMINIUM_META_URL` at this same database: the meta store
must not also be a source connection.

A user who does not want the database can delete the `Postgres` service and the
`ADMINIUM_SOURCE_URL` variable after deploying. The wizard then asks for a
database instead.

## Template details

| Field | Value |
|---|---|
| Name | Adminium |
| Short description | Free, open-source admin panel and back office for your database |
| Category | the closest one the composer offers (admin panel, CMS or database tools) |
| Icon | the square Adminium mark (`apps/desktop/resources/icons/icon-master.svg`) |
| Readme | the "After you deploy" page: https://docs.adminium.dev/self-hosting/after-deploy/railway/ |
| Demo/website | https://adminium.dev |

## What it costs a user

Railway's Trial plan (one-time $5 credit for up to 30 days, 1 GB RAM per
service, 0.5 GB volumes) is enough to try it. Running it needs the Hobby plan
($5 a month, including $5 of usage): Adminium needs 1 GB of memory, which is
about $10 a month of RAM on its own, plus Postgres and the volume. Outbound
SMTP is blocked below the Pro plan, so email needs Pro or an email provider's
HTTPS API (Adminium sends over SMTP only, so on Hobby it sends no email).

## The button

After publishing, Railway gives the template a code. The button is:

```markdown
[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/new/template/<code>?utm_medium=integration&utm_source=button&utm_campaign=adminium)
```

Add it to the README and the website only after the live test passes.
Railway pays a kickback of 15% of the usage of every deploy from a published
template, and 25% when the template's support queue is answered.
Joining the partner programme is an owner step after the business is
registered.
