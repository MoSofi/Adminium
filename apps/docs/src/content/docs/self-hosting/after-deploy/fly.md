---
title: After you deploy on Fly.io
description: Update, back up, send email from, and put a domain on Adminium deployed with deploy/fly.toml.
---

`deploy/fly.toml` runs one Machine with 1 GB of memory and one volume,
`adminium_data`, at `/data`, for Adminium's own state, files and installed
apps. It brings no database for your data: connect the one you have in the
first-run wizard.

:::caution[Status]
This page follows Fly.io's documentation of November 2026. `fly.toml` has not
yet been deployed from a live Fly.io account.
:::

## Keep your secret

You set `ADMINIUM_SECRET` with `fly secrets set` before the first deploy. Fly
never shows a secret's value again (`fly secrets list` shows only a digest), so
the copy you made then is the only one. Never change it.

Keep one Machine. A volume belongs to one Machine in one region; a second
Machine would get an empty volume of its own.

## Update

```bash
fly volumes list                                  # the volume's id
fly volumes snapshots create <volume-id>          # back up first
fly deploy --image ghcr.io/mosofi/adminium:0.3.49
```

Then change `[build] image` in your `fly.toml` to the same version, or the
next `fly deploy` goes back to the old one. Never `latest`.

## Back up

Fly snapshots each volume once a day and keeps the snapshots for 5 days. Keep
them longer with `fly volumes update <volume-id> --snapshot-retention 14` (1 to
60 days). To restore, make a new volume from a snapshot:

```bash
fly volumes snapshots list <volume-id>
fly volumes create adminium_data --snapshot-id <snapshot-id> --region <region>
```

then destroy the old volume so the Machine mounts the new one. Adminium also
keeps its own snapshot of the meta store in `/data/backups` before every
upgrade.

## Email

Fly does not block outbound SMTP. Fly's addresses have no reverse DNS, so send
through a provider rather than directly: set it in
**Studio → Settings → Email** with port 465 or 587.

## A domain of your own

```bash
fly certs add admin.example.com
fly ips list            # the addresses for A and AAAA records
fly certs check admin.example.com
```

Point the domain at the app (A and AAAA records, or a CNAME to
`<app>.fly.dev` for a subdomain), wait for `fly certs check` to report the
certificate, then change **Address in email links** in
**Studio → Settings → Email** to `https://admin.example.com`.

## AI keys

In **Settings → AI**, or as secrets:

```bash
fly secrets set ADMINIUM_AI_ANTHROPIC_API_KEY=sk-ant-... ADMINIUM_AI_MODEL=anthropic/claude-sonnet-5-5
```

Setting secrets restarts the Machine.

## Costs

A shared-CPU Machine with 1 GB is about $6.70 a month; the volume is $0.15 per
GB a month, and snapshots past the first 10 GB $0.08 per GB a month.
