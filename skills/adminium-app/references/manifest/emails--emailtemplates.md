<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Emails — emailTemplates; do not edit -->

# Manifest spec: Emails — emailTemplates

### emailTemplates

Up to 64 templates (32 before Adminium 0.3.91). Each is stored as the app's: an operator can edit it, and an edited template
is kept as they left it across updates and uninstalls. A template a new version no longer ships is
removed if nobody edited it.

```json
{
  "key": "clinic-reminder",
  "name": { "en-US": "Visit reminder", "de-DE": "Terminerinnerung" },
  "vars": ["recipient.first_name", "appointment.starts_at.relative_day", "manage_url"],
  "locales": {
    "en-US": {
      "subject": "Your visit {{appointment.starts_at.relative_day}}",
      "blocks": [
        { "block": "email.text", "data": { "text": "Hello {{recipient.first_name}}, see you {{appointment.starts_at.relative_day}} at {{appointment.starts_at.time}}." } },
        { "block": "email.button", "data": { "label": "Manage your visit", "url": "{{manage_url}}" } }
      ]
    }
  }
}
```

| Field | Required | Rule |
|---|---|---|
| `key` | yes | kebab-case, 2–80 characters, starting with the app's key and `-` (`clinic-reminder`). Unique in the manifest. |
| `name` | yes | A plain string or a keyed [label](https://docs.adminium.dev/reference/manifest/#conventions). |
| `vars` | no | Up to 60 variable names the template reads, for the editor's list. |
| `mustCarry` | no | 1–20 block ids (from Adminium 0.3.86) every copy of the mail carries, whoever edited it: the legal lines an order's confirmation owes its customer. A copy an operator edited that leaves one out, or keeps its id and no longer reads what the app's block reads, is sent with the app's own block added at the end, in the copy's language (else US English); the stored copy is not changed. Each id names a block of every language. |
| `locales` | yes | The template in each language it ships, keyed by BCP 47 tag. `en-US` is required. |
| `attach` | no | `{ "kind", "link", "optional"? }`: a document the email carries, drawn by an add-on for the row the outbox link `link` names (a receipt for a sale). `kind` is a document kind (see [Documents](https://docs.adminium.dev/reference/manifest/#documents)); `link` is one of the outbox's `links`. A message whose document cannot be drawn fails rather than going without it. With `"optional": true`, a message goes without the document while the add-on that draws its kind is not attached and switched on for the app, and every block marked `"data": { "withAttachment": true }` is left out with it ("Your receipt is attached"). Any other failure to draw it still fails the message. |
| `kind` | no | `template` (the default: the outbox or a rule sends it) or `campaign` (the owner sends it to an audience). A template the outbox or a rule sends is never a campaign. Needs Adminium 0.3.49. |
| `category` | no | What the mail is for: `transactional` (the default), `lifecycle` or `marketing`. Needs Adminium 0.3.49. |
| `brand` | no | The mail's own `{ "name", "mark", "accent", "fromName", "fromEmail" }`, in place of the server's: `mark` one of the twelve shipped marks or `logo`, `accent` a six-digit hex colour. The sender is checked against the configured senders when it sends; a saved app's sender arrives empty, for the owner to fill in. Needs Adminium 0.3.49. |
| `attachments` | no | 1–20 files of the package the mail carries, each `{ "file": "<relative path>" }` (`emails/terms.pdf`). Kept in the Files library, and let go when no mail names them. Needs Adminium 0.3.49. |

Each language is `{ "subject", "preheader"?, "blocks", "footer"? }`: a subject and a preheader of
up to 200 characters, 1–40 blocks, and a footer of up to 1000. A block is
`{ "block", "id"?, "label"?, "data"? }`, where `block` is an email block kind such as `email.text`,
`email.heading` or `email.button`. `email.html` is refused: its variables are not escaped, and an
app's emails show values a stranger typed. The install's check step refuses a block kind the
renderer does not know, or data of the wrong shape.

A template reads variables as `{{name}}`: each link by its name (`appointment.*`, and one foreign
key further, such as `appointment.clinician.*`), `recipient.name` and `recipient.first_name`,
`practice.*`, `appName`, `manage_url` and `booking_url`. A time has the forms `.date`, `.time`,
`.day_month` and `.relative_day` ("tomorrow"), in the recipient's language and the venue's zone. A
number has `.number`, `.percent` and `.money`, written exactly as stored in the message's language
(`{{order.tax_rate.percent}}` is "8.25%" on every engine, never "8.250"); a choice has `.label`,
its label in the message's language (`{{order.paid_method.label}}` is "Card", not "card"); a `text`
column of up to 8 characters holding a time of day has `.time`, in the reader's clock ("3:00 PM" in
the US, "15:00" in Britain); a yes/no (`bool`) column reads "Yes" or "No" in the message's language
("Ja", "Oui", "Ano", "نعم"…), in its text and in a list's rows, never `true` or `1` (Adminium 0.3.35;
a rule's e-mail reads it the same way); a [code](https://docs.adminium.dev/reference/manifest/#column-rules) column has `.grouped` (`K7QX-M2PD`) and `.qr`
(see [Emails that list rows](https://docs.adminium.dev/reference/manifest/#emails-that-list-rows)). A row whose table keeps the legal texts it
was placed under ([`legalVersion`](https://docs.adminium.dev/reference/manifest/#column-rules), from Adminium 0.3.86) has `.legal.terms`,
`.legal.privacy`, `.legal.withdrawal_info`, `.legal.legal_notice`, `.legal.version` and
`.legal.accepted_at` (`{{order.legal.terms}}`): that version's texts as it was published, never one
published since. A row that names no version reads them empty, so a block shown only with them
(`showWhen`) is left out; one that names a version the install does not hold reads a fixed line
saying the business keeps the texts and sends a copy on request. An app that keeps its texts with
Adminium (`legal`) also gives every mail `{{legal.<kind>}}` and `{{legal.version}}` (the texts as
published now) and `{{legal.business.name}}`, `.address`, `.email` and `.phone`. A `{{was.<column>}}` reads a
[`was`](https://docs.adminium.dev/reference/manifest/#outbox) column as it was before a change, or as a removed row held it, in the same forms. A
staff column (`rules.staff`) has `.name`: the person it names, by the name the people list gives
them (`{{visit.rep_id.name}}`, `{{was.rep_id.name}}`, `{{row.rep_id.name}}` in a list), and nothing
else of them, never their address. Somebody suspended, only invited or removed, and an id that is
nobody's, read empty, so a block sent `onlyWith` the name is left out; such a template needs
Adminium 0.3.28 (an older release fails the message). A
date has `.day_month` and `.days_since` only: a template asking a column for a form its type does
not have (`{{invoice.due_on.date}}` on a `date` column) is refused at install and on update with
`EMAIL_TEMPLATE_INVALID`, naming the template and the variable.
The guide lists [every variable](https://docs.adminium.dev/guides/apps/emails/). A message whose email names a variable
nothing fills (a secret column, a personal column of a linked row, a link the row does not have, a
misspelt name) is not sent: it is `failed`, and its error names the variable. `recipient.name` and
`recipient.first_name` are always filled, empty when the recipient has no name on file.
