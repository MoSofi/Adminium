<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — Column rules; do not edit -->

# Manifest spec: requiredSchema — Column rules

- **As the database compares.** A `bool` column's yes is a yes in any spelling (`true`, `on`, `y`,
  `1`, ` TRUE`), and it is stored as the answer it names on every engine; a word that is no yes and
  no no is refused. On MySQL a plain text column is compared as MySQL compares it, so `AWAY ` is
  `away` there, and asks for a person; Postgres and SQLite keep `Away` apart from `away`.
- **Two writers at once.** An update that moves `kind` to `away` over a person it did not send, or
  empties `person_id` over a `kind` it did not send, asks the database, in the same statement, that
  what it read is still so. Two people changing one event at the same moment cannot together leave
  it away with nobody named: the second is refused as the first would have been.

`column` is another column of the same table, and every value in `in` must fit it (a value of an
enum, a number for a number column, `true` or `false` for a `bool`). The rule's own column must be
`nullable`: one that is never empty is simply `required`. A column cannot take both `required` and
`requiredWhen`, and a column Adminium fills (`copy`, `default`, `sequence`, `format`, `code`,
`rollup`, `formula`) takes no `requiredWhen`, because nobody is asked for it. One exception is a
`copy` that only fills what a write leaves out (`mode: "default"`, without `follow`): the copy runs
first, and the column is asked for only when there was nothing to copy either (an order sent by
email needs an address: its supplier's, or one typed on the order). The other is a `stamp`: it fills
a person's own save, and never a write that brings history. A line of a brought file is judged as it
was sent, before any stamp: a deal brought in as won with no `closed_at` (`closed_at` stamped when
`state` becomes won or lost, and `requiredWhen` `state` is won or lost) is named in the import's
preview, `closed_at` `required`, and not brought in, never dated by the day of the import; one that
brings its date keeps it. Sample data is never stamped, so a sample's won deal carries its date too.
A stamp beside `requiredWhen` needs Adminium 0.3.35.

```json
{ "ref": "subtotal", "type": "money", "default": 0,
  "rules": { "rollup": { "from": "ticket_items", "via": "ticket_id", "sum": "unit_price",
                         "times": "qty", "unlessSet": "voided_at" } } }
```

#### Refusing a range of numbers

`validation.not` refuses the numbers from `from` to `to`, both counted, and says why in the app's own
words:

```json
{ "ref": "tax_rate", "type": "int", "default": 0,
  "rules": { "validation": { "min": 0, "not": { "from": 1, "to": 99, "say": {
    "en-US": "Write 7 % as 700.",
    "de-DE": "7 % wird als 700 geschrieben." } } } } }
```

Here a rate is kept in hundredths of a percent, and 1 to 99 is a rate somebody wrote as a percent. 0
is still a rate. `say` holds 1 to 300 characters a language and always `en-US`; the record form shows
the reader's language, or another of the same first part (`de-AT` reads `de-DE`), or US English.

It is judged on a new row, and on a change where the value changes. A value the row holds already is
no change when it is sent back, as the record form sends every field, so a row stored before the rule
can still be edited. `min` and `max` are judged whenever the value is sent. A form, the data address
and a public entry are refused alike: `422` with `refused-range` and `words`, or
`PUBLIC_WRITE_REFUSED` with `params.reason` and `params.words` for a guest. An import leaves the row
out, and its preview and report name the column and `refused-range`. Only a number column takes it, and its fixed `default` may not lie in the range. Needs Adminium 0.4.25.

#### Links to some rows

`linkable` says that a foreign key names only a row meeting some conditions: a quote line names a
price-list line that is still offered, so a rep cannot price a quote from a retired line the list
no longer gives.

```json
{ "ref": "price_id", "type": "fk", "references": "price_list", "nullable": true,
  "rules": { "linkable": { "where": [{ "column": "active", "eq": true }] } } },
{ "ref": "list_rate", "type": "decimal", "scale": "currency", "nullable": true,
  "rules": { "copy": { "via": "price_id", "from": "list_rate", "mode": "always" } } }
```

`where` is 1–8 conditions on the row the link names, in the shape a move's
[`linked`](https://docs.adminium.dev/reference/manifest/#conditions-a-move-waits-for) takes: `{ "column", <one test> }`, the test `eq` or `in`
(values that fit the column), `isNull`, or `gt`, `gte`, `lt` or `lte` on a number column. Every
condition must hold. The rule's column is a foreign key, and each condition names a column of the
table it points at that is not a `secret`.

- **When it is judged.** On a new row that names a row, and on a change that moves the link to
  another row. A change that leaves the link as the row holds it, or sends it back as it stands (as
  the record form sends every field), is no move: a line naming a price retired since keeps it while
  its quantity changes. An empty link names nothing, and is taken.
- **Who it holds.** Everybody, an admin and the owner too: it is the data's own rule, not a
  permission. It holds on every door a row is written through: a form, a bulk edit, a record's
  action, an automation, the public API, an import (a new line, and a matched line that moves the
  link) and sample data. An undo puts a row back as it was. A row a rule or an
  [effect](https://docs.adminium.dev/reference/manifest/#effects) moves keeps the link it holds.
- **The refusal.** `422` `VALIDATION_FAILED`, the field's code `not-allowed` (the code a value
  outside `options` gets), naming nothing of the row the link named. Through the public API it is
  `PUBLIC_WRITE_REFUSED` with no column. A key that names no row at all is the foreign key's to
  refuse, as it always was; and somebody who does not [reach](https://docs.adminium.dev/reference/manifest/#whose-a-row-is) the named row is
  refused as for a row that is not there, before this rule is asked, so the rule never tells them
  whether a row out of their reach meets it.
- **Read as it stands.** The named row is read when the write is judged. A line retired at the same
  moment as a quote names it may still be named, as if the quote had come first.
- **A rule that can no longer be read.** When the link's relation is gone, or a column a condition
  reads is no longer on the table, no row can be shown to meet the rule: every new link is refused,
  and rows that already hold one keep it. Put the column back, or change the rule in Admin.

##### A row that must match the row written

`same` compares the named row with the row being written instead of with a fixed value: a site
visit names only a contact who works for the company of the visit's deal.

```json
{ "ref": "contact_id", "type": "fk", "references": "contacts", "nullable": true,
  "rules": { "linkable": { "same": [{ "column": "company_id", "as": "deal_id.company_id" }] } } }
```

`same` is 1–4 pairs. `column` is a column of the row the link names (here a contact's
`company_id`); `as` is a column of the row being written, or one link further, `<link
column>.<column>`: the column of the row a foreign key of it names (here the visit's deal's
`company_id`). Each pair must hold: both sides hold the same value. Two number columns are compared
as numbers, so `120.00` and `120.0000` are one amount; text stays text. An empty side holds nothing,
so a deal with no company yet matches no contact; an empty link is still taken. `where` and
`same` may be given together, and a rule gives at least one of them. Needs Adminium 0.3.28
(`linkable.same`).
