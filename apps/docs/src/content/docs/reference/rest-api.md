---
title: REST API
description: The /api/v1 REST API — authentication, the error envelope, and the route groups.
---

Adminium exposes a REST API at `/api/v1`. The dashboard is built on it: there is
no private API the UI uses and you cannot.

## Versioning

`/api/v1` is **additive-only**. New fields and new routes may appear; existing
ones do not change shape or disappear. A breaking change would ship as
`/api/v2`, side by side.

## Authentication

Two mechanisms:

| | Used by | Sends |
|---|---|---|
| **Session cookie** | The dashboard | `adminium_session` — httpOnly, signed, `SameSite=Lax` |
| **API key** | Your scripts and integrations | `Authorization: Bearer <key>` |

API keys are scoped and revocable. A key acts with one role's permissions; mint one
with `POST /api/v1/api-keys` from a signed-in session, as
[Endpoints and keys](/guides/public-api/endpoints-and-keys/#keys-for-your-own-scripts)
shows. Issue one per integration, never share one between two, and revoke on rotation.

These are not the keys your pages use: a browser or server key for the public API
(`adm_pub_…`, `adm_srv_…`) calls only `/api/v1/public/*`, and only what it was granted.

```bash
curl -H "Authorization: Bearer $ADMINIUM_API_KEY" \
  https://admin.example.com/api/v1/system/info
```

Every request is authorized against the caller's role. An API key cannot do what
its role cannot do — the RBAC check is the same one the UI goes through.

## Health

```
GET /api/v1/healthz
```

Returns JSON with `ok`. **Check the body, not just the status code** — bare
`/healthz` has no route and is answered by the SPA history fallback with a 200,
so a probe there reports healthy even when the meta store is unreachable.

```
GET /api/v1/readyz
```

Readiness, as opposed to `/healthz`'s liveness: can this process serve a real
request right now? It reports per-dependency verdicts — most importantly
whether the meta store is reachable, and whether the boot has finished adding
the apps and add-ons that come with Adminium (`checks.packages`) — and answers
`503` while either is not. Point
load-balancer and orchestrator readiness gates here, not at `/healthz`. (The
Docker image's own `HEALTHCHECK` deliberately probes `/api/v1/healthz` instead:
restarting the container cannot reconnect a dead meta database, so a database
blip must not become a crash-loop.)

```
GET /api/v1/system/info
```

Version and instance information.

The two health routes answer on every host. When the operator gives the
instance its addresses (`ADMINIUM_PUBLIC_ORIGIN`, `ADMINIUM_OPERATOR_DOMAINS`),
every other request to another `Host` is answered `421` before any route, so
probe a container by its address only at `/api/v1/healthz` or
`/api/v1/readyz` ([Your addresses for the instance](/self-hosting/env-vars/#your-addresses-for-the-instance)).

## Dates in rows

A `date` column is a calendar day, and every reply spells it as its text, `"2026-08-14"`, on
every engine. It is never an instant: read it as that day (split the text, or format it at UTC),
because `new Date("2026-08-14")` is midnight UTC, which is the day before west of Greenwich.
Before 0.3.4 a Postgres or MySQL date came back as the server's local midnight as an instant
(`"2026-08-13T22:00:00.000Z"` on a server in Berlin). A `timestamptz` or `timestamp` column is
unchanged.

## The machine-readable spec

The full contract is published as OpenAPI 3.1, generated from the route tree
itself — every `/api/v1` route declares a Zod schema and the server refuses to
boot without one, so the spec is derived from the code that enforces it rather
than written alongside it. CI fails when the two disagree.

```
https://docs.adminium.dev/openapi.json
```

Point a client generator, Postman, Insomnia, or an editor's OpenAPI extension at
it. Request and response shapes, query parameters, enums and status codes are
all in there; the sections below are the map, not the territory.

## Route groups

Forty-eight namespaces. Counts are operations, not paths.

<!-- BEGIN GENERATED: groups -->

| Group | Ops | |
|---|---:|---|
| `/api/v1/about/*` | 2 | Build version, edition, and the update check |
| `/api/v1/add-ons/*` | 51 | Installed add-ons — list what a host should mount, preview what installing would do, install from a verified package, enable or disable per host, and uninstall |
| `/api/v1/ai/*` | 6 | Adminium Studio for an add-on’s page, where the operator switched it on: its presets for the apps installed, the account’s credits, a run on a record and the person’s pictures (only the columns a preset reads leave the server; the pictures and files it makes are kept as the person’s own files) and a long job’s state; and words and pictures made with the install’s own AI (a reply or a JSON object that fits a schema, on the person’s daily allowance; pictures on the Designer’s day, kept as the person’s own files). Each route needs ai.make, as a signed-in person |
| `/api/v1/analytics/*` | 21 | What strangers saw, for staff who hold the analytics grant: each day’s counts, top things, where visitors came from, about how many different visitors each day had and the months kept forever; what is counted about them (read by that grant, changed under the privacy grant with a typed sentence per lowering); deleting one place’s history; and what one signed-in customer looked at, under the privacy people grant |
| `/api/v1/api-docs` | 1 | The public API catalogue behind /api-docs — what live keys can call; 404 while the page is off |
| `/api/v1/api-keys/*` | 3 | Issue, list and revoke API keys |
| `/api/v1/apps/*` | 91 | Micro-SaaS apps installed into this instance — upload a built bundle or download one from the opt-in online catalog, browse what is staged or offered, plan its tables against a connection, install (with the public access it asks for, unless declined), update (giving what a new version adds to its public access only when allowed, and taking back what it drops), rename an older install’s tables to the app’s prefix, change one app’s settings, switch it off and on, set its domains and instances, add and remove its sample data, discard a staged version, uninstall, and upload, review and install a workspace file (several apps in one), finishing a stopped one with Install the rest, and make an own copy of an app or of its customer screens, with the build that serves them |
| `/api/v1/assistant/*` | 13 | The page assistant — open a session on a page, ask it something, read what the turn came back with, and act on the draft it proposed. Every route needs the assistant permission; saving what it drafts additionally needs the same permission the page’s own save needs. The assistant reads; nothing it does writes a record on its own. |
| `/api/v1/audit/*` | 2 | The audit log — list and read single entries |
| `/api/v1/auth/*` | 13 | Login, logout, session listing, 2FA enrolment, password change and reset |
| `/api/v1/automation-runs/*` | 3 | Every execution of a rule — the last seven days, the three status filters, one run’s full step-by-step trace, and today’s counters |
| `/api/v1/automations/*` | 9 | Automation rules — the trigger, the steps and the branches between them; the tables, columns, templates and roles a rule can name; the 30-day counters the cards show; and a dry run that walks the flow without executing anything |
| `/api/v1/books/*` | 32 | What goes to the business’s bookkeeping service: the one company it goes to, which account and tax code each line is matched to, the owner’s switches and answers, and every entry that waits, was sent or needs a person. It needs the books permissions, and an API key acts for nobody here |
| `/api/v1/bootstrap` | 1 | Everything the dashboard needs on first paint, in one call |
| `/api/v1/branding/*` | 4 | Instance name, colours and logo (read is public; writes are admin) |
| `/api/v1/calendar-feed/*` | 2 | A person’s private calendar link on a booking table: whether you may renew it, the link itself for its own person only, and a new link that ends the old one. Each route asks your reach on that person’s row |
| `/api/v1/calendar-sync/*` | 6 | A person’s connected calendar as the desk uses it: its state, the calendars read, busy times with no words, "Sync now", and clashes with a booking and keeping them. Each route asks the person’s reach on the row, and an API key acts for nobody here |
| `/api/v1/chat/*` | 23 | A website chat, for staff: whether its automatic answers can call an AI service and a question tried on them; the visitor on the page or gone; taking, replying (also mailed to a visitor who left an address and the page), closing and reopening a conversation; an enquiry made from it under the person’s own create; a reply drafted by Milo; everything its settings page shows; and the breaker’s pause on new chats |
| `/api/v1/connect/*` | 3 | Connect Supabase: the one-time hand-off from an operator's connect service (ADMINIUM_SUPABASE_CONNECT_URL). Start, the return with its one-time code, and the password for an existing project |
| `/api/v1/connected-accounts/*` | 4 | A person’s own outside account on a row of an app (a team member’s calendar): its state, connecting it, a one-time link sent to the address on the row or copied, and ending the connection. Each route asks the person’s reach on that row and the app’s named action, and an API key acts for nobody here |
| `/api/v1/connections/*` | 30 | Databases Adminium is pointed at — CRUD, connection test, introspection, schema snapshots, diffs, overrides, and generation |
| `/api/v1/consent/*` | 7 | Consent and the do-not-email list — the list itself (search, add, remove), and a record's consent: its standing per purpose, its history, recording a yes, "Replied" and "They said no" |
| `/api/v1/data/*` | 33 | Rows in your database — list, read, create, update, delete, bulk write, undo, and inbound references |
| `/api/v1/designer/*` | 2 | Adminium Designer on a server people reach — whether it is allowed and switched on, and the switch itself (a Super Admin, with their password). The Designer’s own routes exist only while the server runs it |
| `/api/v1/desk/*` | 34 | A support desk’s reads on an app’s ticket table: the open tickets you reach, banded and ordered by the server’s clock with each view’s count, and the desk’s figures over a period for a holder of its reports right. A table that is not a desk, or one you may not read, is not there. `requests` is the desk’s trusted door: another service opens a request there with a key whose role holds the desk’s `intake` right alone, for a person it signed in or for a guest who confirms by email |
| `/api/v1/documents/*` | 14 | Documents drawn from your own records — the register of what was issued, the bytes behind each one, and the mappings that say which columns make which document. A document keeps a frozen copy of what it was drawn from, so editing or deleting the source row never changes an invoice somebody already has. Reading one needs read access to every table its mapping uses; a caller without all of them is told the document exists and not what is in it. |
| `/api/v1/email/*` | 9 | The marketing mail settings — each sender’s DKIM key and DNS checks, where replies go, and the addresses a mail service calls to report bounces and spam (no reply ever carries a key or a secret) |
| `/api/v1/email-audience/*` | 8 | A campaign to the people of a table — the tables you may send to, their saved views, the first send’s review of people ticked before records were kept, the owner’s switch for existing customers, and a table’s e-mail settings (whether campaigns may mail it, its address and name columns) |
| `/api/v1/email-blocks/*` | 3 | Reusable email sections saved from the editor — list, save one, delete one |
| `/api/v1/email-runs/*` | 7 | Campaign sends — cancel a scheduled or running run |
| `/api/v1/email-templates/*` | 21 | Email templates and campaigns — the documents, their language variations, the starters, test sends of the on-screen document, and export/import of a bundle |
| `/api/v1/error-reports` | 1 | An error the dashboard had in your browser, given to its own server: only on an instance somebody operates for its owner (Settings → Error reports) |
| `/api/v1/events` | 1 | Server-sent events — the fallback when a WebSocket cannot be established |
| `/api/v1/export/*` | 3 | Export everything: one file with the whole installation, made and downloaded once (Super Admin) |
| `/api/v1/exports/*` | 7 | Queued exports of a whole result set, and their downloads |
| `/api/v1/files/*` | 12 | Uploaded files and record attachments — upload, list, download (with Range and ETag), attach to a record, rename, move to trash and restore |
| `/api/v1/forms/*` | 3 | Whether mail a stranger causes through a form (a sign-up’s confirmation, staff notices by e-mail) goes now, and why not: no public address, or no mail server, for anybody signed in; what a forms builder shows (that answer, whether strangers can reach the pages, the privacy notice, the public address, the listed websites and the roles by name), for staff who read a forms add-on’s forms; and the files strangers sent with a form answer, downloaded by staff who read that add-on’s answers |
| `/api/v1/geo/*` | 4 | Places and routes, for anybody signed in. Towns found by name from a list that ships with the server (no other site is asked, with maps on or off), one town by its id, the towns of up to 200 addresses at once, and the legs between 2 to 50 stops: straight-line estimates unless routes along roads are switched on in Settings → Maps |
| `/api/v1/healthz` | 1 | Liveness |
| `/api/v1/i18n/*` | 41 | Runtime translations — locales, keys, bundles, import/export, format errors, and every package’s words per language and install (counts, the editor, approving drafts, copying to every install), filling a language with AI (the estimate, its runs, undo, the drafts customers see, each role’s limit), and Export for Adminium (a language’s changed words of one package, as a file to send back) |
| `/api/v1/imports/*` | 7 | CSV/spreadsheet imports — upload, dry run, run, error report |
| `/api/v1/invoices/*` | 10 | Invoice templates and invoices — the documents, their language variations, the starters, duplicates, and building an invoice from a template |
| `/api/v1/jobs/*` | 4 | Background jobs — enqueue, poll, cancel |
| `/api/v1/landing/*` | 10 | A landing pages add-on, for staff: a page drafted by Milo on the person’s own allowance (no rows, every block marked, never published); the live forms a Form block may show and the live pages a form may end on; the name and steps of the rule a funnel names; what else is counted that a funnel may take as a step (a site’s pages, a counted table’s rows, marked clicks), with its counts per day; a page’s own pictures; and what the editor’s page settings say (reach, notice, the pages hosts and a page’s addresses). The install is named as the add-on kit names it: the X-Adminium-Install header, else ?connectionId= |
| `/api/v1/leads/*` | 8 | Finding companies, for staff of an add-on that finds them: search a register, look up one company, add found companies, fill in a company's details, and find and keep the people who work there — every write made as the person asking; where each filled field of a company came from, while it still holds what was filled; and the mail a found person is sent, drawn for a made-up person and never sent |
| `/api/v1/leave/*` | 37 | One door to leave data on an app’s leave table: a request’s card for whoever has a part in it, deciding one or two steps, cancelling, withdrawing, asking for and deciding a change, coming back early, reporting sickness and ending it, recording past days, a manager’s queue, team and away answers, covers, contested requests, read notices, year-end expiry notices, and HR’s period runs (preview, apply, undo) |
| `/api/v1/ledgers/*` | 8 | The rules that hand rows to an add-on's ledger (stock, gift cards) — which tables post into it, whether each rule runs, how many rows hold something under it and how many saves wait to be worked out; the tables and columns a new rule may be drawn from; making the ledger's items from a table's rows; recording the saves let through while the add-on could not be asked; having one row that produced nothing worked out again; and letting somebody whose wrong proofs are used up try again. Reading needs a session and the connection, the two runs the grant that changes what a table's columns mean, and one row again the right the add-on names for correcting, and letting somebody try again the right to read the whole table with its personal details. A rule itself is stored under /connections/:id/tables/:table/postings. |
| `/api/v1/legal/*` | 15 | The legal texts an app’s customers read (legal notice, privacy notice, terms, withdrawal information), per install beside the server’s own set: every scope you may write with what each shows and whose it is, drafts, publishing as the next locked version, history, using the server’s text for the legal notice or the privacy notice, the business the customers deal with, and the needed texts still empty |
| `/api/v1/llm/*` | 18 | LLM assist — provider config, runs, prompts, diffs, apply, undo |
| `/api/v1/mail/*` | 11 | Received mail that could not be read: the list (the sender masked, never the message), reading one or all of them again, and setting one aside. Needs the settings grant and a signed-in person, never an API key |
| `/api/v1/mailboxes/*` | 12 | Mailboxes the server reads its mail from, over IMAP or by signing in with Microsoft or Google: connecting one (over IMAP tested step by step, saved only when every step passes), changing it, the owner’s own Microsoft or Google app, starting a sign-in and asking how it ended, the app that reads it, where reading goes on after a pause, a test mail, its last day, and removing it. No password, client secret or token is ever returned. Needs the settings grant and a signed-in person, never an API key; the return from the provider needs neither |
| `/api/v1/me/*` | 18 | The signed-in user — profile, preferences, notifications, saved layouts |
| `/api/v1/meta/*` | 2 | Where the meta store lives, and relocating it |
| `/api/v1/offline` | 1 | The files one person’s phone may keep so that a page opens again without a signal: only of pages they may open, each with its hash. Asked by the page’s own worker |
| `/api/v1/onboarding/*` | 2 | The first-run checklist |
| `/api/v1/option-lists/*` | 5 | Named sets of answers a column accepts, written once and pointed at by as many columns as need them. Reading one needs only a session — a create dialog has to render the choices to anyone who may add a row — while writing needs the same grant that points a column at a list. The built-in lists live in code and are served with their labels in the caller's locale; editing one makes an ordinary copy rather than changing it. Deleting a list a column still names is refused with 409 and the columns using it. |
| `/api/v1/pages/*` | 19 | Pages and dashboards — layout, config, nav order, shared views, and what a template needs from a table (with a new table drafted to fit when none does) |
| `/api/v1/payments/*` | 75 | Admin → Payments: connect a payment service with your own keys, choose the ways to pay and their rules, mark tables payable, set the pay page and make pay links. Setup changes need payments.manage and a signed-in person (never an API key); payments.view reads only. |
| `/api/v1/people` | 1 | Names and ids of staff, for picking somebody (an owner, a hand-over) |
| `/api/v1/permissions` | 1 | The permission catalog every role is built from |
| `/api/v1/pin-codes/*` | 4 | Who has a PIN at such a door, a new start code for somebody of your place (shown once), and setting your own PIN |
| `/api/v1/pin-devices/*` | 4 | The shared tablets of an add-on that puts a PIN at the door: the places you look after and their tablets, six digits that connect a new one, ending one, and saying one is fine again. For a signed-in lead of the place; no API key |
| `/api/v1/pin-noted/*` | 3 | Taps at such a door that were noted and not written: the list for your places, counting or closing one, and closing all that a tablet handed in between two moments |
| `/api/v1/points/*` | 4 | What an app or an add-on decided and a lawyer or a tax adviser looks at for a business’s country: every install’s points you look after with their marks, how many are open, marking one as checked at the revision you read, and opening it again |
| `/api/v1/presence` | 1 | Someone is using this dashboard: an empty answer the dashboard asks for once a minute while its person is active, only where the operator set ADMINIUM_PRESENCE=on, for a proxy that counts any request as use |
| `/api/v1/privacy/*` | 45 | A person’s data by their e-mail address — finding everything kept about them, downloading it as a .zip of JSON and CSV, erasing them in place (with a preview of what goes and what stays), and how long things are kept — plus the privacy notice (business name, notice address), the sender’s postal address and visitor counting (Off, Counts only or Per visitor, and the visitor banner’s words). Needs privacy.manage (only the Super Admin holds it unless granted) and a signed-in person; the postal address needs settings.manage. |
| `/api/v1/project/*` | 13 | A project folder on the server that runs one — which pages and schema customizations differ from the deployed files, settling a page changed on both sides, the changed copies `adminium pull --from` writes into the project, running the project’s actions, the built files of its own pages and widgets, and what Admin shows about the project |
| `/api/v1/public/*` | 131 | The scoped public API for customer- and staff-facing pages (off by default) |
| `/api/v1/public-api/*` | 3 | Turn the public API on or off, and see whether this instance opted in |
| `/api/v1/public-endpoints/*` | 5 | Build the endpoints a key can be granted — source, columns, filters, methods and limits |
| `/api/v1/public-keys/*` | 6 | Issue, reveal, rotate and revoke the browser-safe keys your pages use |
| `/api/v1/public-scopes/*` | 4 | Define what a public key may read — resources, columns, filters and time zone |
| `/api/v1/quiz-attempts/*` | 2 | Marking a quiz attempt: its answers beside the key, and essay points a grader gives once it is handed in. Each route asks your update reach on the attempt’s row, a listedWhile limit included |
| `/api/v1/quiz-keys/*` | 2 | A quiz’s key on a forms table: the right answers and points the quiz door scores with, kept in the meta store and never in the form row. Each route asks your update reach on the form’s row |
| `/api/v1/readyz` | 1 | Readiness — per-dependency verdicts, 503 when a dependency is down |
| `/api/v1/report-documents/*` | 9 | Report templates and reports — the block documents behind the report builder, the starters, duplicates, and building a report from a template |
| `/api/v1/reviews/*` | 2 | A reviews add-on’s staff verbs beyond its table: why each review waits (the filter’s reasons as codes, whether it was taken private, the mode it came in under), for reviews you reach on the table, and deleting a review for good with a reason from the hide list. Delete needs reviews.delete (the Super Admin and the Admin hold it), has no undo, takes the review off the totals and keeps who, when, the reason and the stars, never the words. The table is named as /data names it: its real name (the one a page’s config gives), bare or with its schema, or its model id. |
| `/api/v1/roles/*` | 9 | RBAC roles, their permission sets, and which rows each reaches |
| `/api/v1/scheduled-reports/*` | 5 | Recurring exports delivered on a schedule |
| `/api/v1/schema-import` | 1 | Parse a schema file (SQL, Prisma, Drizzle, the JSON IR, …) into the IR |
| `/api/v1/search` | 1 | Cross-resource search for the command palette |
| `/api/v1/settings/*` | 20 | Instance settings — defaults, branding, email, security, telemetry |
| `/api/v1/setup/*` | 5 | First-boot super-admin creation, whether setup is still open, the one-time setup token, and — in that same window — checking a database for an Adminium store already in it and adopting that store |
| `/api/v1/sites` | 1 | A site app as Admin shows it: whether it is published and at which revision, the tables and columns anyone may see on it, and the tables its forms write into |
| `/api/v1/sms/*` | 35 | Text messages: the business’s own Twilio or Telnyx account, its sender, the daily limit and sending hours, Activity, the do-not-text list, text templates, and marketing texts (who a run reaches and why not, runs and their numbers, a person’s marketing yes with its double opt-in). Changes need a signed-in person, never an API key |
| `/api/v1/status-answers/*` | 2 | What a record’s status page asks its customer and what was answered, and noting an answer given at the counter, on the phone or in a message |
| `/api/v1/status-links/*` | 7 | A record’s status page by private link: which pages a table’s records have, a link to copy, a new one that ends the old, ending it, and the links one person copied, for whoever manages accounts |
| `/api/v1/storage/*` | 13 | Where uploaded and generated files are stored — configure destinations (this server’s disk, an S3-compatible bucket, a WebDAV server), test one, choose the default, and move existing files between them; and the malware scanner (ClamAV) the files people send are handed to |
| `/api/v1/surfaces/*` | 13 | Hosted app surfaces — placement in the dashboard, and attaching your own domains |
| `/api/v1/system/*` | 2 | Version and instance information |
| `/api/v1/teams/*` | 6 | Teams and who leads them: a lead reaches the rows of the people in the team |
| `/api/v1/templates/*` | 3 | The templates list on adminium.dev — what Adminium Designer reads of a template before it offers a remix |
| `/api/v1/texts/*` | 10 | Customers’ texts and the answers to them: the conversations a person may read (every one with `texts.read` or `texts.reply`, one app’s with its role’s `texts:@:read` or `texts:@:reply`), one conversation, a reply through the send path, marking it read, each app’s replies switch (`sms.manage`), and a text to the number on a record the person reaches. Every read and reply is audited; an API key reaches none of them |
| `/api/v1/users/*` | 11 | People on the server — invite, suspend, delete, assign roles |
| `/api/v1/video/*` | 3 | Films on the streaming video service, when the operator set one (`ADMINIUM_VIDEO_*`): an upload address for one record's file column, a film already kept here sent by pull link, and where a film stands |
| `/api/v1/views` | 1 | How many times strangers saw a landing page or a form, per day (views, known bots left out; opened and sent for a form on a page), with when counting started. For whoever may read the table the counted rows are in. |
| `/api/v1/widget-data/*` | 3 | The queries widgets run, singly and in batches |
| `/api/v1/words` | 1 | What staff are told of the rows a screen shows, in an add-on's stock words — in, low or out for up to sixty rows of a table named as it is stored, and for a caller who reads the add-on's stock tables the figure behind the word: the exact count, the batch and its expiry, the line that runs out first, and whether stock or the day's portions bind |
| `/api/v1/workspaces/*` | 12 | Workspaces: named groups of the server’s databases, kept by whoever manages connections. A database may be in several workspaces or in none, and deleting a workspace leaves its databases where they are. Save workspace makes one app per database and downloads them as one file |

<!-- END GENERATED: groups -->

Three of these deserve a note, because the obvious guess is wrong:

- **There is no `/api/v1/schema/*`.** Snapshots, diffs and overrides are nested
  under the connection they belong to: `/connections/:id/schema/*`.
- **There is no `/api/v1/generate/*`.** Generation is an action on a connection:
  `POST /connections/:id/generate`.
- **There is no `/api/v1/views/*`.** Shared views belong to a page
  (`/pages/:pageId/views`); per-user saved layouts belong to you
  (`/me/views/:pageId/layout`).

## Every operation

The complete surface, straight from the spec. Path parameters appear as
`{name}`.

<!-- BEGIN GENERATED: operations -->

### `/about`

```http
GET /api/v1/about
GET /api/v1/about/update-check
```

### `/add-ons`

```http
GET /api/v1/add-ons/{key}/adjusts
POST /api/v1/add-ons/{key}/look-up
POST /api/v1/add-ons/{key}/codes/make
GET /api/v1/add-ons/{key}/kit
GET /api/v1/add-ons/{key}/forms/{id}/summary
POST /api/v1/add-ons/{key}/documents/render
GET /api/v1/add-ons/{key}/connect/accounts
GET /api/v1/add-ons/{key}/connect/people
POST /api/v1/add-ons/{key}/connect/check
PUT /api/v1/add-ons/{key}/connect/app
POST /api/v1/add-ons/{key}/connect/accounts/link
POST /api/v1/add-ons/{key}/connect/accounts/{id}/disconnect
GET /api/v1/add-ons/catalog
PUT /api/v1/add-ons/catalog
GET /api/v1/add-ons/skins
POST /api/v1/add-ons/skins/{key}/use
PUT /api/v1/add-ons/skins/every-install/{appKey}
POST /api/v1/add-ons/catalog/refresh
POST /api/v1/add-ons/download
POST /api/v1/add-ons/upload
DELETE /api/v1/add-ons/staged/{key}/{version}
POST /api/v1/add-ons/{key}/upgrade
POST /api/v1/add-ons/{key}/update/plan
POST /api/v1/add-ons/{key}/update
GET /api/v1/add-ons
POST /api/v1/add-ons
GET /api/v1/add-ons/{key}/skin
GET /api/v1/add-ons/{key}/plan
POST /api/v1/add-ons/plan
POST /api/v1/add-ons/{key}/attachments
GET /api/v1/add-ons/{key}/bundle/{*}
GET /api/v1/add-ons/{key}/pages/{ref}/bundle
GET /api/v1/add-ons/{key}/pages/{ref}/files/{*}
GET /api/v1/add-ons/{key}/panels/{id}/bundle
POST /api/v1/add-ons/{key}/connect
DELETE /api/v1/add-ons/{key}/connect
POST /api/v1/add-ons/{key}/connect/oauth/start
POST /api/v1/add-ons/{key}/connect/oauth/complete
PATCH /api/v1/add-ons/{key}
DELETE /api/v1/add-ons/{key}
PUT /api/v1/add-ons/{key}/settings
GET /api/v1/add-ons/{key}/sources
PUT /api/v1/add-ons/{key}/sources/{source}/key
DELETE /api/v1/add-ons/{key}/sources/{source}/key
POST /api/v1/add-ons/{key}/sources/{source}/check
PUT /api/v1/add-ons/{key}/sources/{source}
GET /api/v1/add-ons/{key}/sample-data
POST /api/v1/add-ons/{key}/sample-data
POST /api/v1/add-ons/{key}/sample-data/remove-plan
POST /api/v1/add-ons/{key}/sample-data/remove
GET /api/v1/add-ons/{key}/uninstall-plan
```

### `/ai`

```http
GET /api/v1/ai/studio/presets
GET /api/v1/ai/studio/credits
POST /api/v1/ai/studio/runs
GET /api/v1/ai/studio/runs/{id}
POST /api/v1/ai/make/text
POST /api/v1/ai/make/pictures
```

### `/analytics`

```http
GET /api/v1/analytics/visitors
GET /api/v1/analytics/tracking
PUT /api/v1/analytics/tracking
DELETE /api/v1/analytics/history
POST /api/v1/analytics/tracking/check
GET /api/v1/analytics/tracking/you
GET /api/v1/analytics/activity
GET /api/v1/analytics/place
GET /api/v1/analytics/overview
POST /api/v1/analytics/overview
GET /api/v1/analytics/boards
POST /api/v1/analytics/boards
POST /api/v1/analytics/boards/{pageId}/figures
POST /api/v1/analytics/boards/{pageId}/duplicate
POST /api/v1/analytics/figures/xlsx
PUT /api/v1/analytics/boards/{pageId}/place
GET /api/v1/analytics/alerts
POST /api/v1/analytics/alerts
DELETE /api/v1/analytics/alerts/{id}
GET /api/v1/analytics/notice
POST /api/v1/analytics/notice/copied
```

### `/api-docs`

```http
GET /api/v1/api-docs
```

### `/api-keys`

```http
GET /api/v1/api-keys
POST /api/v1/api-keys
DELETE /api/v1/api-keys/{id}
```

### `/apps`

```http
GET /api/v1/apps/{key}/people/access
POST /api/v1/apps/{key}/people/invite
POST /api/v1/apps/{key}/people/claim-me
POST /api/v1/apps/{key}/people/{row}/suspend
POST /api/v1/apps/{key}/people/{row}/sign-in-link
POST /api/v1/apps/{key}/people/import
GET /api/v1/apps/{key}/people/import/{id}/preview
POST /api/v1/apps/{key}/people/import/{id}/run
POST /api/v1/apps/{key}/look-up
POST /api/v1/apps/{key}/documents/render
POST /api/v1/apps/{key}/documents/check
GET /api/v1/apps/{key}/records-statement
POST /api/v1/apps/upload-workspace
GET /api/v1/apps/workspace-files
GET /api/v1/apps/workspace/{id}/install
POST /api/v1/apps/workspace/{id}/install
DELETE /api/v1/apps/workspace/{id}/install
GET /api/v1/apps
POST /api/v1/apps/upload
GET /api/v1/apps/catalog
PUT /api/v1/apps/catalog
POST /api/v1/apps/catalog/refresh
POST /api/v1/apps/download
POST /api/v1/apps/plan
POST /api/v1/apps/install
GET /api/v1/apps/{key}/instances/{slug}/adopt
POST /api/v1/apps/{key}/instances/{slug}/adopt
POST /api/v1/apps/{key}/update
GET /api/v1/apps/{key}/sample-data
POST /api/v1/apps/{key}/sample-data
POST /api/v1/apps/{key}/sample-data/remove-plan
POST /api/v1/apps/{key}/sample-data/remove
GET /api/v1/apps/{key}/uninstall-plan
GET /api/v1/apps/{key}/settings
PATCH /api/v1/apps/{key}/settings
GET /api/v1/apps/{key}/overview
POST /api/v1/apps/{key}/disable
POST /api/v1/apps/{key}/enable
GET /api/v1/apps/{key}/after-install
PUT /api/v1/apps/{key}/after-install/hidden
PUT /api/v1/apps/{key}/after-install/{id}
GET /api/v1/apps/{key}/look
POST /api/v1/apps/{key}/look/undo
GET /api/v1/apps/{key}/parts
GET /api/v1/apps/{key}/parts/{part}/open
GET /api/v1/apps/{key}/rules
PUT /api/v1/apps/{key}/parts/{part}
PUT /api/v1/apps/{key}/domains
PUT /api/v1/apps/{key}/instances
POST /api/v1/apps/{key}/rename-tables/plan
POST /api/v1/apps/{key}/rename-tables
DELETE /api/v1/apps/staged/{key}/{version}
DELETE /api/v1/apps/{key}
POST /api/v1/apps/save/plan
POST /api/v1/apps/save
GET /api/v1/apps/save/inventory
GET /api/v1/apps/saves
GET /api/v1/apps/save/{id}/file
GET /api/v1/apps/{key}/fork
POST /api/v1/apps/{key}/fork
POST /api/v1/apps/{key}/fork/customer-build
GET /api/v1/apps/{key}/editable
POST /api/v1/apps/{key}/editable
PUT /api/v1/apps/{key}/shipping/carriers/{carrier}/key
DELETE /api/v1/apps/{key}/shipping/carriers/{carrier}/key
POST /api/v1/apps/{key}/shipping/carriers/{carrier}/check
PUT /api/v1/apps/{key}/shipping/limits
GET /api/v1/apps/{key}/shipping/bookings
POST /api/v1/apps/{key}/shipping/bookings
POST /api/v1/apps/{key}/shipping/bookings/{id}/check
POST /api/v1/apps/{key}/shipping/bookings/{id}/refund
POST /api/v1/apps/{key}/shipping/bookings/{id}/refund/check
POST /api/v1/apps/{key}/shipping/bookings/{id}/release
PUT /api/v1/apps/{key}/shipping/international
GET /api/v1/apps/{key}/shipping/customs/signers
GET /api/v1/apps/{key}/shipping/customs
GET /api/v1/apps/{key}/shipping/bookings/{id}/documents/{kind}
POST /api/v1/apps/{key}/shipping/bookings/{id}/documents/{kind}
PUT /api/v1/apps/{key}/shipping/label-size
POST /api/v1/apps/{key}/shipping/bookings/{id}/refresh
POST /api/v1/apps/{key}/shipping/tracking/refresh
GET /api/v1/apps/{key}/shipping/attention
GET /api/v1/apps/{key}/shipping/carriers/{carrier}/tracking
POST /api/v1/apps/{key}/shipping/carriers/{carrier}/webhook
PUT /api/v1/apps/{key}/shipping/carriers/{carrier}/polling
GET /api/v1/apps/{key}/shipping/access
GET /api/v1/apps/{key}/shipping
PUT /api/v1/apps/{key}/shipping/active-carrier
PUT /api/v1/apps/{key}/shipping/ship-from
POST /api/v1/apps/{key}/shipping/quotes
GET /api/v1/apps/{key}/landing-pages
```

### `/assistant`

```http
GET /api/v1/assistant/availability
PUT /api/v1/assistant/voice/mine
POST /api/v1/assistant/transcribe
POST /api/v1/assistant/sessions
GET /api/v1/assistant/sessions/current
POST /api/v1/assistant/facts
POST /api/v1/assistant/sessions/{id}/turns
GET /api/v1/assistant/sessions/{id}/turns/{turnId}
POST /api/v1/assistant/sessions/{id}/turns/{turnId}/cancel
POST /api/v1/assistant/sessions/{id}/turns/{turnId}/actions
GET /api/v1/assistant/settings
PUT /api/v1/assistant/settings
POST /api/v1/assistant/sessions/{id}/close
```

### `/audit`

```http
GET /api/v1/audit
GET /api/v1/audit/{id}
```

### `/auth`

```http
POST /api/v1/auth/login
GET /api/v1/auth/sign-in-options
POST /api/v1/auth/2fa/verify
POST /api/v1/auth/logout
GET /api/v1/auth/session
GET /api/v1/auth/sessions
DELETE /api/v1/auth/sessions/{id}
POST /api/v1/auth/password/change
POST /api/v1/auth/password/forgot
POST /api/v1/auth/password/reset
POST /api/v1/auth/2fa/enroll
POST /api/v1/auth/2fa/activate
POST /api/v1/auth/2fa/disable
```

### `/automation-runs`

```http
GET /api/v1/automation-runs/stats
GET /api/v1/automation-runs
GET /api/v1/automation-runs/{id}
```

### `/automations`

```http
GET /api/v1/automations
POST /api/v1/automations
GET /api/v1/automations/sources
GET /api/v1/automations/stats
GET /api/v1/automations/{id}
PATCH /api/v1/automations/{id}
DELETE /api/v1/automations/{id}
POST /api/v1/automations/{id}/duplicate
POST /api/v1/automations/{id}/test
```

### `/books`

```http
GET /api/v1/books
GET /api/v1/books/accounts/{id}/companies
POST /api/v1/books/company
POST /api/v1/books/company/{id}/close
PUT /api/v1/books/company/{id}/start-day
POST /api/v1/books/company/{id}/pause
POST /api/v1/books/company/{id}/go-on
GET /api/v1/books/company/{id}/lists
GET /api/v1/books/company/{id}/lines
PUT /api/v1/books/company/{id}/lines
PUT /api/v1/books/company/{id}/switches/{rule}
PUT /api/v1/books/company/{id}/answers/{question}
GET /api/v1/books/company/{id}/opening
GET /api/v1/books/company/{id}/entries
GET /api/v1/books/company/{id}/proof
GET /api/v1/books/company/{id}/undated
POST /api/v1/books/company/{id}/seen
POST /api/v1/books/company/{id}/not-seen
GET /api/v1/books/company/{id}/files
POST /api/v1/books/company/{id}/files
GET /api/v1/books/files/{id}
POST /api/v1/books/files/{id}/handed
GET /api/v1/books/entries/{id}
POST /api/v1/books/entries/{id}/send
POST /api/v1/books/entries/{id}/leave-out
POST /api/v1/books/entries/{id}/without
POST /api/v1/books/entries/{id}/seen
POST /api/v1/books/entries/{id}/put-back
POST /api/v1/books/entries/{id}/real-sale
POST /api/v1/books/entries/{id}/collective-contact
POST /api/v1/books/entries/{id}/same
POST /api/v1/books/entries/{id}/look-again
```

### `/bootstrap`

```http
GET /api/v1/bootstrap
```

### `/branding`

```http
GET /api/v1/branding
GET /api/v1/branding/logo
POST /api/v1/branding/logo
DELETE /api/v1/branding/logo
```

### `/calendar-feed`

```http
GET /api/v1/calendar-feed
POST /api/v1/calendar-feed/renew
```

### `/calendar-sync`

```http
GET /api/v1/calendar-sync/row
GET /api/v1/calendar-sync/busy
POST /api/v1/calendar-sync/row/choices
POST /api/v1/calendar-sync/row/sync-now
GET /api/v1/calendar-sync/clashes
POST /api/v1/calendar-sync/clashes/keep
```

### `/chat`

```http
GET /api/v1/chat/{addOn}/ai
POST /api/v1/chat/{addOn}/ai/try
GET /api/v1/chat/{addOn}/conversations/{id}/presence
POST /api/v1/chat/{addOn}/conversations/{id}/take
POST /api/v1/chat/{addOn}/conversations/{id}/reply
POST /api/v1/chat/{addOn}/conversations/{id}/close
POST /api/v1/chat/{addOn}/conversations/{id}/reopen
POST /api/v1/chat/{addOn}/conversations/{id}/enquiry
GET /api/v1/chat/{addOn}/targets
POST /api/v1/chat/{addOn}/conversations/{id}/ticket
POST /api/v1/chat/{addOn}/conversations/{id}/add
GET /api/v1/chat/{addOn}/conversations/{id}/link
GET /api/v1/chat/{addOn}/tickets
POST /api/v1/chat/{addOn}/conversations/{id}/hand
GET /api/v1/chat/{addOn}/conversations/{id}/people
GET /api/v1/chat/{addOn}/available
POST /api/v1/chat/{addOn}/available
GET /api/v1/chat/{addOn}/inbox
GET /api/v1/chat/{addOn}/holidays
POST /api/v1/chat/{addOn}/conversations/{id}/draft
GET /api/v1/chat/{addOn}/status
GET /api/v1/chat/{addOn}/pause
POST /api/v1/chat/{addOn}/resume
```

### `/connect`

```http
POST /api/v1/connect/start
POST /api/v1/connect/return
POST /api/v1/connect/complete
```

### `/connected-accounts`

```http
GET /api/v1/connected-accounts
POST /api/v1/connected-accounts/connect
POST /api/v1/connected-accounts/link
POST /api/v1/connected-accounts/disconnect
```

### `/connections`

```http
GET /api/v1/connections
POST /api/v1/connections
POST /api/v1/connections/test
GET /api/v1/connections/{id}
PATCH /api/v1/connections/{id}
DELETE /api/v1/connections/{id}
POST /api/v1/connections/{id}/test
POST /api/v1/connections/{id}/introspect
GET /api/v1/connections/{id}/schema
GET /api/v1/connections/{id}/schema/snapshots
GET /api/v1/connections/{id}/schema/snapshots/{snapshotId}
GET /api/v1/connections/{id}/schema/diff
GET /api/v1/connections/{id}/schema/overrides
PUT /api/v1/connections/{id}/schema/overrides
GET /api/v1/connections/{id}/overrides
PUT /api/v1/connections/{id}/overrides
PUT /api/v1/connections/{id}/tables/{table}/postings/{posting}
DELETE /api/v1/connections/{id}/tables/{table}/postings/{posting}
PATCH /api/v1/connections/{id}/tables/{table}/postings/{posting}/switch
PUT /api/v1/connections/{id}/tables/{table}/adjust
DELETE /api/v1/connections/{id}/tables/{table}/adjust
PATCH /api/v1/connections/{id}/tables/{table}/adjust/switch
POST /api/v1/connections/{id}/schema/plan
POST /api/v1/connections/{id}/schema/apply
POST /api/v1/connections/{id}/schema/adopt
GET /api/v1/connections/{id}/schema/changes
PUT /api/v1/connections/{id}/diagram-layout
POST /api/v1/connections/{id}/generate
GET /api/v1/connections/{id}/shape-rules
PUT /api/v1/connections/{id}/workspaces
```

### `/consent`

```http
GET /api/v1/consent/stop-list
POST /api/v1/consent/stop-list
DELETE /api/v1/consent/stop-list/{id}
POST /api/v1/consent/panel
POST /api/v1/consent/record-consent
POST /api/v1/consent/said-no
POST /api/v1/consent/replied
```

### `/data`

```http
GET /api/v1/data/{connectionId}/{table}
POST /api/v1/data/{connectionId}/{table}
POST /api/v1/data/undo/{token}
POST /api/v1/data/{connectionId}/{table}/one-by-one
POST /api/v1/data/{connectionId}/{table}/bulk
GET /api/v1/data/{connectionId}/{table}/{recordId}/references
GET /api/v1/data/{connectionId}/{table}/{recordId}/history
GET /api/v1/data/{connectionId}/{table}/{recordId}/removed/{childTable}
GET /api/v1/data/{connectionId}/{table}/{recordId}/removed/{childTable}/{childId}/history
POST /api/v1/data/{connectionId}/{table}/person
GET /api/v1/data/{connectionId}/{table}/{recordId}/claim-lock
DELETE /api/v1/data/{connectionId}/{table}/{recordId}/claim-lock
POST /api/v1/data/{connectionId}/{table}/{recordId}/regenerate-code
GET /api/v1/data/{connectionId}/{table}/{recordId}
PATCH /api/v1/data/{connectionId}/{table}/{recordId}
DELETE /api/v1/data/{connectionId}/{table}/{recordId}
GET /api/v1/data/{connectionId}/{table}/availability
GET /api/v1/data/{connectionId}/{table}/booking-slots
GET /api/v1/data/{connectionId}/{table}/public-cap-reached
GET /api/v1/data/{connectionId}/{table}/capacity-counts
GET /api/v1/data/{connectionId}/{table}/{recordId}/nightly
GET /api/v1/data/{connectionId}/{table}/{recordId}/links/{relationId}
POST /api/v1/data/{connectionId}/{table}/dry-run
POST /api/v1/data/{connectionId}/{table}/{recordId}/dry-run
POST /api/v1/data/{connectionId}/{table}/try
GET /api/v1/data/{connectionId}/{table}/book
POST /api/v1/data/{connectionId}/{table}/book
POST /api/v1/data/{connectionId}/{table}/book/cancel
GET /api/v1/data/{connectionId}/{table}/book/list
POST /api/v1/data/{connectionId}/{table}/book/wait
POST /api/v1/data/{connectionId}/{table}/book/leave
POST /api/v1/data/{connectionId}/{table}/book/spot
POST /api/v1/data/{connectionId}/{table}/{recordId}/actions/{actionId}
```

### `/designer`

```http
GET /api/v1/designer/live
PUT /api/v1/designer/live
```

### `/desk`

```http
GET /api/v1/desk/{connectionId}/{table}/queue
GET /api/v1/desk/{connectionId}/{table}/me
GET /api/v1/desk/{connectionId}/{table}/customers
POST /api/v1/desk/{connectionId}/{table}/customers/{id}/export-notes
POST /api/v1/desk/{connectionId}/{table}/customers/{id}/export-facts
GET /api/v1/desk/{connectionId}/{table}/reports
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/reply
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/notes
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/state
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/priority
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/assign
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/take
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/team
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/tags
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/messages/{message}/resend
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/merge
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/unmerge
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/split
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/follow-up
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/confirm-ask
GET /api/v1/desk/{connectionId}/{table}/macros
GET /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/macros/{macro}
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/macros/{macro}
POST /api/v1/desk/{connectionId}/{table}/bulk
GET /api/v1/desk/{connectionId}/{table}/held
POST /api/v1/desk/{connectionId}/{table}/held/{held}/release
POST /api/v1/desk/{connectionId}/{table}/held/{held}/block
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/cc
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/spam
POST /api/v1/desk/{connectionId}/{table}/tickets/{ticket}/not-spam
GET /api/v1/desk/{connectionId}/{table}/allowed
DELETE /api/v1/desk/{connectionId}/{table}/allowed/{held}
GET /api/v1/desk/{connectionId}/{table}/requests
POST /api/v1/desk/{connectionId}/{table}/requests
```

### `/documents`

```http
GET /api/v1/documents/kinds
GET /api/v1/documents/providers
GET /api/v1/documents/profiles
POST /api/v1/documents/profiles
PUT /api/v1/documents/profiles/{id}
DELETE /api/v1/documents/profiles/{id}
GET /api/v1/documents
GET /api/v1/documents/{id}
GET /api/v1/documents/{id}/content
GET /api/v1/documents/{id}/print
POST /api/v1/documents/render
GET /api/v1/documents/print-once/{ticket}
POST /api/v1/documents/{id}/void
POST /api/v1/documents/{id}/send
```

### `/email`

```http
GET /api/v1/email/marketing
POST /api/v1/email/marketing/check
POST /api/v1/email/marketing/dkim-keys
PUT /api/v1/email/marketing/reply-to
GET /api/v1/email/notice-endpoints
POST /api/v1/email/notice-endpoints/{service}
POST /api/v1/email/notice-endpoints/{service}/credentials
POST /api/v1/email/notice-endpoints/{service}/address
PUT /api/v1/email/notice-endpoints/{service}/secret
```

### `/email-audience`

```http
GET /api/v1/email-audience/tables
GET /api/v1/email-audience/views
GET /api/v1/email-audience/review
POST /api/v1/email-audience/review/answer
PUT /api/v1/email-audience/existing-customers
GET /api/v1/email-audience/people-tables
GET /api/v1/email-audience/table-settings
PUT /api/v1/email-audience/table-settings
```

### `/email-blocks`

```http
GET /api/v1/email-blocks
POST /api/v1/email-blocks
DELETE /api/v1/email-blocks/{id}
```

### `/email-runs`

```http
POST /api/v1/email-runs/{id}/cancel
GET /api/v1/email-runs/{id}
POST /api/v1/email-runs/{id}/pause
POST /api/v1/email-runs/{id}/resume
POST /api/v1/email-runs/{id}/stop
GET /api/v1/email-runs/{id}/log
GET /api/v1/email-runs/{id}/log.csv
```

### `/email-templates`

```http
GET /api/v1/email-templates
POST /api/v1/email-templates
GET /api/v1/email-templates/languages
PUT /api/v1/email-templates/languages
GET /api/v1/email-templates/starters
GET /api/v1/email-templates/export
GET /api/v1/email-templates/{key}/{locale}
GET /api/v1/email-templates/{id}
PUT /api/v1/email-templates/{id}
PATCH /api/v1/email-templates/{id}
DELETE /api/v1/email-templates/{id}
GET /api/v1/email-templates/send-as-options
PUT /api/v1/email-templates/{id}/send-as
POST /api/v1/email-templates/{id}/duplicate
POST /api/v1/email-templates/{id}/languages
POST /api/v1/email-templates/{id}/from-template
POST /api/v1/email-templates/{id}/test-send
POST /api/v1/email-templates/{id}/audience/preview
POST /api/v1/email-templates/{id}/send
GET /api/v1/email-templates/{id}/runs
POST /api/v1/email-templates/import
```

### `/error-reports`

```http
POST /api/v1/error-reports/browser
```

### `/events`

```http
GET /api/v1/events
```

### `/export`

```http
GET /api/v1/export/zip
POST /api/v1/export/zip
GET /api/v1/export/zip/{id}
```

### `/exports`

```http
GET /api/v1/exports/sources
GET /api/v1/exports/views
POST /api/v1/exports/preview
GET /api/v1/exports
POST /api/v1/exports
GET /api/v1/exports/{id}
GET /api/v1/exports/{id}/download
```

### `/files`

```http
GET /api/v1/files
POST /api/v1/files
POST /api/v1/files/{id}/copy
GET /api/v1/files/usage
GET /api/v1/files/{id}
PATCH /api/v1/files/{id}
DELETE /api/v1/files/{id}
POST /api/v1/files/resolve
GET /api/v1/files/{id}/content
POST /api/v1/files/{id}/attach
POST /api/v1/files/{id}/detach
POST /api/v1/files/{id}/restore
```

### `/forms`

```http
GET /api/v1/forms/mail
GET /api/v1/forms/status
GET /api/v1/forms/files/{id}
```

### `/geo`

```http
GET /api/v1/geo/places
GET /api/v1/geo/places/{id}
POST /api/v1/geo/places/match
POST /api/v1/geo/route
```

### `/healthz`

```http
GET /api/v1/healthz
```

### `/i18n`

```http
GET /api/v1/i18n/packages
GET /api/v1/i18n/packages/{scope}
GET /api/v1/i18n/packages/{scope}/words
PUT /api/v1/i18n/packages/{scope}/words
DELETE /api/v1/i18n/packages/{scope}/words
POST /api/v1/i18n/packages/{scope}/still-right
POST /api/v1/i18n/packages/{scope}/copy-to-every-install
POST /api/v1/i18n/approve
POST /api/v1/i18n/export-for-adminium
POST /api/v1/i18n/fill/estimate
POST /api/v1/i18n/fill
GET /api/v1/i18n/runs
GET /api/v1/i18n/runs/{id}
POST /api/v1/i18n/runs/{id}/pause
POST /api/v1/i18n/runs/{id}/resume
POST /api/v1/i18n/runs/{id}/cancel
POST /api/v1/i18n/runs/{id}/undo
POST /api/v1/i18n/runs/{id}/suggest
POST /api/v1/i18n/runs/{id}/retry
GET /api/v1/i18n/ai
PUT /api/v1/i18n/ai/drafts
GET /api/v1/i18n/ai/limits
PUT /api/v1/i18n/ai/limits/{roleId}
GET /api/v1/i18n/manifest
GET /api/v1/i18n/bundle/{locale}/{namespace}
GET /api/v1/i18n/packages/{scope}/templates
GET /api/v1/i18n/locked
PUT /api/v1/i18n/locked
GET /api/v1/i18n/format-errors
GET /api/v1/i18n/keys
PUT /api/v1/i18n/keys
DELETE /api/v1/i18n/keys
POST /api/v1/i18n/keys/bulk
GET /api/v1/i18n/export/{locale}
POST /api/v1/i18n/import/{locale}
POST /api/v1/i18n/copy/{locale}
GET /api/v1/i18n/progress
GET /api/v1/i18n/locales
POST /api/v1/i18n/locales
PATCH /api/v1/i18n/locales/{locale}
DELETE /api/v1/i18n/locales/{locale}
```

### `/imports`

```http
POST /api/v1/imports/upload
GET /api/v1/imports
POST /api/v1/imports
POST /api/v1/imports/{id}/run
GET /api/v1/imports/{id}/preview
GET /api/v1/imports/{id}
GET /api/v1/imports/{id}/error-report
```

### `/invoices`

```http
GET /api/v1/invoices
POST /api/v1/invoices
GET /api/v1/invoices/starters
GET /api/v1/invoices/{id}
PUT /api/v1/invoices/{id}
PATCH /api/v1/invoices/{id}
DELETE /api/v1/invoices/{id}
POST /api/v1/invoices/{id}/duplicate
POST /api/v1/invoices/{id}/languages
POST /api/v1/invoices/{id}/from-template
```

### `/jobs`

```http
GET /api/v1/jobs
POST /api/v1/jobs
GET /api/v1/jobs/{id}
POST /api/v1/jobs/{id}/cancel
```

### `/landing`

```http
POST /api/v1/landing/{addOn}/pictures
GET /api/v1/landing/{addOn}/pictures/{file}
GET /api/v1/landing/{addOn}/status
GET /api/v1/landing/page-format
POST /api/v1/landing/{addOn}/draft
GET /api/v1/landing/{addOn}/forms
GET /api/v1/landing/live-pages
GET /api/v1/landing/{addOn}/funnels/{key}/rule
GET /api/v1/landing/{addOn}/visits/steps
GET /api/v1/landing/{addOn}/visits
```

### `/leads`

```http
POST /api/v1/leads/{key}/search
POST /api/v1/leads/{key}/add
POST /api/v1/leads/{key}/lookup
POST /api/v1/leads/{key}/fill
POST /api/v1/leads/{key}/people
POST /api/v1/leads/{key}/people/keep
GET /api/v1/leads/{key}/notes
GET /api/v1/leads/{key}/tell-preview
```

### `/leave`

```http
POST /api/v1/leave/{connectionId}/{table}/{id}/cancel
POST /api/v1/leave/{connectionId}/{table}/{id}/withdraw
POST /api/v1/leave/{connectionId}/{table}/{id}/change/ask
POST /api/v1/leave/{connectionId}/{table}/{id}/change/decide
POST /api/v1/leave/{connectionId}/{table}/{id}/decide
POST /api/v1/leave/{connectionId}/{table}/{id}/back-early/ask
POST /api/v1/leave/{connectionId}/{table}/{id}/back-early/confirm
POST /api/v1/leave/{connectionId}/{table}/{id}/sick/extend
POST /api/v1/leave/{connectionId}/{table}/{id}/sick/end
POST /api/v1/leave/{connectionId}/{table}/{id}/sick/confirm-return
POST /api/v1/leave/{connectionId}/{table}/sick
POST /api/v1/leave/{connectionId}/{table}/record-past
POST /api/v1/leave/{connectionId}/notices/{id}/read
POST /api/v1/leave/{connectionId}/expiry/{id}/seen
GET /api/v1/leave/{connectionId}/{table}/queue
GET /api/v1/leave/{connectionId}/{table}/team
GET /api/v1/leave/{connectionId}/{table}/away
POST /api/v1/leave/{connectionId}/{table}/contested/preview
POST /api/v1/leave/{connectionId}/{table}/contested/apply
GET /api/v1/leave/{connectionId}/{table}/{id}/card
GET /api/v1/leave/{connectionId}/covers
POST /api/v1/leave/{connectionId}/covers
DELETE /api/v1/leave/{connectionId}/covers/{id}
GET /api/v1/leave/{connectionId}/setup
GET /api/v1/leave/{connectionId}/absence-by-team
GET /api/v1/leave/{connectionId}/feed
POST /api/v1/leave/{connectionId}/feed/renew
POST /api/v1/leave/{connectionId}/runs
GET /api/v1/leave/{connectionId}/runs/{id}
POST /api/v1/leave/{connectionId}/runs/{id}/apply
POST /api/v1/leave/{connectionId}/runs/{id}/undo
POST /api/v1/leave/{connectionId}/expiry/{id}/send
POST /api/v1/leave/{connectionId}/expiry/{id}/fresh
GET /api/v1/leave/{connectionId}/{table}/state
POST /api/v1/leave/{connectionId}/accountant-report
GET /api/v1/leave/{connectionId}/accountant-report/{id}
GET /api/v1/leave/{connectionId}/accountant-report/{id}/download
```

### `/ledgers`

```http
GET /api/v1/ledgers/{addOn}/{ledger}/postings
GET /api/v1/ledgers/{addOn}/{ledger}/sources
POST /api/v1/ledgers/{addOn}/{ledger}/make-items
GET /api/v1/ledgers/waiting
POST /api/v1/ledgers/{addOn}/{ledger}/proofs/lift
POST /api/v1/ledgers/{addOn}/{ledger}/catch-up
POST /api/v1/ledgers/{addOn}/{ledger}/close
POST /api/v1/ledgers/{addOn}/{ledger}/again
```

### `/legal`

```http
GET /api/v1/legal
GET /api/v1/legal/needs
GET /api/v1/legal/server
PUT /api/v1/legal/server/drafts/{kind}
POST /api/v1/legal/server/publish
GET /api/v1/legal/server/versions
GET /api/v1/legal/server/versions/{number}
GET /api/v1/legal/apps/{key}
PUT /api/v1/legal/apps/{key}/drafts/{kind}
PUT /api/v1/legal/apps/{key}/follow/{kind}
POST /api/v1/legal/apps/{key}/publish
GET /api/v1/legal/apps/{key}/versions
GET /api/v1/legal/apps/{key}/versions/{number}
GET /api/v1/legal/apps/{key}/identity
PUT /api/v1/legal/apps/{key}/identity
```

### `/llm`

```http
GET /api/v1/llm/config
PUT /api/v1/llm/config
GET /api/v1/llm/connections
GET /api/v1/llm/connections/{id}/models
POST /api/v1/llm/config/test
POST /api/v1/llm/config/assistant-test
GET /api/v1/llm/models
GET /api/v1/llm/runs
POST /api/v1/llm/runs
POST /api/v1/llm/runs/{id}/execute
POST /api/v1/llm/runs/{id}/response
GET /api/v1/llm/runs/{id}
GET /api/v1/llm/runs/{id}/prompt
GET /api/v1/llm/runs/{id}/diff
POST /api/v1/llm/runs/{id}/apply
POST /api/v1/llm/runs/{id}/undo/{token}
GET /api/v1/llm/yours-assist
POST /api/v1/llm/yours-assist/undo
```

### `/mail`

```http
GET /api/v1/mail/inbound/failed
POST /api/v1/mail/inbound/failed/{id}/retry
POST /api/v1/mail/inbound/failed/retry-all
POST /api/v1/mail/inbound/failed/{id}/dismiss
GET /api/v1/mail/resend
POST /api/v1/mail/resend
DELETE /api/v1/mail/resend
PUT /api/v1/mail/resend/key
PUT /api/v1/mail/resend/address
PUT /api/v1/mail/resend/reader
POST /api/v1/mail/resend/webhook
```

### `/mailboxes`

```http
GET /api/v1/mailboxes
POST /api/v1/mailboxes
GET /api/v1/mailboxes/{id}
PATCH /api/v1/mailboxes/{id}
DELETE /api/v1/mailboxes/{id}
PUT /api/v1/mailboxes/{id}/reader
POST /api/v1/mailboxes/{id}/start-from-now
POST /api/v1/mailboxes/{id}/bring-in
POST /api/v1/mailboxes/{id}/test
PUT /api/v1/mailboxes/apps/{provider}
POST /api/v1/mailboxes/sign-in
GET /api/v1/mailboxes/sign-in/{id}
```

### `/me`

```http
GET /api/v1/me
PATCH /api/v1/me
POST /api/v1/me/sign-in-issued/dismiss
POST /api/v1/me/email/confirm
GET /api/v1/me/prefs
PATCH /api/v1/me/prefs
POST /api/v1/me/person-link/confirm
GET /api/v1/me/notifications
POST /api/v1/me/notifications/{id}/read
POST /api/v1/me/notifications/read-all
GET /api/v1/me/notification-prefs
PUT /api/v1/me/notification-prefs
GET /api/v1/me/notification-schedule
PUT /api/v1/me/notification-schedule
GET /api/v1/me/summaries
POST /api/v1/me/summaries/{ruleId}/send
PUT /api/v1/me/views/{pageId}/layout
DELETE /api/v1/me/views/{pageId}/layout
```

### `/meta`

```http
GET /api/v1/meta/placement
POST /api/v1/meta/relocate
```

### `/offline`

```http
GET /api/v1/offline/files
```

### `/onboarding`

```http
GET /api/v1/onboarding
POST /api/v1/onboarding/dismiss
```

### `/option-lists`

```http
GET /api/v1/option-lists
POST /api/v1/option-lists
GET /api/v1/option-lists/{key}
PATCH /api/v1/option-lists/{key}
DELETE /api/v1/option-lists/{key}
```

### `/pages`

```http
GET /api/v1/pages/{pageId}/board-changes
GET /api/v1/pages/{pageId}/board-changes/{changeId}/version
POST /api/v1/pages/{pageId}/board-changes/{changeId}/restore
POST /api/v1/pages/{pageId}/board-changes/{changeId}/undo
GET /api/v1/pages/{pageId}
PATCH /api/v1/pages/{pageId}
DELETE /api/v1/pages/{pageId}
PATCH /api/v1/pages/{pageId}/layout
GET /api/v1/pages
POST /api/v1/pages
GET /api/v1/pages/fit
GET /api/v1/pages/fit/new-table
PUT /api/v1/pages/nav-order
PATCH /api/v1/pages/{pageId}/config
POST /api/v1/pages/{pageId}/duplicate
GET /api/v1/pages/{pageId}/views
POST /api/v1/pages/{pageId}/views
PATCH /api/v1/pages/{pageId}/views/{viewId}
DELETE /api/v1/pages/{pageId}/views/{viewId}
```

### `/payments`

```http
GET /api/v1/payments/setup
POST /api/v1/payments/alarms/{id}/dismiss
PUT /api/v1/payments/services/{key}/modes/{mode}/fields/{field}
DELETE /api/v1/payments/services/{key}/modes/{mode}/fields/{field}
POST /api/v1/payments/services/{key}/modes/{mode}/check
PUT /api/v1/payments/services/{key}/path
PUT /api/v1/payments/services/{key}/stopped
PUT /api/v1/payments/services/{key}/live
POST /api/v1/payments/services/{key}/disconnect
GET /api/v1/payments/attempts/{id}/refund
POST /api/v1/payments/refunds
GET /api/v1/payments/memberships
PATCH /api/v1/payments/memberships/settings
GET /api/v1/payments/memberships/members
GET /api/v1/payments/memberships/member
POST /api/v1/payments/memberships/preview
POST /api/v1/payments/memberships/action
POST /api/v1/payments/memberships/end-every
GET /api/v1/payments/memberships/requests
GET /api/v1/payments/memberships/requests/count
GET /api/v1/payments/memberships/price-offers
POST /api/v1/payments/memberships/request
POST /api/v1/payments/memberships/checked
POST /api/v1/payments/memberships/rehearse
POST /api/v1/payments/memberships/trials-early
GET /api/v1/payments/activity
GET /api/v1/payments/activity/count
GET /api/v1/payments/activity.csv
POST /api/v1/payments/activity/attempts/{id}/check
POST /api/v1/payments/activity/attempts/{id}/record
POST /api/v1/payments/activity/refunds/{id}/check
GET /api/v1/payments/services/{key}/key-app
POST /api/v1/payments/links/{id}/email
POST /api/v1/payments/test-payments
GET /api/v1/payments/test-payments/{rowKey}
POST /api/v1/payments/panel
POST /api/v1/payments/panel/rows
POST /api/v1/payments/record-payment
POST /api/v1/payments/record-refund
GET /api/v1/payments/payables
POST /api/v1/payments/payables
POST /api/v1/payments/payables/check
PATCH /api/v1/payments/payables/{id}
DELETE /api/v1/payments/payables/{id}
GET /api/v1/payments/apps
POST /api/v1/payments/apps/switch
GET /api/v1/payments/rehearsal
PUT /api/v1/payments/rehearsal
GET /api/v1/payments/public-starts
POST /api/v1/payments/public-starts/resume
POST /api/v1/payments/terminal/charge
GET /api/v1/payments/terminal/charges/{id}
POST /api/v1/payments/terminal/charges/{id}/cancel
GET /api/v1/payments/terminal/readers
GET /api/v1/payments/readers
GET /api/v1/payments/readers/locations
POST /api/v1/payments/readers/pairing
POST /api/v1/payments/readers/pairing/finish
PATCH /api/v1/payments/readers/{id}
DELETE /api/v1/payments/readers/{id}
GET /api/v1/payments/hand-ways
PUT /api/v1/payments/hand-ways
GET /api/v1/payments/ways
PUT /api/v1/payments/ways/{source}/{method}
DELETE /api/v1/payments/ways/{source}/{method}
POST /api/v1/payments/ways/preview
GET /api/v1/payments/services/{source}/methods
POST /api/v1/payments/pay-page/logo
GET /api/v1/payments/pay-page
PUT /api/v1/payments/pay-page
GET /api/v1/payments/pay-address
PUT /api/v1/payments/pay-address
POST /api/v1/payments/links
POST /api/v1/payments/links/current
POST /api/v1/payments/links/{id}/revoke
```

### `/people`

```http
GET /api/v1/people
```

### `/permissions`

```http
GET /api/v1/permissions/catalog
```

### `/pin-codes`

```http
GET /api/v1/pin-codes
POST /api/v1/pin-codes/{who}/reset
GET /api/v1/pin-codes/mine
POST /api/v1/pin-codes/mine
```

### `/pin-devices`

```http
GET /api/v1/pin-devices
POST /api/v1/pin-devices
DELETE /api/v1/pin-devices/{id}
POST /api/v1/pin-devices/{id}/fine
```

### `/pin-noted`

```http
GET /api/v1/pin-noted
POST /api/v1/pin-noted/{id}/settle
POST /api/v1/pin-noted/close
```

### `/points`

```http
GET /api/v1/points
GET /api/v1/points/open
PUT /api/v1/points/installs/{install}/{point}
DELETE /api/v1/points/installs/{install}/{point}
```

### `/presence`

```http
GET /api/v1/presence
```

### `/privacy`

```http
GET /api/v1/privacy/records/classes
PUT /api/v1/privacy/records/server/{key}
PUT /api/v1/privacy/records/classes/{app}/{key}
GET /api/v1/privacy/records/people
GET /api/v1/privacy/records/holds
POST /api/v1/privacy/records/holds
POST /api/v1/privacy/records/holds/{id}/lift
GET /api/v1/privacy/records/log
POST /api/v1/privacy/records/log/export
GET /api/v1/privacy/records/sweep
POST /api/v1/privacy/records/sweep/retry
GET /api/v1/privacy/records/files-left
POST /api/v1/privacy/records/files-left/look
POST /api/v1/privacy/records/files-left/delete
GET /api/v1/privacy/records/files-left/{id}/picture
GET /api/v1/privacy/notice
PUT /api/v1/privacy/notice
GET /api/v1/privacy/notice/public
GET /api/v1/privacy/reach
GET /api/v1/privacy/websites
POST /api/v1/privacy/websites
GET /api/v1/privacy/embeds
GET /api/v1/privacy/app-names
POST /api/v1/privacy/websites/remove
POST /api/v1/privacy/websites/identity-key
GET /api/v1/privacy/postal-address
PUT /api/v1/privacy/postal-address
POST /api/v1/privacy/find
POST /api/v1/privacy/what-stays
GET /api/v1/privacy/keeping
PUT /api/v1/privacy/keeping
GET /api/v1/privacy/counting
PUT /api/v1/privacy/counting
GET /api/v1/privacy/exports
POST /api/v1/privacy/exports
GET /api/v1/privacy/exports/{id}
GET /api/v1/privacy/exports/{id}/download
POST /api/v1/privacy/erase/preview
POST /api/v1/privacy/erase
GET /api/v1/privacy/texts-left
POST /api/v1/privacy/texts-left
GET /api/v1/privacy/staff
POST /api/v1/privacy/staff/erase/preview
POST /api/v1/privacy/staff/erase
POST /api/v1/privacy/staff/exports
```

### `/project`

```http
GET /api/v1/project/status
POST /api/v1/project/resolve
GET /api/v1/project/export
GET /api/v1/project/actions
POST /api/v1/project/actions/{id}
GET /api/v1/project/overview
GET /api/v1/project/client/{*}
GET /api/v1/project/apps/{key}/removals
POST /api/v1/project/apps/{key}/removals
GET /api/v1/project/apps/{key}/public-access
POST /api/v1/project/apps/{key}/public-access
POST /api/v1/project/apps/{key}/pack
GET /api/v1/project/apps/{key}/pack/{version}
```

### `/public`

```http
GET /api/v1/public/config
GET /api/v1/public/records/{ref}
POST /api/v1/public/records/{ref}
GET /api/v1/public/availability/{ref}
GET /api/v1/public/records/{ref}/{id}
PUT /api/v1/public/records/{ref}/{id}
PATCH /api/v1/public/records/{ref}/{id}
DELETE /api/v1/public/records/{ref}/{id}
GET /api/v1/public/payments/available
POST /api/v1/public/payments/start
GET /api/v1/public/payments/state
POST /api/v1/public/records/{ref}/dry-run
POST /api/v1/public/records/{ref}/{id}/dry-run
POST /api/v1/public/records/{ref}/batch
POST /api/v1/public/claim
POST /api/v1/public/claim/code
POST /api/v1/public/claim/verify
POST /api/v1/public/claim/token
POST /api/v1/public/claim/row-confirm/peek
POST /api/v1/public/claim/row-confirm/take
POST /api/v1/public/claim/row-link/renew
POST /api/v1/public/claim/link
POST /api/v1/public/claim/link/resend
POST /api/v1/public/claim/link/peek
POST /api/v1/public/claim/link/verify
GET /api/v1/public/files/{ref}/{rowId}/{column}
POST /api/v1/public/picture-links/{ref}
GET /api/v1/public/member-pictures/{*}
POST /api/v1/public/media/{ref}/{rowId}/{column}
GET /api/v1/public/media/{*}
GET /api/v1/public/media/positions
PUT /api/v1/public/media/positions
POST /api/v1/public/uploads
GET /api/v1/public/desk/requests
POST /api/v1/public/desk/requests
GET /api/v1/public/desk/requests/{code}
POST /api/v1/public/desk/requests/{code}/reply
POST /api/v1/public/desk/requests/{code}/solve
POST /api/v1/public/desk/requests/{code}/reopen
POST /api/v1/public/desk/requests/confirm-again
POST /api/v1/public/desk/requests/withdraw
GET /api/v1/public/desk/requests/{code}/files/{id}
GET /api/v1/public/desk/help/files/{id}
GET /api/v1/public/desk/help/search
GET /api/v1/public/desk/help/popular
GET /api/v1/public/pictures/{keyId}/{ref}/{rowId}/{column}/{fileId}
GET /api/v1/public/assets/{keyId}/{ref}/{rowId}/{column}/{fileId}
GET /api/v1/public/add-ons/{key}/settings
GET /api/v1/public/challenge
POST /api/v1/public/documents/render
GET /api/v1/public/documents
GET /api/v1/public/documents/{id}
GET /api/v1/public/documents/{id}/content
POST /api/v1/public/documents/{id}/email
GET /api/v1/public/records/{ref}/{id}/quiz
POST /api/v1/public/records/{ref}/{id}/quiz/attempts
GET /api/v1/public/records/{ref}/{id}/quiz/attempts/{n}
PUT /api/v1/public/records/{ref}/{id}/quiz/attempts/{n}/answers
POST /api/v1/public/records/{ref}/{id}/quiz/attempts/{n}/hand-in
GET /api/v1/public/records/{ref}/{id}/quiz/attempts/{n}/result
GET /api/v1/public/passes/{id}
POST /api/v1/public/passes/enter
GET /api/v1/public/health
PUT /api/v1/public/health
DELETE /api/v1/public/health
POST /api/v1/public/health/agree
POST /api/v1/public/health/confirm
POST /api/v1/public/desk/files
GET /api/v1/public/proofs/{table}/{id}
POST /api/v1/public/proofs/{table}/{id}
DELETE /api/v1/public/proofs/{table}/{id}
GET /api/v1/public/guardians
POST /api/v1/public/guardians/{id}/prove
POST /api/v1/public/guardians/{id}/accept
POST /api/v1/public/guardians/{id}/end
GET /api/v1/public/age
POST /api/v1/public/age
POST /api/v1/public/guardians/children
POST /api/v1/public/guardians/children/{key}/login
DELETE /api/v1/public/guardians/children/{key}/login
POST /api/v1/public/guardians/invites
POST /api/v1/public/seats/{ref}/{id}/remove
POST /api/v1/public/seats/{ref}/{id}/take
POST /api/v1/public/enrol/{ref}/{id}
GET /api/v1/public/book/{ref}/mine
GET /api/v1/public/book/{ref}/{session}
POST /api/v1/public/book/{ref}/{session}
POST /api/v1/public/book/{ref}/{session}/cancel
GET /api/v1/public/book/{ref}/waiting
GET /api/v1/public/book/{ref}/me
POST /api/v1/public/book/{ref}/{session}/wait
DELETE /api/v1/public/book/{ref}/{session}/wait
GET /api/v1/public/calendar-feed
DELETE /api/v1/public/calendar-feed
POST /api/v1/public/calendar-feed/renew
GET /api/v1/public/memberships/available
POST /api/v1/public/memberships/start
POST /api/v1/public/memberships/cancel-form
GET /api/v1/public/memberships/mine
POST /api/v1/public/memberships/pay
POST /api/v1/public/memberships/cancel
POST /api/v1/public/memberships/undo-cancel
POST /api/v1/public/memberships/manage
POST /api/v1/public/memberships/change
POST /api/v1/public/memberships/preview
POST /api/v1/public/memberships/join
POST /api/v1/public/memberships/pause-preview
POST /api/v1/public/memberships/pause
POST /api/v1/public/memberships/resume
POST /api/v1/public/memberships/withdraw
POST /api/v1/public/memberships/accept-price
GET /api/v1/public/texts/standing
GET /api/v1/public/texts
POST /api/v1/public/session/revoke-all
POST /api/v1/public/session/renew
POST /api/v1/public/session/alive
GET /api/v1/public/session/devices
DELETE /api/v1/public/session/devices/{id}
GET /api/v1/public/account/data
DELETE /api/v1/public/account
POST /api/v1/public/records/{ref}/{id}/withdraw
POST /api/v1/public/records/{ref}/{id}/new-link
GET /api/v1/public/records/{ref}/{id}/review
POST /api/v1/public/records/{ref}/{id}/review
POST /api/v1/public/review-link
POST /api/v1/public/review-link/take
GET /api/v1/public/records/{ref}/{id}/calendar
GET /api/v1/public/session
DELETE /api/v1/public/session
GET /api/v1/public/legal
GET /api/v1/public/legal/versions/{number}
```

### `/public-api`

```http
GET /api/v1/public-api
PUT /api/v1/public-api
GET /api/v1/public-api/stats
```

### `/public-endpoints`

```http
GET /api/v1/public-endpoints
POST /api/v1/public-endpoints/check
PUT /api/v1/public-endpoints/{connectionId}/{ref}
DELETE /api/v1/public-endpoints/{connectionId}/{ref}
POST /api/v1/public-endpoints/{connectionId}/{ref}/rename
```

### `/public-keys`

```http
GET /api/v1/public-keys
POST /api/v1/public-keys
GET /api/v1/public-keys/{id}/reveal
POST /api/v1/public-keys/{id}/rotate
PUT /api/v1/public-keys/{id}/classrooms
DELETE /api/v1/public-keys/{id}
```

### `/public-scopes`

```http
GET /api/v1/public-scopes
POST /api/v1/public-scopes
PATCH /api/v1/public-scopes/{id}
DELETE /api/v1/public-scopes/{id}
```

### `/quiz-attempts`

```http
GET /api/v1/quiz-attempts/{connectionId}/{table}/{id}
PUT /api/v1/quiz-attempts/{connectionId}/{table}/{id}/grades
```

### `/quiz-keys`

```http
GET /api/v1/quiz-keys/{connectionId}/{addOn}/{form}
PUT /api/v1/quiz-keys/{connectionId}/{addOn}/{form}
```

### `/readyz`

```http
GET /api/v1/readyz
```

### `/report-documents`

```http
GET /api/v1/report-documents
POST /api/v1/report-documents
GET /api/v1/report-documents/starters
GET /api/v1/report-documents/{id}
PUT /api/v1/report-documents/{id}
PATCH /api/v1/report-documents/{id}
DELETE /api/v1/report-documents/{id}
POST /api/v1/report-documents/{id}/duplicate
POST /api/v1/report-documents/{id}/from-template
```

### `/reviews`

```http
GET /api/v1/reviews/{connectionId}/{table}/holds
POST /api/v1/reviews/{connectionId}/{table}/{id}/delete
```

### `/roles`

```http
GET /api/v1/roles
POST /api/v1/roles
GET /api/v1/roles/grantable
PATCH /api/v1/roles/{id}
DELETE /api/v1/roles/{id}
GET /api/v1/roles/{id}/permissions
PUT /api/v1/roles/{id}/permissions
POST /api/v1/roles/rows/preview
GET /api/v1/roles/{id}/rows
```

### `/scheduled-reports`

```http
GET /api/v1/scheduled-reports
POST /api/v1/scheduled-reports
PATCH /api/v1/scheduled-reports/{id}
DELETE /api/v1/scheduled-reports/{id}
POST /api/v1/scheduled-reports/board-preview
```

### `/schema-import`

```http
POST /api/v1/schema-import/parse
```

### `/search`

```http
GET /api/v1/search
```

### `/settings`

```http
GET /api/v1/settings/defaults
PUT /api/v1/settings/defaults
GET /api/v1/settings/workspace
PUT /api/v1/settings/branding
GET /api/v1/settings/security
PUT /api/v1/settings/security
GET /api/v1/settings/telemetry
PUT /api/v1/settings/telemetry
GET /api/v1/settings/maps
PUT /api/v1/settings/maps
GET /api/v1/settings/media
PUT /api/v1/settings/media
GET /api/v1/settings/email
PUT /api/v1/settings/email
GET /api/v1/settings/email/waiting
GET /api/v1/settings/error-reports
GET /api/v1/settings/local-databases
PUT /api/v1/settings/local-databases
POST /api/v1/settings/email/sign-in
GET /api/v1/settings/email/sign-in/{id}
```

### `/setup`

```http
GET /api/v1/setup/state
POST /api/v1/setup/token
POST /api/v1/setup/super-admin
POST /api/v1/setup/probe
POST /api/v1/setup/adopt
```

### `/sites`

```http
GET /api/v1/sites/{app}
```

### `/sms`

```http
GET /api/v1/sms/setup
GET /api/v1/sms/reply-address
PUT /api/v1/sms/account
DELETE /api/v1/sms/account
PUT /api/v1/sms/sending
POST /api/v1/sms/check
POST /api/v1/sms/test
GET /api/v1/sms/sending-limits
PUT /api/v1/sms/sending-limits
GET /api/v1/sms/deliveries
POST /api/v1/sms/deliveries/{id}/settle
GET /api/v1/sms/inbound/failed
POST /api/v1/sms/inbound/failed/{id}/retry
POST /api/v1/sms/inbound/failed/retry-all
POST /api/v1/sms/inbound/failed/{id}/dismiss
GET /api/v1/sms/stop-list
POST /api/v1/sms/stop-list
POST /api/v1/sms/stop-list/lookup
DELETE /api/v1/sms/stop-list/{id}
POST /api/v1/sms/stop-list/{id}/lift-erased
GET /api/v1/sms/text-templates
PUT /api/v1/sms/text-templates/{key}/{locale}
DELETE /api/v1/sms/text-templates/{key}/{locale}
GET /api/v1/sms/marketing/setup
POST /api/v1/sms/marketing/preview
POST /api/v1/sms/marketing/preview/people
GET /api/v1/sms/marketing/runs
POST /api/v1/sms/marketing/runs
GET /api/v1/sms/marketing/runs/{id}
GET /api/v1/sms/marketing/runs/{id}/people
POST /api/v1/sms/marketing/runs/{id}/cancel
GET /api/v1/sms/marketing/consent
POST /api/v1/sms/marketing/consent
POST /api/v1/sms/marketing/consent/confirm-request
POST /api/v1/sms/marketing/consent/confirm-in-person
```

### `/status-answers`

```http
GET /api/v1/status-answers
POST /api/v1/status-answers
```

### `/status-links`

```http
GET /api/v1/status-links/pages
POST /api/v1/status-links
POST /api/v1/status-links/renew
POST /api/v1/status-links/end
GET /api/v1/status-links/copies
GET /api/v1/status-links/copied-by/{user}
POST /api/v1/status-links/copied-by/{user}/end
```

### `/storage`

```http
GET /api/v1/storage/destinations
POST /api/v1/storage/destinations
PATCH /api/v1/storage/destinations/{id}
DELETE /api/v1/storage/destinations/{id}
POST /api/v1/storage/destinations/{id}/test
POST /api/v1/storage/destinations/test
POST /api/v1/storage/destinations/{id}/default
GET /api/v1/storage/scanner
PUT /api/v1/storage/scanner
DELETE /api/v1/storage/scanner
GET /api/v1/storage/scanner/health
POST /api/v1/storage/scanner/test
POST /api/v1/storage/migrate
```

### `/surfaces`

```http
GET /api/v1/surfaces
PUT /api/v1/surfaces/{appKey}/placement
PUT /api/v1/surfaces/{appKey}/name
PUT /api/v1/surfaces/{appKey}/connection
PUT /api/v1/surfaces/instances
PUT /api/v1/surfaces/domains
GET /api/v1/surfaces/{appKey}/customer-surfaces
PUT /api/v1/surfaces/{appKey}/customer-surfaces
POST /api/v1/surfaces/{appKey}/customer-surfaces/{surface}/preview
PUT /api/v1/surfaces/{appKey}/customer-surfaces/{surface}/skin-draft
GET /api/v1/surfaces/{appKey}/customer-surfaces/{surface}/members
POST /api/v1/surfaces/{appKey}/customer-surfaces/{surface}/members
DELETE /api/v1/surfaces/{appKey}/customer-surfaces/{surface}/members/{id}
```

### `/system`

```http
GET /api/v1/system/info
GET /api/v1/system/size-caps
```

### `/teams`

```http
GET /api/v1/teams
POST /api/v1/teams
PATCH /api/v1/teams/{id}
DELETE /api/v1/teams/{id}
PUT /api/v1/teams/{id}/members/{userId}
DELETE /api/v1/teams/{id}/members/{userId}
```

### `/templates`

```http
GET /api/v1/templates/catalog/{key}/{version}
GET /api/v1/templates/catalog
PUT /api/v1/templates/catalog
```

### `/texts`

```http
GET /api/v1/texts/threads
GET /api/v1/texts/threads/{id}
POST /api/v1/texts/threads/{id}/replies
POST /api/v1/texts/threads/{id}/read
GET /api/v1/texts/replies
PUT /api/v1/texts/replies/{app}
GET /api/v1/texts/ready
GET /api/v1/texts/consent
POST /api/v1/texts/consent
POST /api/v1/texts/send
```

### `/users`

```http
POST /api/v1/users/{id}/roles
PUT /api/v1/users/{id}/roles
DELETE /api/v1/users/{id}/roles/{roleId}
GET /api/v1/users/{id}/rows
POST /api/v1/users/{id}/rows/hand-over
GET /api/v1/users
POST /api/v1/users
GET /api/v1/users/{id}
PATCH /api/v1/users/{id}
DELETE /api/v1/users/{id}
POST /api/v1/users/{id}/invite/resend
```

### `/video`

```http
POST /api/v1/video/uploads
POST /api/v1/video/from-file
GET /api/v1/video/assets/{id}
```

### `/views`

```http
GET /api/v1/views
```

### `/widget-data`

```http
POST /api/v1/widget-data/query
POST /api/v1/widget-data/link-filters
POST /api/v1/widget-data/batch
```

### `/words`

```http
GET /api/v1/words/{addOn}/{wordsId}
```

### `/workspaces`

```http
POST /api/v1/workspaces/{id}/save/plan
POST /api/v1/workspaces/{id}/save
GET /api/v1/workspaces/save/{id}/file
GET /api/v1/workspaces
POST /api/v1/workspaces
PATCH /api/v1/workspaces/{id}
DELETE /api/v1/workspaces/{id}
PUT /api/v1/workspaces/order
GET /api/v1/workspaces/{id}/delete-plan
GET /api/v1/workspaces/sender-domains
PUT /api/v1/workspaces/{id}/sender
DELETE /api/v1/workspaces/{id}/sender
```

<!-- END GENERATED: operations -->

## The operator endpoint

Three routes are not served under the public address at all, and so are in
neither the list above nor the OpenAPI document. They answer only on the
operator's own listener (`ADMINIUM_OPERATOR_LISTEN`), and only
`Authorization: Bearer <ADMINIUM_OPERATOR_TOKEN>`; the public listener answers
`404` for them:

| | |
|---|---|
| `GET /api/v1/operator/status` | Disk used, mail and AI spent, the Super Admins' last 20 sign-ins (time and address), the last sign-in, and whether the public pages are hidden |
| `POST /api/v1/operator/public-pages` | `{ "hidden": true, "reason": "…" }` hides every public page at once (404 on every host); `{ "hidden": false }` shows them again |
| `GET /api/v1/operator/public-content` | What the instance serves to anybody: every customer side's files, with their text, and every live form's fields |
| `POST /api/v1/operator/reinstall` | Downloads again every installed catalog app and add-on whose files are not on this server (after a restore, say), at its installed version and checked as Admin's Download checks it; answers what came back, what was already here, and what failed and why |
| `GET /api/v1/operator/packages` | With `ADMINIUM_PACKAGE_REVIEW=operator`: the packages held for the operator's check and the verdicts given (`?state=pending`) |
| `POST /api/v1/operator/packages/<id>/verdict` | `pass` or `refuse` (with a reason) one held package, naming the `sha512` that was read |
| `POST /api/v1/operator/packages/<id>/preview` | A one-use ticket that opens a held skin on the preview's address, as a visitor would |

They are for whoever runs the server, not for the people who use it, and a
client generated from the published spec could never reach them, so they are
documented by hand: [The operator endpoint](/self-hosting/operator-endpoint/).

## Records with their rows, quotes and retries

The staff side of the API, under `/api/v1/data/{connectionId}/{table}`, answers a session cookie
or an API key. What a desk needs to take a booking or an order in one save is below: a record with
its child rows, a quote before the save, a check of the price shown, a retry that finds its first
save, and the counts and nights a desk screen reads. Refusals use the envelope and codes in
[Errors](/reference/errors/). The rules an app declares for these are in the manifest reference,
under [Dry runs, price checks and retries](/reference/manifest/#dry-runs-price-checks-and-retries).

### A record with its child rows

`POST /api/v1/data/{connectionId}/{table}` takes `children` beside `values`: the rows below the
record, keyed by relation id (`model.relations[].id` in `GET /api/v1/connections/{id}/schema`), or
by the short name the app that made the child table gives it (`quote_lines`, or `crm:quote_lines`
for another manifest's) when that table has exactly one link to the record's. A short name is
turned into its relation before anything is judged, so its rows meet every grant, limit
(`creatable`, `writable`, the rows a role reaches) and rule (`linkable`) a list named by its
relation meets; a short name for a table with no link, or two, is refused as a relation that is not
there, and two names for one list are refused. The same holds for a row's own `children`, against
its table, and on `PATCH` and the dry runs (Adminium 0.3.35). Each
row is `{ key?, values, children? }`, two levels at most and up to 1,000 rows per list, and 1,000
below one create in all (the public API's creates take 200). A row's own
`children` hold `{ values }` rows only. Every row is written in one transaction, or none; totals
are settled from the bottom up, and the reply is the record as stored.

```json
{
  "values": { "customer_name": "Ada Park", "pickup_at": "2026-10-02T18:30:00Z" },
  "children": {
    "<order lines relation id>": [
      {
        "values": { "menu_item_id": 12, "qty": 2 },
        "children": { "<line options relation id>": [{ "values": { "option_id": 4 } }] }
      }
    ]
  }
}
```

```json
{ "data": { "id": 981, "customer_name": "Ada Park", "total": "31.50" }, "undoToken": "…" }
```

The rows are held to what the app's public create entries on the table declare: a row's values
agree with its parent's (no more guests than the room sleeps), and each list stays within its least
and most. A refusal about one row names it in `details`: `relation` and `row`, and `under` for a
row one level further down. Rows below a child row are refused `422` when a table of the write
runs a before hook. On `PATCH`, a row with a `key` is changed, a row without one is added, a
row the list leaves out is removed, and `[]` empties the list; rows below a child row come with a
new record only.

### When the write happened

`occurredAt` on a `POST` or a `PATCH` is the time the thing really happened, as a staff device
says: a door scan made offline and sent later. It is an ISO instant with an offset, at most six
hours in the past and at most 60 seconds ahead (a time ahead is taken as now). A signed-in user or
an API key may send it. Anything else is refused `422` `VALIDATION_FAILED` with
`fields.occurredAt` (`out-of-range`). The write judges its own rules by that time, so a stamp
says when the scan was made and a window open then lets it through. Limits shared with other
writers still count on the server's clock. The audit row keeps the time sent as
`changes.occurredAt`, beside the time it arrived.

```json
{ "values": { "status": "admitted" }, "occurredAt": "2026-10-02T19:04:12+02:00" }
```

### Quotes of a create and a change

`POST …/{table}/dry-run` tries a create with its child rows. `POST …/{table}/{recordId}/dry-run`
tries a change of one record. Each works out every figure the save would, refuses what the save
would refuse, and keeps nothing: the write is rolled back, nothing is announced, no number from a
series is taken, and no code the save would make is shown. A create quote needs the table's create
permission. A change quote needs update.

The create quote takes the create's `values` and `children`. The change quote takes `values`,
`children` (one level) and `from`. Its own places are left out of the limits it is judged
against, so a full house still quotes a stay's own dates. It takes no named lock; like any
update, it holds its own row until it rolls back.

```json
{ "values": { "depart": "2026-08-08" } }
```

```json
{
  "data": { "id": 412, "depart": "2026-08-08", "room_total": "875.00", "total": "953.75" },
  "children": {},
  "nights": [
    { "date": "2026-08-03", "rate": "170.00", "base": "150.00", "tags": ["August"] },
    { "date": "2026-08-07", "rate": "195.00", "base": "150.00", "tags": ["Weekend", "August"] }
  ]
}
```

`children` holds, per relation the request sent, each row as the save would leave it:
`{ "<relation id>": [{ "data": {…} }] }`. A create quote's rows carry their own `children` one
level down. `nights` is there only for a row
[priced by the night](/reference/manifest/#prices-by-the-night): each night's `rate`, the `base`
before what was added, and the `tags` naming what was added. It is left out for a caller who
cannot read the priced column or a column the price rule reads (its dates, its rates). The change
quote also refuses `404` for a record that is not there, `422` for rows below a child row, and
`422` naming the relation for a list whose table runs a before hook, because a quote runs none.

### Checking the price shown

`expect: { total, column? }` on a create or a `PATCH` saves only at the price the desk showed.
`total` is a decimal string. The figure is compared on the record as the save leaves it, totals
settled, inside the transaction. A different figure refuses the save `409` `PRICE_CHANGED`,
with `details.column` and `details.total` (the figure it would have saved), and nothing is kept.

```json
{ "values": { "depart": "2026-08-06" }, "expect": { "total": "495.95" } }
```

Without `column`, the figure is the one the app's public create or change entries on the table
check. `column` may name another money column. The column must be one the caller may read (`403`
otherwise) and must hold a number: a text column, an unknown one, or no column at all is refused
`422` with `fields.expect`. A price check is also refused `422` with `repeat`, and on a create
whose child or link table runs a before hook.

### A retry that finds its first save

`clientKey` on a create is a key the form mints for this save, 22 to 64 letters, digits, `-` or
`_`. Sent again after a reply that never came, it answers the record the first save made, with
`200` and no undo, instead of making a second one. The values of the retry are not applied. Two
sent at once make one record.

```json
{ "data": { "id": 981, "first_name": "Zoe" }, "undoToken": null, "replayed": true }
```

The table must keep a retry key: the column the app's public create entries keep a guest's key
in, or, on a table no guest creates rows of (a desk's payments), a column the app marks
[`retryKey`](/reference/manifest/#column-rules). The key is stored there as a keyed hash, never as sent, and per person: another user's same
key makes another record, and a guest's key never finds a desk's. A key of the wrong form, a
table that keeps none, or a key sent with `repeat` is refused `422` with `fields.clientKey`.

A table whose rows take a resource for a time (a [booking](/reference/manifest/#booking), a
cover) takes a keyed create of one row like any other: the row is placed under the rule's lock,
and a retry answers it. The key is no way round the rule: a second key for a time that is taken
is refused `409` `BOOKING_TAKEN`, as a create with no key is. With `children` such a create is
refused `409` (`details.reason: "CAPACITY_ONE_AT_A_TIME"`): those rows are written one at a time.

### The state a form loaded, and undo

On a table with [states](/reference/manifest/#states), `from` on a `PATCH` names the state the
form loaded the row in. The change is made only while the row is still there. A row another screen
moved on since is refused `409` `STATE_MOVE_REFUSED`, with `details.column`, `from` (where the
row is now), `to` and `named`. `from` on a table without states is refused `422` with
`fields.from`.

```json
{ "values": { "status": "preparing" }, "from": "ready" }
```

A bulk update (`POST …/{table}/bulk`) takes `from` too: every row must still be in that state, or
the whole write is refused `409` `STATE_MOVE_REFUSED`, naming the row by `details.id`, and nothing
is written. A show's live orders are cancelled in a few writes this way, one per state they were
seen in, rather than one request per order.

### The values a form loaded

`seen` on a `PATCH` names up to 16 plain columns as the form loaded them. The change is made only
while each still holds that value: two door phones ticking one party's arrivals, or two people
editing one note, cannot both write over what they did not see. A row that moved is refused `409`
`ROW_CHANGED`, with `details.column`, `expected` and `retry: true`; read the row again and decide.
A column the caller may not read is refused as it would be in `values`.

```json
{ "values": { "arrived": 3 }, "seen": { "arrived": 2 } }
```

A change of a row that moves through states usually gets `undoToken: null`: an undo would put the
state back with no rules. The exception is a change that was a status move alone (with the stamps
the move wrote), on a table whose states list a move marked `undo` the other way. Its token is
given, and `POST /api/v1/data/undo/{token}` makes that listed move, naming the state the change
left, so it is judged, stamped and announced like any move. A move marked `undo` is made only
by a write that names `from`; without it, it is refused `409` `STATE_MOVE_REFUSED` with
`details.undo: true`. See [Undo of a move](/reference/manifest/#undo-of-a-move).

### A limit's counts

`GET …/{table}/capacity-counts` answers one of the table's
[limits](/reference/manifest/#capacity) as a desk sees it: each pool's size, what is taken, what
holds keep, and what is left. It is counted as the write path counts, with no lock, and with none
of a guest's filters: no notice, pause or sales window hides a pool. A pool made smaller after it
was sold can show less than nothing left.

| Parameter | Rule |
|---|---|
| `rule` | Which limit, `0` to `2`. Default `0`. |
| `date` | One day, `YYYY-MM-DD`: a slot limit's day, or a parent limit that counts by day. |
| `from`, `days` | A strip: up to 31 days for a slot limit, up to 62 nights for a night limit. |
| `under`, `value` | A parent limit: the pools' rows whose column `under` holds `value` (an event's ticket types). |
| `values` | With `under`: up to 50 values, comma-separated (a page of events), in one ask. Each row then says the value it is under (`under`). |
| `ids` | A parent or night limit: pool row ids, comma-separated. Up to 500 pool rows are counted in one ask. |

A slot limit takes `date` or `from` and `days`. A parent limit takes `ids` or `under` and `value`,
with `date` when it counts by day. A night limit takes `from` and `days`, and every pool when
`ids` is absent. A form its kind does not take, or a `rule` the table does not have, is refused
`422` `VALIDATION_FAILED`; a table with no limit is `404`.

```http
GET /api/v1/data/{connectionId}/{table}/capacity-counts?under=event_id&value=42
```

```json
{
  "data": {
    "kind": "parent",
    "rows": [{ "id": "7", "size": 200, "taken": 143, "held": 6, "left": 51, "also": [] }]
  }
}
```

A slot limit's rows are `{ time, size, taken, held }` for one day (`paused` or `closed` when so),
or `{ date, size, taken, held }` per day of a strip. A parent limit's rows carry `kept` when it
keeps places back for a waitlist, and `also`, the wider pools the row takes from. A night limit's
rows are `{ pool, date, size, outOfService, taken, held, left }` per pool and night, where
`size` already leaves out the rooms out of service. It needs the table's read grant, read access
to the pools' tables (`403` `TABLE_FORBIDDEN`), and the rule's columns and any `under` column
readable unmasked (`403`).

### A row's nights

`GET …/{table}/{recordId}/nightly` spells out a row priced by the night: each night with its
rate, priced from the rates as they are now. `column` may name the priced column, and only that
one.

```json
{
  "data": {
    "column": "room_total",
    "nights": [
      { "date": "2026-08-03", "rate": "170.00", "base": "150.00", "tags": ["August"], "qty": "1", "amount": "170.00" },
      { "date": "2026-08-04", "rate": "170.00", "base": "150.00", "tags": ["August"], "qty": "1", "amount": "170.00" }
    ],
    "total": "340.00",
    "stale": false
  }
}
```

When the rates changed after the row was priced, the nights no longer add up to the stored
figure. The reply is then `stale: true` with one line for them all: the first night's date, the
number of nights as `qty`, no rate, and the stored figure as `amount`. A table with no price by the
night is `404`. A caller who may not read the priced column or a column the price rule reads is
refused `403` `COLUMN_FORBIDDEN`.

## The public API for app pages

The routes under `/api/v1/public/*` answer a public key (`adm_pub_…`) and, for a guest who has
found or signed in as themselves, a session sent in `x-adminium-public-session`. Errors here are
`{ error: { code, params?, message } }`, and the `code` is the contract. What each entry allows is
declared in the app's [public access](/reference/manifest/#public-access) and listed by
`GET /public/config`. The client library's method is named where there is one.

### A create with its rows

`POST /public/records/{ref}` takes `children` beside `values`: the rows below the new one, by the
names `refs[ref].children` lists in the config, two levels at most and 200 rows per list. It
writes every row or none (`createTree` in the client).

```json
{
  "values": { "name": "Ada Park", "email": "ada@example.com", "client_key": "V1StGXR8_Z5jdHi6B-myT3Kq9wLp0aZxQ" },
  "children": {
    "lines": [{ "values": { "item_id": 12, "qty": 2 }, "children": { "options": [{ "values": { "option_id": 4 } }] } }]
  },
  "expect": { "total": "31.50" }
}
```

```json
{
  "data": { "id": 981, "total": "31.50" },
  "children": { "lines": [{ "data": { "item_id": 12, "qty": 2 }, "children": { "options": [{ "data": { "option_id": 4 } }] } }] },
  "rank": 3,
  "link": { "key": "link", "token": "…", "session": "adm_pubs_…", "expiresAt": 1790000000000 }
}
```

- **`expect`** is `{ total }`, the price the guest was shown. A different figure is refused `409`
  `PUBLIC_PRICE_CHANGED`, with `params.total` and `params.lines`, and nothing is written. On an
  entry that checks no price it is refused `400` `PUBLIC_WRITE_REFUSED`. `PATCH` takes it too.
- **The retry key** travels in `values`, in the column the entry names as its `clientKey`: 22 to 64
  letters, digits, `-` or `_` (`newClientKey()` mints one). Stored as a keyed hash, it makes a
  second send of the same order answer `200` with `data`, `children` and `replayed: true`, and no
  `link`. A key of the wrong form is refused `400` `PUBLIC_WRITE_REFUSED` with
  `params.reason: "format"`. A retry replays even after the app's switch for the entry was turned
  off. Any other create is then refused `403` `PUBLIC_SWITCHED_OFF`.
- **`rank`** is there on an entry that ranks: how many matching rows come at or before the new one.
- **`link`** is the new row's own link, answered once, on an entry that gives one: the key it opens
  through, the code for the page's URL fragment, and a session already open on the row.
- **`replaces`** is the own-link session of a hold this create lets go in the same write, so a
  changed checkout does not hold its places twice.

### Public quotes of a create and a change

`POST /public/records/{ref}/dry-run` tries the same create and keeps nothing (`quote` in the
client). It takes `values`, `children` and `replaces`, where the hold named is judged as let go.
The entry must declare `dryRun: true`; otherwise the route answers `404` `PUBLIC_REF_NOT_FOUND`.
A quote costs a read, not a write, and needs no proof of work. It may come before the guest has
typed their details, and it shows figures only: no retry key, no running number, no code.

```json
{
  "data": { "subtotal": "28.90", "tax": "2.60", "total": "31.50" },
  "children": { "lines": [{ "data": { "unit_price": "12.50", "line_total": "25.00" } }] },
  "capacity": [{ "pool": "12", "state": "available", "at": "2026-10-02" }],
  "exact": true
}
```

`exact` is `false` when a before hook runs on a table of the write. A quote runs none, so the
save may come out otherwise. `nights` is added for a row priced by the night.

`POST /public/records/{ref}/{id}/dry-run` tries a change of the guest's own row: `{ values }` in,
`{ data, exact, nights?, children? }` out (`quoteChange` in the client, which answers
`{ data, exact, nights }`). `data` is the row as the change would leave it, with the stamps and
totals the change would decide. `children` holds the rows below it that the change moves (the
extras that follow a stay's nights and guests), under each child entry on the key that is read
with this row as its parent, shown as that entry shows them. The entry must declare `dryRun: true`
and allow the change.

### A row's own link, made again

`POST /public/records/{ref}/{id}/new-link` makes a row's own link again for its signed-in person
(`newLink` in the client). The old link stops opening the row, every session it opened ends, and
the new link is emailed as the app's own message. The reply is `202` with `{ "data": {} }`; the
new code never comes back here. The entry must declare `newLink`.

It needs a verified session of a person signed in by email. A row's own link, a `lookup` session,
another person's row and a row that is not there all get the same `404` `PUBLIC_REF_NOT_FOUND`.
A second ask within 60 seconds changes nothing and answers `202`. Once five new links were made for
one row in a day, the next ask is refused `409` `PUBLIC_LIMIT_REACHED`. When no email can be sent, it is refused `503`
`PUBLIC_CODE_UNAVAILABLE` before the old link is stopped.

On an entry opened by a row's own link, the same route makes another own link of that row again
(the confirm link of a confirmation email, "Send it again"), with the session the row's own link
opened. The email goes to the row's own address; the asking session stays open. When the entry's
`newLink.when` does not hold for the row, or that link is stopped, the ask is refused `409`
`PUBLIC_WRITE_REFUSED`, and nothing is made, sent or counted. Such asks are limited to 5 a day per row
and 5 a day per mailbox over the table (`409` `PUBLIC_LIMIT_REACHED`). The email is queued in the same
transaction as the new code: when it cannot be, nothing is made and nothing counted. See
[Identity and own links](/guides/apps/identity-and-own-links/).

### Signing out, and deleting details

| Route | Client | What it does |
|---|---|---|
| `DELETE /public/session` | `signOut` | Ends this session. Always `200` `{ "data": {} }`. |
| `POST /public/session/revoke-all` | `signOutEverywhere` | Ends every session of the person, this one too, and takes back every sign-in link still open to their address. |
| `DELETE /public/account` | `forgetMe` | Deletes the person's details, then ends every session and sends the old address one last email. |
| `POST /public/session/renew` | `resume` | "Keep me signed in": the device token (`{ "device": "adm_dev_…" }`, no session) for a new short session and a new device token; the old token is spent. `401` `PUBLIC_DEVICE_SIGNED_OUT` once the device is signed out, `409` `PUBLIC_DEVICE_RACED` when another tab renewed it a moment ago. |
| `POST /public/session/alive` | `keepAlive` | Keeps this session, and the device it came from, alive while the page sends nothing else. `401` `PUBLIC_SESSION_REQUIRED` with no session. |
| `GET /public/session/devices` | `devices` | The devices the person is kept signed in on: `id`, `label`, `signedInAt`, `lastUsedAt`, `expiresAt`, `current`. |
| `DELETE /public/session/devices/:id` | `endDevice` | Signs one device out, with every session it minted. Another person's device is `404`. |
| `GET /public/account/data` | `downloadMyData` | The person's own data, as a `.zip` (Adminium 0.4.0-rc.17): on an identity entry with `download`, else `403` `PUBLIC_CLAIM_UNAVAILABLE`. Needs a mailbox proved in the last ten minutes, as `DELETE /public/account` does. See [Download my data](/reference/manifest/#download-my-data). |

`DELETE /public/session` with `{ "device": "adm_dev_…" }` signs that device out too. A device token
comes only from a sign-in that ticked "keep me signed in" (`remember: true` on
`/public/claim/link/verify`, where `/public/config` says `claim.remember`); see
[Identity and own links](/guides/apps/identity-and-own-links/#keep-me-signed-in-on-this-device).

`revoke-all`, `account` and the device list need a verified session of a person signed in by email: a row's own link is refused
`403` `PUBLIC_CLAIM_UNAVAILABLE`, a `lookup` session `403` `PUBLIC_CLAIM_LEVEL`, and no session
`404` `PUBLIC_REF_NOT_FOUND`. Both answer `200` `{ "data": {} }`.

`DELETE /public/account` also needs a mailbox proved in the last ten minutes, by a link pressed or
a code confirmed; otherwise it is refused `403` `PUBLIC_CODE_STEP_UP`. It empties the columns the
identity's `forget` names and writes its stamp. The row keeps its key, so the bookings and tickets
that point at it stay. With `forget.links`, every own link of the person's rows is made again
first. If one cannot be, the call is refused `409` `PUBLIC_WRITE_REFUSED` and nothing is
forgotten. See [Delete my details](/reference/manifest/#delete-my-details).

A device whose session was ended this way is told why on its next request. That reply carries
`x-adminium-session-ended: elsewhere` or `forgotten`, once, and the session is gone after it
(`sessionEnded()` in the client). The header is exposed to cross-origin pages.

### The level a shared link opens

`POST /public/claim/token` takes `{ "token": "…" }`, the code from a shared link's fragment, and
answers `{ "data": { "session", "expiresAt", "level"? } }`. On a key whose claim is a row's own
link (`own: true`), the session is `verified` and the reply says `level: "verified"`. Any other
shared link opens a `lookup` session, and the reply carries no `level`. An unknown code is `404`
`PUBLIC_REF_NOT_FOUND`; a link stopped or expired is `410` `LINK_EXPIRED`.

### Typed codes

A code a guest types for a read travels in the `x-adminium-code` header (64 characters at most),
never in a URL, where logs and proxies would keep it. `?code=` on a list or on availability is
refused `400` `PUBLIC_QUERY_REFUSED`. A write carries its typed code in its values.

An entry marked `unlock: true` in the config shows its rows only with the code that unlocks them.
Without a code a list is empty, and a code that unlocks nothing is a spent guess. Once a visitor's
guesses are spent, a typed code is refused `429` `PUBLIC_RATE_LIMITED` before anything is looked
up. Availability counts the rows a code unlocks too. In the client, `list` and `get` take
`{ code }`, and so does `parentAvailability`. See
[Codes that unlock rows](/reference/manifest/#codes-that-unlock-rows).

### Availability by kind

`GET /public/availability/{ref}` answers an availability entry. `refs[ref].capacity` in the
config says its kind, and the entry's `rule` says which of the table's limits it answers. A
parameter the kind does not take is refused `400` `PUBLIC_QUERY_REFUSED`, never ignored.
An app installed by an earlier Adminium answers its entries without `capacity` until the app is
next updated (an update to the same version will do). Read such an entry over a limit as `slot`,
the only kind there was.

| Kind | Asks | Answers `data` as |
|---|---|---|
| `slot` | `date`, or `from` and `days` (up to 31); `party` | `[{ time, state }]`, `free`, `full` or `paused`; per day `[{ date, open, state }]`, `open`, `full` or `closed` |
| `parent` | `under`, `date`, `qty` (1 to 50), `exclude`; a code in the header | `[{ id, state, left? }]`, `on`, `soon`, `ended` or `soldout` |
| `night` | `from` and `to` (up to 31 nights), `guests` (1 to 50), `earliest` (1 to 90 days), `exclude` | `[{ pool, state, left?, earliest? }]`, `open`, `full` or `closed` |

- **Slot.** `party` is never asked for more than one row may hold.
- **Parent.** The rows the limit is held on (an event's ticket types) that a plain public read of
  their table shows, at most 200. On an entry with `under`, only the rows under that value, and
  none without it. `date` is a day for a limit that counts by day, today on the venue's clock when
  absent. A row is `soldout` when fewer are left than `qty` (`parentAvailability` in the client).
- **Night.** Each pool (a room type) over the nights `from` to `to`, leaving out the pools that
  sleep fewer than `guests`. With `earliest`, each pool also gives its first arrival of the same
  length with room, and the reply's top-level `earliest` gives the house's (`nightAvailability`
  in the client).

```http
GET /api/v1/public/availability/room-types?from=2026-08-03&to=2026-08-06&guests=2&earliest=14
```

```json
{
  "data": [
    { "pool": "2", "state": "full", "earliest": "2026-08-05" },
    { "pool": "3", "state": "open", "left": 1, "earliest": null }
  ],
  "earliest": "2026-08-05"
}
```

`left` is said only where the entry declares `showLeft` (`{ "below": n }` or
`{ "belowShare": percent }`), and only when fewer are left than that. A page may ask a parent
limit for a `qty` no higher than that count and one order's most; without `showLeft`, it asks for
one. `exclude` names a row of the session's own, such as a booking being moved or the order a
checkout already holds, and leaves its places out of the count. An id the session does not reach
is ignored. See [Availability](/reference/manifest/#availability).

### Pictures

`GET /public/pictures/{keyId}/{ref}/{rowId}/{column}/{fileId}` serves an image column any visitor
may see, with no key header, so an `<img>` can load it. The config's `pictures` gives the base. See
[Pictures](/reference/manifest/#pictures).

### Pictures only members see

`POST /public/picture-links/{ref}` gives addresses for the pictures of up to 100 rows, read through
an entry signed-in people read, with their session:

```json
{ "column": "photos", "ids": [41, 42, 43] }
```

```json
{ "data": [{ "id": "41", "n": 0, "url": "/api/v1/public/member-pictures/eyJ…",
  "small": "/api/v1/public/member-pictures/eyJ…?size=small", "expiresAt": 1765990200000 }] }
```

`n` counts the pictures of a row, from 0. A row the person may not read, one that does not exist and
one with no picture are all simply missing. At most 200 pictures are answered. The addresses are
counted apart from the list itself: 120 requests a minute for one person and entry.

`GET /public/member-pictures/{token}` is the picture, for an `<img>`, with no key and no session
header. It lasts ten to fifteen minutes, and everything is asked again each time it is used: the
session, and whether that person may still read the row. Every refusal is `404`
`PUBLIC_REF_NOT_FOUND`, one opened outside a page of the app included. See
[Pictures only members see](/guides/apps/public-pictures/#pictures-only-members-see). Needs
Adminium 0.4.14.

### A guest's file for a column

`POST /public/uploads?ref={ref}&column={column}&name={file name}` takes one file a guest uploads
for a file column: a customer's logo, a print job's artwork. The body is the file itself, not
multipart. The entry `ref` must list the column in its `uploads` (a child row's column is written
`order_lines.artwork`), and the column's `file.upload` says the kinds and the size. A guest with no
session sends a proof of work (`x-adminium-proof`, asked with `GET /public/challenge?purpose=upload`),
one for each file. A guest signed in to the entry needs none.

```http
POST /api/v1/public/uploads?ref=shop_orders&column=order_lines.artwork&name=poster.pdf
Content-Type: application/pdf
x-adminium-proof: …

<the file's bytes>
```

```json
{ "data": { "id": "q3n0Y4Zb7…", "name": "poster.pdf", "size": 18420311, "kind": "pdf" } }
```

The file is kept for a day. The guest's next create or change through the entry names `id` in the
column: a create of the order with its lines, or a change of a row the guest is signed in to. The
file then becomes the row's own, as a staff upload does. Staff open it on the record, the guest
reads it through `GET /public/files` (where the entry offers it), and it goes to the bin with the
row. An id taken for another column, or past its day, refuses the write `400 PUBLIC_WRITE_REFUSED`
with the column and `reason: "file-not-here"`.

A refused file answers `PUBLIC_UPLOAD_REFUSED` with `params.reason`: `too-big` (413), `kind` (415,
judged by the file's bytes, never its name), `cap` (429, this address sent its day's files or
bytes), `quota` (507, the space kept for guests' files is full) or `column` (400). A TIFF is kept
and handed back only as a download. An SVG is kept only cleaned, and handed back only as a
download; one that is more than a drawing is refused `kind`, the message saying what it holds and
to save it as a plain SVG. The public client's `upload(ref, column, file)` sends one and
solves the proof itself. See [Guests' uploads](/reference/manifest/#guests-uploads).

### Assets

`GET /public/assets/{keyId}/{ref}/{rowId}/{column}/{fileId}` serves a product asset any visitor's
browser may load (a 3D model, a web font, an SVG piece), with no key header, so a viewer's `fetch`
and a page's `@font-face` can load it; the route answers the browser's preflight. The config's
`assets` gives the base. Each refusal is `404` `PUBLIC_REF_NOT_FOUND`. See
[Assets](/reference/manifest/#assets) and
[Models, fonts and SVG pieces on public pages](/guides/apps/public-assets/).

### Films, recordings and captions

`POST /public/media/{ref}/{rowId}/{column}` hands out a link to the film, the recording or the
captions a [`media`](/reference/manifest/#media) column of a row names, read through the entry as
`GET /public/files` reads it; on an entry a person signs in to, only with their session. It sends
no body and answers:

```json
{ "data": { "path": "/public/media/eyJ…", "expiresAt": 1765990000000, "mime": "video/mp4", "sizeBytes": 73400320, "durationMs": 1512000 } }
```

The player plays `<API base>` + `data.path` (`GET` and `HEAD`, no key and no session header), in pieces
(`Range: bytes=…` answers `206`; a piece past the end `416` with `Content-Range: bytes */{size}`).
A file in an S3 store answers `302` to an address minutes long, made again for each request. The link
is bound to the key, the session, the row, the column and the file: a link changed in any of them
is a `404`. It lasts the film's length (read from an MP4's own index) and half an hour, three hours
when the length is unknown, twelve at most, and is checked again at every request: `410
PUBLIC_MEDIA_EXPIRED` when it ran out or the key was revoked, `401 PUBLIC_MEDIA_SESSION_ENDED` when
the session ended, and `404` when the entry stopped playing the column, the file left the row, or
(from 0.4.14) the person may no longer read the row: their membership ended, or the row was hidden.
That answer is shared for two seconds. A player may go on with what it has loaded, and with an S3
store's address for the five minutes it lasts; a film on a video service keeps the token it was
started with, for the film's length and half an hour.
Ask for a new link then, and set the player's `currentTime` back. A signed-in person's film is kept
by no cache; an open entry's by the browser only. An address is held to 1,200 pieces a minute
(a [classroom](/guides/public-api/endpoints-and-keys/#rate-limits) 120 a seat).

`PUT /public/media/positions` keeps where a signed-in person stopped, for up to 20 places at once:
`{ "positions": [{ "ref", "rowId", "column", "seconds", "durationSeconds"? }] }` (a later save wins;
only a column some entry plays). `GET /public/media/positions?ref={ref}&rowIds=1,2,3` (up to 100
rows) gives them back to that person alone. Without a session the first is a `404` and the second
an empty list. A person's places go with the key.

### The install's shape, and the owner's preview

`GET /public/config` names the app's modules that are on, by id (`modules`: `["creator",
"academy"]`), as the owner switched them on this key's install, so a build picks its menus by the
shape. It is absent for a key of no app and an app with no modules. On the owner's preview of a
surface that is not open to customers yet (or of a look not live yet) only, it also says
`preview: true` and where Admin keeps this install's legal texts (`console.legal`, on the
server's public address, or a path on its own when it has none), so a page can draw the owner's
empty states ("Preview: not live", "Open Admin › Legal texts") and never a customer's. A
customer's read carries neither. Adminium 0.4.0-rc.17.

### The server's clock

`GET /public/config` carries `now`, the server's time as an ISO instant, and answers with
`cache-control: no-store`. The staff and customer `surface-config.json` carry `now` the same way.
A page on a device whose clock is wrong still asks for the venue's today. The client's `now()`
applies the difference the config showed.

## Realtime

| | |
|---|---|
| `/ws` | WebSocket |
| `/api/v1/events` | SSE fallback |

Behind a reverse proxy the WebSocket needs `Upgrade`/`Connection` headers and a
long read timeout, or the UI goes stale without erroring:
[Behind a reverse proxy](/self-hosting/reverse-proxy/).

## Errors

Every error shares one envelope, with a stable machine-readable `code`. Branch on
`code`, not on the message — messages are for humans and may be reworded or
localized.

Validation failures identify the offending path: every external input is
schema-validated before a handler sees it.

A path parameter or a query parameter holding the character U+0000 (`%00`, or
`\u0000` in the JSON of a `where` filter) is refused `400` `VALIDATION_FAILED`
before anything reads it, on every database: `details.in` is `params` or
`querystring`, and `details.issues[0]` names the parameter with the code
`invalid-character`. The same holds for a request body (`details.in` is `body`, the
path names the field: `name`, `ids.0`), except a row's values on their way to your
database (a record's `values`, a child row's, a public entry's): those are judged
by the write that would store them, `422` naming the column. A body nested more than
64 levels deep is refused `400` `VALIDATION_FAILED` with the code `too-deep`,
unread. A list's `cursor` that holds the character is the list's own `422`
malformed cursor.

Every write refusal, its status and what its `details` carry, and the public API's own codes, are
listed in [Error codes](/reference/errors/).

## CORS

Off by default: the dashboard is served by the same process as the API, so it is
same-origin.

For a split deployment, `ADMINIUM_CORS_ORIGINS` takes a CSV of exact origins.
`*` is rejected — responses are credentialed.

→ [Environment variables](/self-hosting/env-vars/)

→ [The OpenAPI document](https://docs.adminium.dev/openapi.json)
