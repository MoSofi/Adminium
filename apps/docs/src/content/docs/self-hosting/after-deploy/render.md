---
title: After you deploy on Render
description: Update, back up, send email from, and put a domain on Adminium deployed from the Render Blueprint.
---

The Blueprint (`deploy/render.yaml`) made a web service, **adminium**, with a
1 GB disk at `/data` for Adminium's own state, files and installed apps, and a
Render Postgres, **adminium-postgres**, for your data, connected on the first boot.

:::caution[Status]
This page follows Render's documentation of November 2026. The Blueprint has
not yet been deployed from a live Render account.
:::

## Keep your secret

Render generated `ADMINIUM_SECRET` once. Open **adminium → Environment**,
copy it somewhere safe, and never change it. Keep the service at one
instance: Render does not scale a service with a disk.

## Update

1. Take a disk snapshot ([below](#back-up)).
2. Change the image to the new exact version, for example
   `ghcr.io/mosofi/adminium:0.3.49`, never `latest`. Where depends on how the
   service is managed:
   - **From a Blueprint in your own repository:** edit `image.url` in its
     `render.yaml` and push. Render syncs the Blueprint.
   - **Otherwise:** **adminium → Settings → Image URL**, then **Manual Deploy**.
3. A service with a disk has no zero-downtime deploys: the old instance stops
   before the new one starts, so expect a short gap. The deploy log shows the
   migrations.

## Back up

Render snapshots the disk every 24 hours and keeps each snapshot for 7 days.
**adminium → Disks** lists them; a restore puts the whole disk back as it was
then. Adminium also keeps its own snapshot of the meta store in
`/data/backups` before every upgrade. Your Postgres has its own backups,
which depend on its plan: see
[Render's Postgres backups](https://render.com/docs/postgresql-backups).

The disk is only readable with `ADMINIUM_SECRET`.

## Email

The Blueprint uses a paid instance, where outbound SMTP is open: set your
provider in **Studio → Settings → Email** with port 465 or 587. (Render's free
instances block those ports, but they also cannot have a disk, so Adminium does
not run on them.)

## A domain of your own

1. **adminium → Settings → Custom Domains → Add**.
2. For a subdomain, add a CNAME to your service's `onrender.com` address. For
   the bare domain, an ALIAS/ANAME record to it, or an A record to
   `216.24.57.1`, and remove any AAAA records.
3. Render issues the certificate itself.
4. In **Studio → Settings → Email**, change **Address in email links** to
   `https://` and your domain. It still holds the `onrender.com` address you
   first signed in on.

## AI keys

In **Settings → AI**, or as environment variables on the adminium service, for
example `ADMINIUM_AI_ANTHROPIC_API_KEY` with
`ADMINIUM_AI_MODEL=anthropic/claude-sonnet-5-5`. Saving them redeploys.

## Your data

Your tables live in **adminium-postgres**. It accepts connections only from inside
Render (`ipAllowList: []`); to reach it from a desktop tool, allow your own
address in the database's inbound IP rules. To use a database you already have instead,
add it in Studio.

## Costs

The web service is on Render's `standard` plan (2 GB, $25 a month): Render
has no 1 GB plan, and the 512 MB `starter` is too small for Adminium. The disk
is $0.25 per GB a month and the Postgres `basic-256mb` is $6 a month.
