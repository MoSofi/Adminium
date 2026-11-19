---
title: After you deploy on Railway
description: Update, back up, send email from, and put a domain on Adminium deployed from the Railway template.
---

The template made two services in one Railway project: **adminium**, with a
volume at `/data` that holds Adminium's own state, files and installed apps,
and **Postgres**, the database for your data, connected on the first boot.

:::caution[Status]
This page follows Railway's documentation of November 2026. The template has
not yet been deployed from a live Railway account.
:::

## Keep your secret

Open **adminium → Variables** and copy `ADMINIUM_SECRET` somewhere safe. Never
change it, and leave these alone too:

| Variable | Why it is there |
|---|---|
| `RAILWAY_RUN_UID=0` | Railway's volumes belong to root, so the container runs as root to write to `/data`. |
| `ADMINIUM_TRUST_PROXY=on` and `ADMINIUM_TRUSTED_PROXIES` | Railway's edge ends HTTPS. Without these the sign-in cookie loses its `Secure` flag. |
| `ADMINIUM_SOURCE_URL` | Your Postgres. Read once, on the first boot. |

Keep the service at **one replica**. Railway does not allow more on a service
with a volume.

## Update

1. Back up both volumes ([below](#back-up)).
2. Open **adminium → Settings → Source** and change the image tag to the new
   exact version, for example `ghcr.io/mosofi/adminium:0.3.49`. Never `latest`.
3. Deploy. A service with a volume is down for a short moment while the old
   container stops and the new one starts. The deploy log shows the migrations.

Leave Railway's **Auto updates** off for this service: it would move the image
without step 1.

## Back up

Railway backs up volumes, not services. Open each volume (Adminium's and
Postgres's) and use **Backups**: **Back up now** before an update, and a daily
or weekly schedule. A restore makes a new volume from the backup in the same
project. Which plans include volume backups is not stated in Railway's
documentation; check yours. Adminium also keeps its own snapshot of the meta
store in `/data/backups` before every upgrade.

A backup of the Adminium volume is only readable with `ADMINIUM_SECRET`.

## Email

Railway blocks outbound SMTP on the Trial, Free and Hobby plans; it is allowed
on **Pro**. Adminium sends email only over SMTP, so below Pro it sends none:
password resets and invitations do not arrive, and you hand out sign-in
details yourself. On Pro, set your provider in **Studio → Settings → Email**
with port 465 or 587.

## A domain of your own

1. Open **adminium → Settings → Networking → Custom Domain** and enter it.
2. Add **both** DNS records Railway shows: the CNAME and the TXT record. The
   domain answers 404 until both are there.
3. Railway issues the certificate itself, within about an hour.
4. In **Studio → Settings → Email**, change **Address in email links** to
   `https://` and your domain. It still holds the Railway address you first
   signed in on, and password-reset links use it.

## AI keys

In **Settings → AI**, or as variables on the adminium service, for example
`ADMINIUM_AI_ANTHROPIC_API_KEY` with `ADMINIUM_AI_MODEL=anthropic/claude-sonnet-5-5`.
Saving variables redeploys the service.

## Your data

Your tables live in the **Postgres** service. Connect other tools to it with
its public URL (**Postgres → Variables → `DATABASE_PUBLIC_URL`**, billed as
egress). To use a database you already have instead, add it in Studio; you can
then delete the Postgres service, after moving anything you keep.

## Costs

Adminium needs 1 GB of memory, about $10 a month of RAM on Railway's usage
pricing, plus Postgres and the volume. The Trial plan (one-time $5 credit) is
enough to try it; keep it running on Hobby or Pro.
