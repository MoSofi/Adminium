<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Emails — emailTemplates; do not edit -->

# Manifest spec: Emails — emailTemplates

The code a shared link opens a row with (a `claim: { "by": "token" }` column, a project's
`share_token`) opens a page to whoever holds it, so an email carries it only to the person it belongs
to: the message goes to the address the `recipient` row keeps, and the row with the code is that
person's row or links to it by the recipient's `via` column where it has one (`project.client_id`),
else by every link it has to the recipient's table, all naming them. Any other `code` column (a
booking's reference) is printed like any other value.
A message addressed by hand to another address, or one linking one client and another client's
project, is `failed` with a sentence naming the code. A person or an API key making a message (by
hand, or by an import they started), or queueing a held or failed one to go, may link it only to
rows they can read.

Templates are sent through an outbox or by a rule's own `email` or `digest` step, so a manifest
with no `outbox` is refused when it has a template no rule sends. The install's check step warns when the server cannot send email.

#### Emails that list rows

An `email.rows` block lists the rows of a child table that link to the row an outbox link names,
one line each: an order's dishes, an order's tickets with a QR code each.

```json
{ "block": "email.rows",
  "data": {
    "from": { "link": "order", "table": "order_items", "via": "order_id", "orderBy": "position",
              "unless": "voided", "limit": 50 },
    "joins": { "options": { "table": "order_item_options", "via": "order_item_id", "column": "name",
                            "orderBy": "position", "separator": " · " } },
    "row": { "title": "{{row.qty}} × {{row.name}}", "meta": "{{row.options}}",
             "amount": "{{row.line_total.money}}" },
    "empty": "Nothing on this order." } }
```

| Field | Rule |
|---|---|
| `from` | `link`, one of the outbox's `links`; `table`, the child table, and `via`, its foreign key back to the linked row; then `orderBy`, `where` (`{ "column", "in" }`), `unless` (a bool column that leaves a row out) and `limit`, at most 50 rows. |
| `joins` | 1–2 lists one level further down, gathered into one text per row under their name (a dish's options): `{ "table", "via", "column", "orderBy"?, "separator"? }`. `column` is a `text` column, never a secret, personal, code, share-code or withheld one. |
| `row` | The text of each line: `title`, `meta`, `amount`, `note`, reading `{{row.<column>}}` in every form the column has, `{{row.<link>.<column>}}` through one of the row's own links, and a join by its name. `image` is a QR code of a code column, `{{row.<column>.qr}}`, and nothing else; without it the line has no image cell. |
| `empty` | Said when there are no rows. Without it, the block is left out. |

`{{row.…}}` is read only inside an `email.rows` block, and every language of a template lists the
same rows (`from` and `joins` are the same in each). A message that lists rows is never sent
without its list: when its table or link can no longer be read (after a rename), the message is
`failed` ("Not sent: the email lists rows from a table or link that is not there"). An empty list
still sends.

A QR code is the whole value of an image: an `email.image` block's `qr`, written
`{{<link>.<column>.qr}}` (80–200 pixels across, `size`), or a row's `image`. It is drawn when the
message is delivered, only of a code column, and only for a code of at most 64 bytes. A code the
[withhold](https://docs.adminium.dev/reference/manifest/#withheld-columns) or share-code rules keep from the message's recipient is printed
empty, in every form, its QR code included.

An `email.image` block may show the picture a row keeps in a [file column](https://docs.adminium.dev/reference/manifest/#files-in-a-column):
`"fileId": "{{<link>.<column>}}"`, the whole value, for a row one of the outbox's links names (or
`<link>.<base>`, a row it points at). The column is a `text` column whose `file.accept` takes a
picture (`png`, `jpeg`, `gif`, `webp`), and is never secret, personal (marked, or guessed from its
name) or withheld; `{{row.…}}`, a placeholder beside other text or with a backup, and a row the
message does not read are refused. Each message checks the file against the row (an upload that
row has claimed, not in the bin, a picture, at most 2 MB) and sends only a file that passes, as an
inline image weighed again at delivery. One that does not is left out, or, with
`"required": true` on the image, the message fails and says why. See
[Pictures from a row](https://docs.adminium.dev/guides/apps/emails/#pictures-from-a-row). Needs Adminium 0.3.45
(`email.rowPicture`).

#### Blocks sent only with a value

A block's `data` may carry `onlyWith` or `onlyWithout`, the name of one variable the template
reads (`"onlyWith": "card.balance"`). With `onlyWith` the block is sent when the variable holds
something; with `onlyWithout`, when it does not. Empty means missing, blank, or held back from
this reader. The block is dropped before the message is checked, so a variable read only inside a
dropped block may stay empty, and the HTML and the plain text drop the same blocks. A manifest
that uses either sets `compatibility.minAdminiumVersion` to `0.3.18` or later. A template with
such a block is sent by the outbox only, never by a rule the manifest [ships](https://docs.adminium.dev/reference/manifest/#automations).

#### A value that is missing

A variable may carry a backup after a bar: `{{recipient.first_name|guest}}` writes "guest" when
the value is missing or blank, and `{{recipient.first_name|}}` writes nothing. The backup is plain
text with no braces. A name written with a backup everywhere need not be filled.

A block may be tied to a value beside its `block` and `data`: `"showWhen": { "var": "stay.note" }`
sends it only when that variable holds something, and on an `email.text` or `email.heading` block
`"otherwise"` is the text sent in its place when it does not. Unlike `onlyWith`, both are read by
the renderer itself, so a template that uses them may be sent by a rule too. A manifest that uses
either sets `compatibility.minAdminiumVersion` to `0.3.22` or later.

#### An add-on's links into an app

An add-on has no customer side of its own. Its outbox may name routes of whichever app it serves:

```json
"pages": { "app": { "balance": "giftCard" } }
```

`app` maps a kebab-case name of the add-on's own to the key of a route an app declares on its
customer side. A template reads it as `{{app_url.balance}}`: the address of that route in the
first app, by key, that names the add-on, has it connected and switched on, declares the route and
has a customer address. With no such app the variable is empty, so put the button that uses it in
a block marked `onlyWith`.

#### Rows of an add-on's table in an email

An `email.rows` block may list an add-on's rows for the row a link names, found by the same
[pair](https://docs.adminium.dev/reference/manifest/#a-list-of-an-add-ons-rows) a document uses:

```json
"from": { "link": "sale", "addOn": "offers", "table": "applications",
          "match": { "table": "source_table", "row": "source_row" }, "orderBy": "id", "limit": 20 }
```

While the add-on is absent, detached or switched off the list is empty and the message still goes
(the block's `empty` text is said, or the block is left out). A `match` column the add-on's table
no longer has fails the message with a reason.
