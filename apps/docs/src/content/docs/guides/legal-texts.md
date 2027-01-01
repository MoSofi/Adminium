---
title: Legal texts
description: Write each app's legal notice, privacy notice, terms and withdrawal information in Admin, publish them as locked versions, name the business behind each app, and, for app authors, read the texts, record what an order was placed under and print it in its e-mails.
---

From Adminium 0.3.86, for an app that says in its manifest which legal texts it shows (its
[`legal` block](/reference/manifest/#legal-texts)).

An app's customers read four legal texts: a **legal notice** (who sells here), a **privacy
notice**, the **terms** and the **withdrawal information**. Adminium keeps them for each install of
the app, numbers every version you publish, and shows the version in force on the app's pages.
Each order can record the version its customer was shown.

:::caution[The texts are yours]
You write these texts, and you are responsible for them. Adminium keeps them, numbers them and shows
them. It doesn't check what they say, and nothing on this page is legal advice.
:::

What an app itself decided, and a lawyer or a tax adviser should look at for your country, is listed in
[Points to check](/guides/points-to-check/).

## Where to find it

Open **Admin → Legal texts** (`/studio/legal`). It is listed in **Server settings**, beside
Privacy, and in the sidebar.

- Whoever holds the privacy permission (`system:privacy:manage`, the Super Admin's) sees every app
  install and this server's own texts.
- An app's role can be given its own install's legal texts (an app gives its shop owner role
  `legal:@:edit`). That person sees and writes their own install's texts and business, and no
  other's. Installing or updating an app that gives a role this says so in the install review
  first.

## The table

The page is one table: one row per app install, with this server's own texts on top, and one
column per kind of text. Each cell says whose text the install shows, and in which of its versions:

- **Own, version 3**: the app's own text.
- **Server's, version 3**: this server's text, used by the app. The number is the install's own.
- **Empty**, **Not needed now** (a text needed only while the app sells in the EU), or **Not
  shown by this app**.
- **Not read yet: update this app**: the installed version of the app doesn't read its texts from
  Adminium yet.

Open a cell to write that text.

## Writing and publishing

You write a **draft**. The toolbar adds the marks the apps read: headings, bulleted and numbered
lists, and links. **Preview** shows the text as a customer's page, in English or as an Arabic page
read right to left. **Save draft** keeps it; customers see nothing until you publish.

**Written in** names the language the text is in: a German legal notice on a site your customers
read in English, say. The app's page tells a customer reading in another language which language
the text is in, and marks the text up as that language for screen readers and translation tools.
Left at **This server's language**, a text is read as written in the server's own language
(its default locale). Changing only the language is a change: the next version carries it.

**Publish as version N** publishes the install's drafts together:

- **One number per install.** A version holds every text the install shows, so an order names one
  number. Publishing a new privacy notice makes the next version of all four texts; the others are
  carried as they were. Numbers never skip.
- **A published version is locked.** It is never changed or deleted. To change a text, open the old
  version and start **New draft from version N**; it replaces that version when you publish it.
- **Nothing changed, nothing published.** When the drafts are the same as the version in force, the
  page says so and publishes nothing. An empty first version is never published either.
- **Someone else published meanwhile.** The page says so and reads the texts again, so you can check
  them before you publish.

**Versions** lists every version of a text, newest first: when it was published and by whom, the
one in force, and the ones it replaced.

## This server's texts

This server keeps a **legal notice** and a **privacy notice** of its own. An install can use them in
place of its own: switch **Use this server's texts** on for that kind.

- Switching it on publishes the install's next version at once, with the server's text (or as soon as
  the server publishes its first).
- When the server publishes a new version, every install that uses it gets its own next version at
  the same moment.
- Switching it off publishes nothing. The install's draft starts from the text it shows, and the
  server's text stays in force until you publish the install's own.
- **Terms** and **withdrawal information** are always the install's own.

A new install starts with no texts at all. It never shows another business's texts until its owner
writes its own or switches to this server's.

If an install names its own business but shows this server's legal notice, the page warns you: its
customers would read another trader's details.

## The business identity

Each install has its own **business identity**: who sells there. It holds the business name, the
person responsible, the address, e-mail and phone, the register entry and the VAT number, and, for a
regulated profession, the chamber, the professional title, the country that awarded it and a link to
its rules. The page shows how it reads on the legal notice as you type.

- It names the seller on the install's legal notice, its withdrawal form, its pay page and its
  receipts. The pay page and the payment e-mails of an install's records name that install's
  business. A partner's shop on a shared server never borrows the server's name.
- While nothing is written here, the business name and address the app's own settings hold are used,
  read as they are now. It is never taken from another install or from this server.
- Saving with no name clears it: the app's own settings name the business again.

## What an install still needs

Each app says which texts it needs. **Server settings** shows one warning that lists each install's
missing texts, and each app's row in **Admin → Apps** says what that install still needs: a legal
notice, a privacy notice, terms, withdrawal information, a business identity, or earlier texts not
copied in yet.

These are warnings only. **Orders keep coming in, and nothing is paused.**

An app's own staff screen can say the same, in the same words: `legalNeedLines(needs, locale)` from
`@adminiumjs/legal-kit` (0.3.89) turns the `needs` Adminium reads out for the install into a heading,
a line per missing text (then the business identity, then texts not copied yet) and "Write them in
Adminium: Admin › Legal texts.", in all eight languages, or `null` when nothing is needed. The
drawing is the app's.

An app can need a text only while it sells to consumers in the EU (the withdrawal information, say).
While the app's settings don't say whether it does, that text counts as needed.

## Texts an app kept before

Before 0.3.86, apps kept their legal texts in their own settings. When an app's new version says
where, its install or update copies them into Adminium once:

- Texts kept in the app's settings become version 1.
- Versions the app had numbered keep their numbers, dates and publishers, so the record of what an
  old order was shown stays what it was.
- If you already published texts in Admin, the earlier texts become drafts instead, and a draft you
  are writing is kept.
- A copy that fails never stops the update. Admin says so, and the next update tries again.

## Uninstalling and moving a server

Uninstalling an app never deletes a version: its versions are kept, and no page shows them any more.
A full archive of the server carries every version.

## Privacy and an install's own pages

**Server settings → Privacy & public pages** labels its business name as this server's, and points
to Legal texts for the privacy notice each app's customers read (see
[A person's data](/guides/email/privacy/)).

An install's own pages (Landing pages shown in a shop) need a privacy notice. Either this server's
privacy notice, or the install's own published one with its business named, is enough.

## For app authors

### Say which texts the app shows

Add a [`legal` block](/reference/manifest/#legal-texts) and raise `minAdminiumVersion` to `0.3.86`:

```json
"legal": {
  "kinds": ["legal_notice", "privacy", "terms", "withdrawal_info"],
  "whenEu": ["withdrawal_info"],
  "eu": { "table": "settings", "column": "eu_on" },
  "identity": { "table": "settings", "name": "shop_name", "address": ["street", "city"], "email": "shop_email" }
}
```

A shop that sells to consumers online in the EU also publishes an accessibility statement (the
European Accessibility Act; in Germany the BFSG): add `accessibility` to `kinds` and raise
`minAdminiumVersion` to `0.4.0-rc.16`. The owner writes it in Admin like the others.

`identity` names the settings columns read while the owner has written no business in Admin. An app
whose settings hold the shop's tax number or VAT ID names those columns too (`taxNumber`, `vatId`,
from Adminium 0.4.34), so its invoices carry them without being typed a second time.
`import` copies texts the app kept itself before (see
[Texts kept before 0.3.86](/reference/manifest/#texts-kept-before-0386)). Give the shop owner's role
`legal:@:edit` to let it write its own install's texts.

### Read the texts

`GET /api/v1/public/legal` answers the install's newest published version, its texts by kind and
its business. Each text comes with `body`, `source` (`own`, or `server` for this server's text) and,
from Adminium 0.4.0-rc.4, `language`: the language tag it is written in (`de-DE`), or the server's own
language for a text published with none. Mark the text up with it (`lang`), and when it differs
from the reader's, say so: "The business wrote this text in German, and it shows here as written." It is open on every customer surface of the install, also one that is closed, one for
signed-in customers only, or one switched off. `GET /api/v1/public/legal/versions/{number}` answers an
older version. The texts are a small Markdown: draw them as text, never as HTML (`parse` in the
legal kit reads them).

With `@adminiumjs/public-client` (0.3.87 or later), `await client.legal()` reads the newest version
and `await client.legal({ version: 2 })` one by its number; neither is cached, so a publish shows on
the next read. `(await client.config()).legal` is the install's `legal` part (below).

### Record what an order was placed under

Put the `legalVersion` rule on a nullable text column of the table customers create (an order, a
booking), with two optional columns beside it that Adminium fills:

```json
{ "ref": "legal_version", "type": "text", "nullable": true, "maxLength": 30,
  "rules": { "legalVersion": { "acceptedAt": "terms_accepted_at", "assumed": "legal_assumed" } } },
{ "ref": "terms_accepted_at", "type": "timestamptz", "nullable": true },
{ "ref": "legal_assumed", "type": "bool", "nullable": true }
```

Every public entry that adds the table's rows names `writable`, with `legal_version` in it.

The customer's page sends the `version` number of the texts it showed. Adminium stores that
version's id, stamps `terms_accepted_at`, and takes only the install's newest version, or the one
before it for two hours after a publish (a tab left open). Anything else is refused with
`409 LEGAL_VERSION_MOVED` and the newest number (`params.latest`): read the texts again, show them,
and let the customer press again. Staff never change it (`409 LEGAL_VERSION_FIXED`). From 0.3.89 a
customer's own change may name a newer version: a change of dates that makes a new duty to pay is
accepted under the texts the page showed, taken as on a create (newest, or the one before it for two
hours) and stamped again. A version older than the one the row holds is `409 LEGAL_VERSION_FIXED`;
naming the same version again keeps the version as it is. From 0.3.92 the customer's first change that
names the version the row already holds stamps `terms_accepted_at` (a quote staff made, accepted
under the texts it was made under); a time already stamped never moves.
The public client surfaces both as themselves from 0.3.87 (`error.code`, and
`error.legalVersionMoved.latest` for the newest number); 0.3.86 and earlier reported them as
`PUBLIC_UPSTREAM_UNAVAILABLE`, so a page built on those read the status (409) and `params.latest`.

- A customer's order sent without a version takes the newest, and `legal_assumed` is set. This
  release accepts such orders; a later one will refuse them.
- Orders made by staff, rules or imports take the newest version, with no acceptance time.
- While nothing is published, the column stays empty and the order is taken.

### Send the version only where the install takes one

On a server that runs one app for several businesses, one customer build serves every install. An
install that hasn't been updated yet doesn't take a version. So never decide from your build's own
version: read the install's config. `surface-config.json` (by table) and `/public/config` (by your
key's refs) carry:

```json
"legal": { "scope": "<install id>", "version": 4, "legalVersion": { "orders": "legal_version" } }
```

Send the column only when `legal.legalVersion` names it for the table (or ref) you write. Absent,
send nothing: the install keeps taking orders as before. Update every install of an app back to back.

### Print the texts in e-mails

A mail about a row whose table has `legalVersion` reads the texts of the version that row was
placed under, never one published later:

| Variable | What it prints |
|---|---|
| `{{order.legal.terms}}`, `.privacy`, `.withdrawal_info`, `.legal_notice`, `.accessibility` | That version's text. |
| `{{order.legal.version}}`, `{{order.legal.accepted_at}}` | Its number, and when the customer accepted it. |
| `{{legal.terms}}`, `{{legal.privacy}}`, … , `{{legal.version}}` | The install's texts as published now, for a mail about no order. |
| `{{legal.business.name}}`, `.address`, `.email`, `.phone` | The install's business. |

(`order` stands for the outbox link the mail reads.) A row with no version prints the texts empty,
so a block shown only with them is left out. A row naming a version this install doesn't hold prints
a line saying the business keeps the texts and sends a copy on request. The `legal.*` variables need
the app's `legal` block.

### Keep the legal lines in an edited e-mail

An operator can edit an app's e-mail template. Name the blocks every copy must carry in the
template's `mustCarry`:

```json
{ "key": "myshop-order-confirmed", "mustCarry": ["terms", "withdraw", "form"], "locales": { … } }
```

When an edited copy drops one of those blocks, or changes what it reads, the app's own block is added
at the end of the sent mail, in the copy's language. The operator's stored copy stays as they wrote it.

### Cap a message anyone can trigger

A message anyone can trigger by typing an address (a withdrawal receipt) can take a `dailyCap` on its
outbox producer: the most messages of that kind one install sends a day, on the venue's clock. Past
the cap the message is kept, held as "Not sent: the daily limit for this message is reached", and goes
once staff release it. The visitor's answer is the same either way.

### The legal kit

`@adminiumjs/legal-kit` (MIT) holds the EU consumer-law parts every app with a customer side shares,
in the eight languages the apps ship: the EU model withdrawal form and the legal-guarantee words, the
contract button's words per kind of contract ("Order and pay", "Book and pay", "Accept and pay"), the
withdrawal buttons, the "no right of withdrawal" lines, the checkout's fixed lines, the small Markdown
(`parse`), and the EU switch (`euOn`: the EU parts show while the owner says yes, or while the
business's country is in the EU or not set yet). Apps place these lines; they never word them.

The kit's settings formula `eu_on` (`euSettingsColumns()`) is 1 while the EU parts show and empty
while they do not. Name it as `legal.eu` (`euLegalSwitch()`): from Adminium 0.3.87 an empty value
of a column Adminium works out reads as "off", so a business with a country outside the EU is not
told it lacks the terms and withdrawal information the EU asks for. A business with no country set
still is. An empty yes/no the owner fills in themselves stays "not said", which counts those texts
as needed. From legal-kit 0.3.92, `euSettingsColumns(EU_COLUMNS, { default: false })` makes the owner's
switch no until they say yes, for an app whose EU parts stay off until then.

Its `./manifest` entry builds the "Cancel a contract" door and the legal parts of an order e-mail:

```ts
import {
  legalEmailParts, receiptLinkColumn, receiptProducer, receiptTemplate, versionSource,
  withdrawalPeopleCopies, withdrawalsTable, withdrawEntry,
} from '@adminiumjs/legal-kit/manifest';

tables.push(withdrawalsTable());                    // `withdrawals`, kept for the contract's time
messages.columns.push(receiptLinkColumn());         // the outbox table's `withdrawal_id`
outbox.links.withdrawal = 'withdrawal_id';
publicAccess.push(withdrawEntry());                 // open on every surface, capped, no lookup
outbox.producers.push(receiptProducer());           // 50 receipts a day per install; needs 0.3.86 and a `held` status
emailTemplates.push(receiptTemplate({
  key: 'myshop-withdrawal-receipt',
  identity: { name: '{{legal.business.name}}', address: '{{legal.business.address}}', email: '{{legal.business.email}}' },
}));
people[0].copies.push(...withdrawalPeopleCopies()); // a privacy request finds the declaration

// Below an order confirmation, in each language: the terms the order was placed under, and the
// withdrawal information and model form while the EU parts show.
const blocks = legalEmailParts(versionSource('order.legal'), 'de-DE');
```

`versionSource('order.legal')` reads the texts of the version the order was placed under; its second
argument names the variable that is set while the EU parts show (`practice.eu_on` by default). The
blocks it gives have fixed ids (`terms`, `withdraw`, `form`…), which a template's `mustCarry` can name.
`legalEmailParts(versionSource('order.legal'), 'de-DE', { onlyVersioned: true })` sends every block
only to an order placed under a version (`showWhen` on `order.legal.version`): an order taken before
the shop kept its texts here gets none of them, instead of a withdrawal heading over "not written yet".
A `dailyCap` needs the outbox's status column to offer `held`.

- Nothing is looked up: every declaration gets the same answer and the same receipt.
- The order number takes at most 8 digits and "which items" at most 6, so a receipt sent to any
  address never quotes a phone number.
- The entry is capped at 2 a day per address, 3 an hour per visitor and 30 an hour per install.
- The receipt carries no link, so a closed customer surface never stops it.

The kit's fixed lines are product research, not legal advice, and still wait for a legal review.

### Say how the contract is made

Before a customer orders online, the shop must tell them how the contract is made (§ 312i(1) Nr. 2
BGB with Art. 246c EGBGB): the technical steps to it, whether the shop keeps the contract text and
whether the customer can reach it, how to correct an entry before the order, the languages the
contract can be made in, and the codes of conduct the shop subscribes to. The legal kit's
`contractSteps(kind, locale, facts)` (0.3.88 or later) words this block for each kind of contract
(`order`, `book`, `buy`, `acceptQuote`, `acceptQuoteAndSign`), in the eight languages. The app gives
only facts:

| Fact | What it is |
|---|---|
| `steps` | The checkout's own steps before the button, in order, already in the shopper's language (at most 12). Left out: the kit's steps for the kind. The press of the button, with the kind's own button words, always follows. |
| `stored` | Whether the business keeps the contract text after the contract is made. An app that keeps its orders: `true`. |
| `email` | Whether the confirmation e-mail carries the contract and the terms (`legalEmailParts` in it): `true` also lists the confirmation as the last step. |
| `page` | `{ name, href? }`: the page where the customer sees their contract later. `href` must be an absolute `https:`, `http:`, `mailto:` or `tel:` address to be a link. Never with `stored: false`. |
| `languages` | The shop's languages, as locale tags. Named in the page's language ("Englisch und Deutsch"). |
| `codes` | `[{ name, href? }]`: the codes of conduct the owner subscribes to; `[]` for none. |

```ts
import { contractSteps } from '@adminiumjs/legal-kit';

// A shop order, with the checkout's own steps.
const order = contractSteps('order', 'de-DE', {
  steps: ['Warenkorb', 'Lieferung', 'Zahlung', 'Prüfen'],
  stored: true,
  email: true,
  page: { name: 'Ihre Bestellungen', href: 'https://shop.example/orders' },
  languages: ['de-DE', 'en-US'],
  codes: [],
});

// A booking, with the kit's steps for the kind.
const booking = contractSteps('book', 'en-US', { stored: true, email: true, languages: ['en-US', 'de-DE'] });
```

A fact left out is not said: the block never states what the app did not, and `missing` names the
points it could not cover (`stored`, `access`, `languages`, `codes`), for the app's tests or an
owner's warning. The result carries the title, each part as plain words (`steps`, `stored`,
`correct`, `languages`, `codes`), and the same as the small Markdown's blocks (`blocks`, with a
link where a page or a code has an address) and text (`markdown`), so the app draws it as it draws a
legal text: in its own faces, outside every skin slot. Show it before the order, at the start of
the checkout or beside its summary, and on the terms page. The law asks for it only before the
order: the confirmation e-mail need not repeat it.
