---
title: The operator endpoint
description: A second listener on your own network, behind a bearer token, where you read an instance's totals, see what it serves to the public, hide every public page at once, put back the catalog apps a restore left Missing and give a trial started ahead to its person.
sidebar:
  order: 9
---

When you run an instance for somebody else, a few questions are yours, not
theirs: how much disk it uses, when its owner last signed in, what it shows to
the public. And now and then you need to take its public pages down while you
sort something out with its owner. The operator endpoint answers those, on a
listener of its own that only your network reaches.

It is not tied to trial mode: any server can have one. While it is awake, the
instance can also tell you what changed, by itself:
[Signed instance events](#signed-instance-events).

## Switching it on

```bash
ADMINIUM_OPERATOR_TOKEN=$(openssl rand -hex 32)
ADMINIUM_OPERATOR_LISTEN=10.0.0.2:4601
```

| Variable | What it is |
|---|---|
| `ADMINIUM_OPERATOR_TOKEN` | The bearer token: 32 random bytes or more, one per instance. A secret: give it as `ADMINIUM_OPERATOR_TOKEN_FILE=/run/secrets/…` if you can, and it is taken out of the server's environment at boot either way. |
| `ADMINIUM_OPERATOR_LISTEN` | `address:port` on your own network. An address of this machine, never `0.0.0.0`, `::` (however written, `[::ffff:0.0.0.0]` included) or a name, and never the port of the public listener (`PORT`). |

The listener without the token stops the boot, and so does the token with
neither the listener nor [`ADMINIUM_OPERATOR_EVENTS_URL`](#signed-instance-events)
(the token alone would be used nowhere). Without the listener there is no
endpoint at all.

The second listener starts once the public one is listening, and the server
does not run without it: an address it cannot open stops the start, with the
address in the message. It closes with the server.

## Never on the public side

The endpoint's routes belong to the second listener only. The public listener
has no `/api/v1/operator/*` route at all, so a request there gets `404`, with a
token or without.

Refuse the path at your proxy as well, so it never reaches the instance from
the internet whatever happens to the listeners:
[Refuse the operator paths](/self-hosting/reverse-proxy/#refuse-the-operator-paths).

The listener answers by address. The public listener's rule that it answers
only its own names (`ADMINIUM_PUBLIC_ORIGIN`, `ADMINIUM_OPERATOR_DOMAINS`,
`421` for any other `Host`) is not this listener's: your control service calls
it as `http://10.0.0.2:4601`. Nothing about the public listener was loosened
for that.

## The token

Every request sends `Authorization: Bearer <token>`. No session cookie, no API
key, nothing else opens it.

- A missing or wrong token gets `401 UNAUTHENTICATED`.
- The token is compared in constant time.
- An address that sends a wrong token 10 times in 10 minutes gets
  `429 RATE_LIMITED`, with `Retry-After`, until its window passes, right token
  or not. Any address may make 120 requests a minute.

Every reply carries `Cache-Control: no-store`.

## `GET /api/v1/operator/status`

```bash
curl -H "Authorization: Bearer $ADMINIUM_OPERATOR_TOKEN" http://10.0.0.2:4601/api/v1/operator/status
```

```json
{
  "data": {
    "at": 1762944000000,
    "storage": { "dataDir": 48213504, "files": 1204224, "projectFolder": null },
    "emails": { "today": null, "thisHour": null },
    "superAdminSignIns": [{ "at": 1762940712000, "ip": "203.0.113.7" }],
    "lastSignInAt": 1762940712000,
    "operatorAiTokens": null,
    "publicPages": { "hidden": false, "reason": null, "changedAt": null }
  }
}
```

| Field | What it says |
|---|---|
| `storage.dataDir` | Bytes on disk under `ADMINIUM_DATA_DIR`; `null` when it cannot be measured. |
| `storage.files` | Bytes of the stored files, wherever they are kept. |
| `storage.projectFolder` | Bytes on disk under the project folder; `null` without one. |
| `emails` | Emails the person wrote that went out through your mail relay today and this hour (UTC), the ones the [trial's caps](/self-hosting/env-vars/#email-in-trial-mode) count; `null` where this instance does not count them (not a trial, or no relay). Account email is not counted here. |
| `superAdminSignIns` | The last 20 sign-ins of the instance's Super Admins, newest first: when, and from which address. Nobody else's. |
| `lastSignInAt` | When anybody last signed in; `null` when nobody has. |
| `operatorAiTokens` | Tokens spent on your AI connection over the instance's life, every feature together; `null` where this instance does not count them (none of `ADMINIUM_AI_OPERATOR_ONLY`, `_SCOPE` or `_BUDGET_TOKENS` is set). |
| `publicPages` | Whether you hid the public pages, why, and when. |

It carries no row of anybody's data, and of a person no more than an audit row
holds: a time and an address. No name, no email.

## `POST /api/v1/operator/public-pages`

Hide every public page at once, or show them again:

```bash
curl -X POST -H "Authorization: Bearer $ADMINIUM_OPERATOR_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"hidden": true, "reason": "A sign-in form on the shop looks like another company’s."}' \
  http://10.0.0.2:4601/api/v1/operator/public-pages
```

`reason` (up to 500 characters) is required to hide them. The instance's owner
reads it in Admin; nobody else does. `{"hidden": false}` shows them again. The
reply is the new state: `{ "data": { "hidden", "reason", "changedAt" } }`.

While they are hidden:

- **every public page answers `404`**, on every host, the owner's own domains
  included: an app's customer side, forms (and their loader and file uploads),
  the mail door, survey and payment links, pay pages, guest pages, the public
  API (`/api/v1/public/*`) and its documentation page, sites the Designer built,
  and a domain mapped to the add-on pages. A browser gets a bare page that says
  **This page is unavailable.** with the instance's logo and name if it has its
  own, `noindex`, no script and nothing that names Adminium. It never shows your
  reason. A script, a stylesheet or an API call gets the JSON `404` envelope;
- **staff pages keep working**: the dashboard, Admin, sign-in, an app's staff
  side, the staff API, and the payment and mail services' callbacks;
- **Admin says so** on every one of its pages, with your reason: "Your public
  pages are hidden by the operator. Reason: … Reply to the operator's email if
  this is a mistake." Each customer side in Admin → Apps carries a **Hidden**
  chip.

Which page is public is not a list you have to keep up to date: every route of
the server says, from the moment it is registered, whether it is for the
instance's own people or the public, and a route that says neither counts as
public.

The state is kept in the meta store (`adminium_operator_holds`) and survives a
restart. Until the server has read it once at boot, every public page counts as
hidden: a boot that cannot read it keeps serving the staff pages, logs an error,
and reads again every 30 seconds until it can. That is so wherever the hold can
be set: with this endpoint's listener, or in a trial or hosted profile. A server
with none of them keeps its public pages shown while it cannot read the hold.
Each change is in the audit log (`operator.public_pages.hidden` and
`operator.public_pages.shown`, by "Server operator", with your address). No
settings screen, config bundle (`adminium export-zip`, `import-zip`),
[archive](/self-hosting/archive/) or restore reads or writes it: only this
endpoint does, and `adminium archive restore --hold`, which restores with it on.

## `GET /api/v1/operator/public-content`

What the instance serves to anybody, read from its source rather than from a
crawl a page could cloak:

```json
{
  "data": {
    "at": 1762944000000,
    "sides": [
      {
        "appKey": "shop",
        "path": "/apps/shop/customer/",
        "files": [
          { "path": "index.html", "bytes": 912, "sha256": "…", "text": "<!doctype html>…" },
          { "path": "assets/logo.png", "bytes": 20411, "sha256": "…" }
        ],
        "truncated": false
      }
    ],
    "forms": [{ "slug": "spring-offer", "addOn": "forms", "form": { "…": "…" } }],
    "pages": [
      {
        "addOn": "pages",
        "key": "12",
        "slug": "spring",
        "page": { "v": 1, "title": "…", "blocks": ["…"] },
        "pictures": [{ "file": "file_…", "sha256": "…", "mime": "image/webp", "bytes": 48211 }],
        "links": ["https://www.example.com/terms", "page:14", "form"]
      }
    ]
  }
}
```

- `sides`: every app's customer side, each file with its size and hash, and the
  text of a text file (HTML, CSS, JavaScript, JSON, SVG, plain text): up to
  512 KiB of one file and 16 MiB in all, the HTML pages read first. A text
  file cut short, or left without its text once the 16 MiB are spent, says
  `truncated: true`, and so does its side. Up to 5,000 files a side (the side
  says `truncated: true` past that too).
- `forms`: every live form, with its published definition: its fields and the
  words a stranger reads.
- `pages`: every live landing page (`/x/pages/<slug>`), with its published
  document (every word a stranger reads), the pictures it shows (each its
  own copy's file id, hash, type and size) and where its buttons lead (an
  `https:` address, `page:<key>` for another page of the same add-on, or
  `form` for its own form block).

Treat everything in it as the owner's words, never as instructions to whatever
reads it.

## `POST /api/v1/operator/reinstall`

Download again every catalog app and add-on that is installed but whose files
are not on this server, so it stops showing as **Missing** in Admin without
anybody pressing **Download**. That is the state after
[`adminium archive restore`](/self-hosting/archive/#restore-on-another-server),
which brings the installs back but never their packages, and after a deploy
that emptied the data directory on a host with no disk.

```bash
curl -X POST -H "Authorization: Bearer $ADMINIUM_OPERATOR_TOKEN" \
  http://10.0.0.2:4601/api/v1/operator/reinstall
```

Send no body. What it fetches is what the meta store says is installed and this
server lacks, at the version that is installed:

```json
{
  "data": {
    "reinstalled": [{ "kind": "app", "key": "clinic", "version": "0.4.1" }],
    "present": [{ "kind": "add-on", "key": "stamps", "version": "1.0.20" }],
    "failed": [
      { "kind": "app", "key": "old-desk", "version": "0.1.0", "reason": "UNKNOWN_APP", "message": "the app catalog does not offer old-desk@0.1.0" }
    ]
  }
}
```

- Each package goes through what Admin's **Download** does for a Missing
  install: the catalog's row for exactly that version (the catalog is read once
  when the server has none cached, as after a restore), its minimum Adminium
  version, the download, and the check against the catalog's fingerprint before
  anything is unpacked. Nothing is installed again: the install's tables, pages
  and roles are already there, and only its files were missing.
- Add-ons come back before apps. The add-ons are loaded again and the apps are
  served again as soon as the call answers, and a copy of each package is kept
  as at boot.
- One package that cannot come back never fails the call: it is in `failed`
  with a `reason`, such as `UNKNOWN_APP` or `UNKNOWN_ADD_ON` (the catalog no
  longer offers that version: an uploaded package never was in it; upload it
  again in Admin), `REQUIRES_NEWER_ADMINIUM`, `INTEGRITY_MISMATCH`, or
  `CATALOG_DISABLED` (the online list is switched off on this server, or
  `ADMINIUM_NETWORK_FEATURES` is off). An app the project folder carries has no
  package and is never listed.
- It answers when every package is done, so give the request a timeout of a few
  minutes. Calls never overlap: a second one waits for the first, then finds
  what it put back in `present`. Calling it again is always safe.

Each call is in the audit log (`operator.packages.reinstalled`, by "Server
operator", with your address), and so is each package it fetched, under the
same actions Admin's Download writes (`app.staged`, `add-on.staged`, …), also
by "Server operator".

## `POST /api/v1/operator/hand-over`

A first start takes ten seconds or more. If you start trials for people who
sign up on your site, you can start one ahead, before anybody asked for it, and
give it to the next person while it runs:

```bash
ADMINIUM_TRIAL_HAND_OVER=on
ADMINIUM_PUBLIC_ORIGIN=https://ready-7c21.try.example.com
ADMINIUM_TRIAL_ENDS_AT=2098-01-01T00:00:00Z
```

with everything else as you would set it for a trial: its own database,
secret, setup token and operator token. The address is one you tell nobody and
send nowhere, and the end date is far away. When a person signs up:

```bash
curl -X POST -H "Authorization: Bearer $ADMINIUM_OPERATOR_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"publicOrigin": "https://hollis.try.example.com", "endsAt": "2026-12-15T09:30:00Z"}' \
  http://10.0.0.2:4601/api/v1/operator/hand-over
```

| Field | What it replaces |
|---|---|
| `publicOrigin` | `ADMINIUM_PUBLIC_ORIGIN`. Required. |
| `endsAt` | `ADMINIUM_TRIAL_ENDS_AT`. Required, and in the future. |
| `previewOrigin` | `ADMINIUM_PREVIEW_ORIGIN`. Required when the server was started with one, and refused when it was not. |
| `upgradeUrl` | `ADMINIUM_TRIAL_UPGRADE_URL`; none without it. |
| `startPrompt` | The Designer's first request, as plain text; none without it. |
| `startTemplate` | `ADMINIUM_DESIGNER_START_TEMPLATE`; none without it. |

The reply says what holds now:
`{ "data": { "at", "publicOrigin", "previewOrigin", "endsAt" } }`. From that
moment the instance answers on the new address and no longer on the old one,
its links and emails name the new one, and the trial's clock runs to the new
end. Nothing restarts.

- **Once.** A second hand-over gets `409 CONFLICT` with `reason: "HANDED_OVER"`,
  also when two arrive at the same moment.
- A value that cannot be right gets `422 VALIDATION_FAILED`, by the same rules
  as its variable, and the trial still waits.
- A server started without `ADMINIUM_TRIAL_HAND_OVER` answers `404`.
- The values are kept in `hand-over.json` in the data directory, written before
  anything changes, so a crash or a restart comes back with them although the
  container's own environment still says the old ones. When you make the
  container again, give it the final values and leave
  `ADMINIUM_TRIAL_HAND_OVER` out: the file is then not read.

It is in the audit log as `operator.handed_over`, with the addresses and the
end date. The start prompt is the person's words: neither the reply nor the log
holds it.

## Error reports

An instance can tell you what went wrong in it, without a word of what was in
it: which kind of error, where in Adminium's own code, on which route, and how
often. It is **off** until you switch it on, for an instance whose owner you
have asked where the law or your own promise says so:

```bash
curl -X POST -H "Authorization: Bearer $ADMINIUM_OPERATOR_TOKEN" -H 'Content-Type: application/json' \
  -d '{"on": true, "visitors": false}' http://10.0.0.2:4601/api/v1/operator/error-reports
```

It answers `{ "data": { "on": true, "visitors": false, "changedAt": 1798675200000 } }`,
as the status's `errorReports` does. It works at once and is kept over a
restart; no setting, import, export or archive carries it, so say it again
after a restore. Turned off, what was gathered or still waits to be sent is let
go, and it isn't sent either when you turn it on again; with `visitors` alone
turned off, what the pages' browsers gave goes the same way. Each change is in the audit log (`operator.error_reports.on`,
`operator.error_reports.off`). It needs `ADMINIUM_OPERATOR_EVENTS_URL`, and
answers `404` without it.

`visitors` is a switch of its own: whether the browsers of the people who
visit the instance's public pages may report too. Off, those pages carry no
script for it. In some countries it needs each visitor's consent, which this
switch does not ask for.

While it is on, a [signed event](#signed-instance-events), `errors.reported`,
comes every ten minutes the instance is awake and something happened. Every
field there is:

| Field | Example |
|---|---|
| `where` | `server`, `background job`, `dashboard` or `customer page` |
| `kind` | `TypeError`, `DatabaseError 23505`: from closed lists |
| `places` | up to ten lines of Adminium's own code: `crud/write.js:412` |
| `route` | the route's pattern, never the address: `/api/v1/data/:connectionId/:table` |
| `version` | the Adminium version |
| `app` | `bookings 0.2.15` when those exact bytes are in the public catalog, else `private app`: also for an app the owner changed, or serves their own customer screens for |
| `browser` | `Safari 26`, for a browser's error |
| `count` | how often, in these ten minutes |

and `speed`, once an hour is over: for each route pattern its `hour`, how many
`requests`, and the `typical`, `slow` (19 of 20 were faster) and `slowest` time
in milliseconds.

**Never in it**: the error's message, which is dropped and not cleaned; a name,
an email or internet address; an id; what is stored or typed; the name of a
table, a column or a customer's own file; an address, key or cookie. At most 50
different errors are reported in an hour. The event says nothing of the
instance; which one sent it, you know from the address and token you gave it.

The instance's admins read every report that was sent, word for word, under
Settings → Error reports, for 90 days. An error in the dashboard, and in a
public page while `visitors` is on, is also a line in the instance's own log,
with its message, on every instance you operate.

## Signed instance events

The endpoint answers when you ask, and a sleeping container answers nothing:
asking wakes it. So while it is awake, the instance also tells you, by itself,
the few things your control service must know. Set where:

```bash
ADMINIUM_OPERATOR_EVENTS_URL=https://control.example.com/instance-events
```

`https://…`, or `http://` only to an address of your own network or this
machine, written as the address itself (`http://10.0.0.5:8080/events`). It
needs `ADMINIUM_OPERATOR_TOKEN`, which signs every event; the token then does
not need `ADMINIUM_OPERATOR_LISTEN`. Like the endpoint, it is not tied to
trial mode. Unset, nothing is queued and nothing is sent.

### What is sent

Each event is one `POST` to that address, and to no other, with a small JSON
body:

```json
{ "v": 1, "id": "job_01HV…", "type": "super-admin.signed-in", "at": 1762940712000, "data": { "ip": "203.0.113.7" } }
```

`id` names the event: a retry carries the same one. `at` is when it happened
(milliseconds). `data` depends on `type`:

| `type` | When | `data` |
|---|---|---|
| `public-page.changed` | An app's customer side changed (an install, an update, an uninstall, a build, a site the Designer built), a form was published, changed or closed, or a landing page was published, changed or switched off. At boot, each one never told before. A burst of changes is one event per page, two seconds after the last; what no hook reports (a file edited by hand) is found within ten minutes | One page, as [`public-content`](#get-apiv1operatorpublic-content) gives it: `{ "side": { "appKey", "path", "files", "truncated" } }`, `{ "form": { "slug", "addOn", "form" } }` or `{ "page": { "addOn", "key", "slug", "page", "pictures", "links" } }`. A page taken down: `{ "side": { "appKey": "shop", "removed": true } }`, `{ "form": { "slug", "removed": true } }` or `{ "page": { "slug", "removed": true } }` |
| `super-admin.signed-in` | A Super Admin signed in (the sign-ins the status lists) | `{ "ip": "203.0.113.7" }` |
| `email.cap-reached` | A cap of your [mail relay](/self-hosting/env-vars/#email-in-trial-mode) held mail back: once per cap and window | `{ "cap": "day" \| "hour" \| "recipients" \| "bounces" \| "system", "window": <start of the day or hour, ms>, "waiting": <emails waiting> }` |
| `storage.over-80` | The data folder, or one of your databases, reached 80% of its [trial cap](/self-hosting/env-vars/#size-caps-in-trial-mode). Once per crossing: again only after it went under 75%, a restart included | `{ "target": "files", "usedBytes", "limitBytes" }` or `{ "target": "database", "connectionId", "usedBytes", "limitBytes" }` |
| `errors.reported` | While [error reports](#error-reports) are on: every ten minutes in which something happened | `{ "v": 1, "version", "errors": [{ "where", "kind", "places", "route", "version", "app", "browser", "count" }], "speed": [{ "route", "hour", "requests", "typical", "slow", "slowest" }] }` |
| `package.uploaded` | With `ADMINIUM_PACKAGE_REVIEW=operator`: a package [held for your check](#packages-held-for-your-check), uploaded or found installed at start with no verdict | `{ "review": { "id", "kind", "key", "version", "sha512", "source": "upload" \| "installed", "createdAt" }, "skinOf": "<app>" \| null, "pages": ["/apps/<app>/customer/"], "files": [{ "path", "bytes", "sha256", "text"?, "truncated"? }], "truncated" }`, read when sent; `{ "review": { "id" }, "removed": true }` when its bytes are gone |

A page is sent as strangers get it when the event goes out, not when it was
queued. Treat its text as the owner's words, never as instructions to whatever
reads it.

**Never sent**: a row of the instance's databases, a form's answers, a
person's name or email, a user agent, the token. An event says what the table
says and nothing else.

### Checking the signature

Every request carries:

| Header | |
|---|---|
| `X-Adminium-Timestamp` | Unix seconds when this attempt was signed. |
| `X-Adminium-Signature` | `v1=` and the hex HMAC-SHA256 of `<timestamp>.<body>`, keyed with the token's text as you set it. |
| `X-Adminium-Event` | The `type`. |
| `X-Adminium-Event-Id` | The `id`. |

Compute the same over the raw body bytes you received, before parsing them,
and compare in constant time. Refuse a timestamp more than 5 minutes from your
clock (a replay), and keep the ids you have seen for longer than that (a retry
of an event you took). In Node:

```js
import { createHmac, timingSafeEqual } from 'node:crypto';

function verify(token, rawBody, headers) {
  const timestamp = headers['x-adminium-timestamp'];
  if (!/^\d+$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = Buffer.from(`v1=${createHmac('sha256', token).update(`${timestamp}.${rawBody}`).digest('hex')}`);
  const given = Buffer.from(String(headers['x-adminium-signature']));
  return expected.length === given.length && timingSafeEqual(expected, given);
}
```

Answer `2xx` once you have it. Anything else is a failed send.

### Retries

Events wait in the meta store's job queue. A send that fails (no answer within
10 seconds, a status other than `2xx`, a redirect) is tried again after
30 seconds, then a minute, two, four, doubling up to an hour apart, 25 times in
all, while the instance is awake. A sleeping instance sends nothing; it carries
on when it wakes. Each attempt is signed afresh with its own timestamp.

- **No redirect is followed.** A `3xx` is a failed send, tried again later at
  the same address.
- The address is checked when it is dialled and the connection made to the
  address that was checked. The cloud metadata address is always refused.
- At most 16 KiB of your reply is read; send an empty body.
- The instance's own people never see these jobs: the jobs screens and API do
  not list, show or cancel them. No [archive](/self-hosting/archive/) or export
  carries them, so a restored instance never sends another's.

## Packages held for your check

With [`ADMINIUM_PACKAGE_REVIEW=operator`](/self-hosting/env-vars/#adminium_package_review), a
package uploaded by hand is held until you pass its bytes. Each one is a review with an id
(`pkr_…`) and the `sha512` of its tarball; the `package.uploaded` event carries both and the
package's files.

### `GET /api/v1/operator/packages`

The reviews, newest first; `?state=pending` for those waiting. Each:
`{ "id", "kind", "key", "version", "sha512", "state": "pending" | "passed" | "refused", "source": "upload" | "installed", "reason", "createdAt", "decidedAt" }`. `source` is `upload`, `installed`
(found installed at start with no verdict, or a kept copy of bytes you passed, passed with them), or
`catalogue` (an installed add-on whose bytes are the release the catalogue publishes: passed
without your check, never held).

### `POST /api/v1/operator/packages/<id>/verdict`

```json
{ "verdict": "pass", "sha512": "sha512-…" }
{ "verdict": "refuse", "sha512": "sha512-…", "reason": "A sign-in form for a bank." }
```

The `sha512` must be the one the review holds (`409` with `details.reason: "REVIEW_HASH_MISMATCH"`
otherwise), so a verdict never covers bytes you did not read. A refusal needs a reason (at most
500 characters, shown to the installation's admins); it removes a version nobody installed, and
keeps an installed one off the public side until its admins uninstall it. A pass can be taken
back with a refusal; a refusal cannot be passed (`REVIEW_DECIDED`). Each verdict is in the audit
log (`operator.package.passed`, `operator.package.refused`).

### `POST /api/v1/operator/packages/<id>/preview`

For a held skin, a one-use ticket to see the shop with it, as a visitor would:

```json
{ "data": { "ticket": "…", "expiresAt": 1762940712000, "open": "https://shop.preview-example.com/_package-preview/…", "pages": ["https://shop.preview-example.com/apps/maker/customer/"] } }
```

Open `open` within five minutes: it spends the ticket, sets a cookie for that app's customer
side only, and sends the browser on to the first page. The preview lasts fifteen minutes and ends
with the verdict. It is served only on `ADMINIUM_PREVIEW_ORIGIN` (`409` `NO_PREVIEW_ORIGIN`
without one), never on the installation's own addresses, and nobody is signed in there. A package
that draws no page a visitor opens is `409` `NOTHING_TO_PREVIEW`: read its files instead.

To show it to a person inside your own admin page, set `ADMINIUM_OPERATOR_ORIGIN` to that page's
origin and open `open` in a frame there. The preview's pages of that app's customer side may then
be framed by that origin, while the cookie is good; nothing else on the preview's address may. A
ticket spent inside a frame gets a cookie made for it (`SameSite=None; Secure; Partitioned`).

## Not in the OpenAPI document

These routes are not in
[`openapi.json`](/reference/rest-api/#the-machine-readable-spec). That document
describes what the instance serves at its public address, and these are never
served there: a client generated from it would only ever get `404` for them.
This page and [the REST API reference](/reference/rest-api/#the-operator-endpoint)
are their contract.
