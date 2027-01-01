<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Legal texts; do not edit -->

# Manifest spec: Legal texts

`legal` names the legal texts an app's customer side shows, so Adminium keeps them for each install
of the app. The owner writes them in **Admin → Legal texts** and publishes them as numbered
versions; the app reads the newest one from the public API. Needs Adminium 0.3.86. See
[Legal texts](https://docs.adminium.dev/guides/legal-texts/) for what the owner sees.

```json
"legal": {
  "kinds": ["legal_notice", "privacy", "terms", "withdrawal_info"],
  "whenEu": ["withdrawal_info"],
  "eu": { "table": "settings", "column": "eu_on" },
  "identity": { "table": "settings", "name": "shop_name", "address": ["street", "city"], "email": "shop_email",
                "taxNumber": "tax_number", "vatId": "vat_id" }
}
```

| Field | Required | Rule |
|---|---|---|
| `kinds` | yes | 1–5 of `legal_notice`, `privacy`, `terms`, `withdrawal_info` and `accessibility` (the accessibility statement the EU Accessibility Act asks of a business selling online; Adminium 0.4.0-rc.16, `legal.accessibility`), each once: the texts the app shows. Each is needed: while one is empty, the owner is told so. Nothing is ever paused. |
| `whenEu` | no | Some of `kinds`, needed only while the app sells to consumers in the EU. Needs `eu`. |
| `eu` | with `whenEu` | `{ "table", "column" }`: a `bool` or `int` column of the app's one-row settings table that says the app sells to consumers in the EU. While it can't be read, or holds neither yes nor no, the `whenEu` texts count as needed, except in a column with a `formula` rule (Adminium 0.3.87 or later): there an empty value is the formula's no. The legal kit's `eu_on` is such a column: 1 while there is no country set, the country is in the EU or the owner says yes, empty otherwise. |
| `identity` | no | `{ "table", "name", "address"?, "email"?, "phone"?, "taxNumber"?, "vatId"? }`: the `text` or `enum` columns of the settings table that hold the business's name, its address (1–6 columns, one per line, in order), its e-mail and its phone. `taxNumber` and `vatId` (Adminium 0.4.34, `legal.identity.numbers`) are the two numbers the app's invoices name their seller by: see **On its documents** below. |
| `import` | no | Where an earlier version of the app kept its texts, copied in once. See [Texts kept before 0.3.86](https://docs.adminium.dev/reference/manifest/#texts-kept-before-0386). |

What Adminium does with it:

- **Each install its own.** Every install of the app keeps its own texts, its own version numbers
  and its own business. A new install starts empty: it never shows another business's texts.
- **The server's set.** The server keeps a legal notice and a privacy notice of its own. An install
  shows one of them only while its owner has switched "Use this server's texts" on for that kind.
  Terms and withdrawal information are always the install's own.
- **One number per install.** A version holds every text the install shows, so an order names one
  number. A published version is never changed or deleted, and uninstalling the app keeps its
  versions (no page shows them any more).
- **The business.** The name, address, e-mail and phone the owner writes in Admin come first. While
  the owner has written none, the columns `identity` names are read live from the install's own
  settings. Never another install's business, and never the server's.
- **On its documents.** An invoice add-on prints the name, the address and the numbers typed in its
  own settings. What nobody typed there comes from the business: its name and address as above, its
  VAT ID from Admin or the column `vatId` names, its tax number from the column `taxNumber` names.
  A number typed for the add-on stands alone, so an invoice never names two businesses' numbers.
  The VAT ID is part of the business everybody reads (an EU legal notice has to say it). The tax
  number is printed on documents only, and no public read answers it.
- **Open on every surface.** `GET /public/legal` answers the install's newest published version,
  its texts by kind and its business, on every [customer surface](https://docs.adminium.dev/guides/apps/building-a-side/#which-customer-surface-it-is)
  of the install: one that is closed, one for signed-in customers only, one switched off.
  `GET /public/legal/versions/{number}` answers an older one (404 for a number never published).
  Neither ever answers a draft. A surface that is switched off still serves the app's screens and
  its config, so the app can draw its legal pages there.

```json
{ "data": {
    "version": 4,
    "publishedAt": "2026-12-02T09:30:00.000Z",
    "texts": { "legal_notice": { "body": "## Who we are\n…", "source": "server" },
               "terms": { "body": "…", "source": "own" } },
    "identity": { "name": "Brindle Yarns GmbH", "address": "Lindenstr. 4\n10969 Berlin", "email": "hello@example.com" } } }
```

`source` says whose text it is: `own`, or `server` for a text the install takes from the server.
`version` is null while nothing is published. The texts are written in a small Markdown (headings,
paragraphs, lists, links); draw them as text, never as HTML. `parse` in
[`@adminiumjs/legal-kit`](https://docs.adminium.dev/guides/legal-texts/#the-legal-kit) reads them.

Before the order, a checkout also says how the contract is made: its steps, whether the text is kept
and where the customer finds it, how to correct an entry, the languages and the codes of conduct
(§ 312i(1) Nr. 2 BGB, Art. 246c EGBGB). That block is no legal text the owner writes: the legal
kit's `contractSteps(kind, locale, facts)` words it from the app's facts (see
[Say how the contract is made](https://docs.adminium.dev/guides/legal-texts/#say-how-the-contract-is-made)).

An app's role may hold `legal:@:edit` to write and publish its own install's texts and business
(see [Roles](https://docs.adminium.dev/reference/manifest/#roles)). An order keeps the version its customer was shown with the
[`legalVersion`](https://docs.adminium.dev/reference/manifest/#column-rules) column rule, and its e-mails print that version with
`{{order.legal.terms}}` (see [emailTemplates](https://docs.adminium.dev/reference/manifest/#emailtemplates)).
