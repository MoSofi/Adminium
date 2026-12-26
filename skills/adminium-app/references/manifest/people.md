<!-- produced from apps/docs/src/content/docs/reference/manifest.md § People; do not edit -->

# Manifest spec: People

`people` says which of the app's tables hold people (or companies), and where. E-mail to contacts
reads it for an audience, a person's data (find, export, erase) for where a person is, and the
consent log for the column it keeps in step. One entry per table, up to eight:

```json
"people": [
  { "table": "contacts", "kind": "people", "email": "email", "name": "name",
    "company": "company_id", "language": "language", "firstName": "firstWordOfName",
    "consent": { "column": "may_email", "purpose": "newsletter" },
    "customer": "won_deals", "optOutMark": "opt_out_offered_at",
    "copies": [
      { "table": "quotes", "column": "sent_to_email", "holds": "email", "via": "sent_to_contact_id" },
      { "table": "sign_offs", "column": "signer_name", "holds": "name" }
    ] },
  { "table": "companies", "kind": "companies", "name": "name" }
]
```

| Field | Required | Rule |
|---|---|---|
| `table` | yes | One of the app's tables, declared once. |
| `kind` | yes | `people`, or `companies`. |
| `email` | for `people` | A `text` column: the address. From Adminium 0.3.76 a `people` entry may name `phone` instead. When the outbox's `recipient.table` is this table, it is `recipient.email`; when a [public entry](https://docs.adminium.dev/reference/manifest/#public-access) on this table claims by an emailed code or link, it is that claim's `email`, unless `signIn` is. |
| `name` | no | A `text` column that names the person. Default: the table's `keyField`; a table with neither is refused, and so is a name that is the address column. A name kept in parts (`first_name`, `last_name`) is named by a [formula](https://docs.adminium.dev/reference/manifest/#formulas) column that joins them. |
| `signIn` | no | On `people`: a second `text` column, for the address a person signs in with, where it is not the one their letters go to. A family shares one address for letters and one of them signs in with their own. `email` stays where every mail goes, and may then be written on several people's rows; the [public entry](https://docs.adminium.dev/reference/manifest/#public-access)'s `claim.email` names `signIn` instead. Only the address a person signs in with opens anything: what is kept under it, in every app, is theirs. An address in `email` was only typed in, so it finds the row it stands on and nothing else. On the Privacy page an address that stands for several people names each of them, with their app, and you pick one; the others stay as they are. Keep the column unique, so a sign-in opens one row. Needs Adminium 0.4.17. |
| `phone` | no | A `text` column with the person's mobile number, marked personal: for [texts](https://docs.adminium.dev/reference/manifest/#texts), the do-not-text list and an erasure by phone. A `people` entry that names it needs no `email`: a person may be known by their number alone. When the outbox's `recipient.table` is this table, it is `recipient.phone`. Needs Adminium 0.3.76. |
| `company` | no | A link (`fk`) to the company the person works for. It may not point at a table declared as `people`. |
| `language` | no | A `text` column of the table with the language the person is written to in. An app that keeps the language only on an order adds one, filled when the person is made (`identity.fill`); rows without one read the install's language. |
| `firstName` | no | `{ "column" }`, a `text` column, or `"firstWordOfName"`: what a mail's `{{first_name}}` reads. |
| `consent` | no | `{ "column", "purpose" }`: a `bool` column that mirrors one purpose of the consent log, `newsletter` or `surveys`. With none, the consent log alone holds consent. The two stay in step: a save that changes the column adds a row to the log in the same write (a staff member's tick in their name, a file brought in as an import, a rule or an API key as the system), and a change that starts in the log (an unsubscribe, "Record consent", a [public tick](https://docs.adminium.dev/reference/manifest/#a-consent-tick)) writes the column and its stamps without a save, so no rule runs on it. "Delete my details" that empties the column first records the person's withdrawal. |
