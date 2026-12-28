<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — Column rules; do not edit -->

# Manifest spec: requiredSchema — Column rules

- **When it is judged.** As `where` is, and also when a change moves the column `as` reads on the
  row (a visit moved to another deal), the contact staying: the visit would no longer be the
  deal's company's. The far row is read as it stands when the write is judged: a deal moved to
  another company, or a contact who changes company, keeps the visits that name them.
- **What the refusal says.** The same `422` `not-allowed` on the link's field, naming nothing of
  either row. The far row of `as` is read through the write's own handle; a writer who names a
  deal out of their reach is refused for that deal before this rule is asked, whichever contact
  the visit names.
- The validator refuses a column the linked table does not have, a secret on either side, a hop
  through a column that is not a foreign key, the link compared with itself, and two columns that
  can never hold one value (a number and a text). Admin checks that each column and link is
  there.

An operator may set the same rule on a column in Admin; Admin refuses one whose column is not a
foreign key, or whose conditions name a column the linked table does not have. The screens are
still the app's to filter: a picker that offers only active lines is kinder than a refusal.

#### Who may change a column

`changes` holds a column's changes to 1–8 guards. A quote's approval becomes approved or refused
only from asked, and never by the person who asked for it nor by the deal's owner; an enquiry's
deal is set only while the enquiry is claimed, and only by the person who claimed it:

```json
{ "ref": "approval", "type": "enum", "enum": ["none", "asked", "approved", "refused"],
  "rules": { "changes": [
    { "to": ["approved", "refused"], "from": ["asked"], "notBy": ["asked_by_id", "deal_id.owner_id"] } ] } }

{ "ref": "deal_id", "type": "fk", "references": "deals", "nullable": true,
  "rules": { "changes": [
    { "while": { "column": "state", "in": ["claimed"] }, "by": "claimed_by_id" } ] } }
```

| Key | What it says |
|---|---|
| `to` | 1–32 values of the column: the guard holds a change to one of them. Without it, every change of the column (a new row's value is a change from nothing). |
| `from` | 1–32 values the row holds before the change. A new row holds none, so it is never made with a value the guard holds. |
| `while` | `{ "column", "in" }` or `{ "column", "isNull" }`: another column of the row holds one of the values (or is empty, or not), before the change and as the change leaves it. Never a secret. |
| `by` | The only person who makes the change: the one a staff column of the row names (`claimed_by_id`), or `<link>.<staff column>`, the staff column of the row one of its foreign keys names (`deal_id.owner_id`), as the row stands before the change (a new row: as made). |
| `notBy` | 1–4 people who never make the change, named as `by` names one, before the change and as it leaves the row: naming somebody else in the same write changes nothing. |

A guard says at least one of `from`, `while`, `by` and `notBy`, and every guard that holds a change
must be met. A value sent back as the row holds it is no change and is not judged.

- **On every door.** The server judges it where it writes the row: a change on a page, a record's
  button (a `set` or a move is saved as a change), a bulk edit, a file brought in, the public API,
  a rule's step. History is not judged: an undo puts back what was, and an app's sample and seed
  rows say what happened then. A Super Admin is held to it like anybody.
- **Who is judged.** `by` and `notBy` judge the signed-in person who writes; an API key or a
  visitor is somebody no column names (never the `by`, never a `notBy`). A write Adminium makes by
  itself (a rule's step, a move when a moment passes) has nobody to judge: it is held to `from`
  and `while` only. A person read through a link the database no longer has holds `by` for nobody
  and `notBy` for everybody.
- **The refusal.** `403` `COLUMN_FORBIDDEN`, with the column and the reason: `change-from`,
  `change-while`, `change-by` or `change-not-by`; a file's line is refused by the same code, naming
  the column. What an update was judged on in the stored row is asked again by its statement: a
  row changed meanwhile is not written.
- **On the record page.** A button whose change a guard leaves to others is not shown to the person
  the row names in a `notBy` staff column of its own, and is shown only to the person a `by` names
  there (`stateActions[].notBy`, `.by`); one read through a link is left to the save. That is
  presentation only: the save refuses the change whatever a page shows.
- The validator refuses a value the column cannot hold, a change from the very values it goes to,
  a `while` on the column itself or on a column the table has not, a person who is not a staff
  column (`rules.staff`) of the row or of the table a foreign key of it names, a person named
  twice or both `by` and `notBy`, and a guard on a column Adminium decides (`copy`, `sequence`,
  `code`, `rollup`, `stamp`, `formula`, `format`, `lookup`, `perNight`), which no writer changes.
  Admin checks that each column and link is there. An app may add it to a column of a part of an
  add-on's [shape](https://docs.adminium.dev/reference/manifest/#tables-built-on-an-add-ons-shape).

#### Files in a column

`file` makes a column hold files a signed-in person uploads for it: a crew's sign-off keeps the
customer's signature and the job's photos.

```json
{ "ref": "signature", "type": "text", "maxLength": 64, "nullable": true,
  "rules": { "file": { "accept": ["png"], "maxBytes": 524288 } } },
{ "ref": "photos", "type": "json", "nullable": true,
  "rules": { "file": { "accept": ["jpeg", "png", "webp"], "maxBytes": 8388608, "maxCount": 6 } } }
```

A `text` column holds one file's id (`file_…`, 31 characters, so a `maxLength` is at least 31); a
`json` column holds a list of ids, of at most `maxCount`, read back as a list on every database.
`accept` takes `png`, `jpeg`, `webp`, `gif`, `pdf`, `office`, `zip`, `csv`, `text`, `markdown`,
`json`, `mp4`, `webm`, `mp3`, `wav` and `ogg`; never `heic`, a picture whose camera notes cannot be
taken out of it. From Adminium 0.3.43 it also takes a shop's assets (`file.assetKinds`): `svg`,
kept only as Adminium writes it again from its own tree without anything that could run, and
`glb`, `stl`, `3mf` and `woff2`, each read whole as it is uploaded and refused when it is not what
it says. See [Models, fonts and SVG pieces on public pages](https://docs.adminium.dev/guides/apps/public-assets/).

`accept` also takes `tiff` (Adminium 0.3.43): a TIFF is kept and handed back only as a download,
never drawn on a page. `maxBytes` may say up to 100 MiB (104857600) from Adminium 0.3.43, 25 MiB
before.

From Adminium 0.4.0-rc.16 `accept` also takes `m4a`, a phone's recording (`file.mediaKinds`), and
`vtt`, a film's captions (WebVTT, known by its first word), and an MP4 is known by every brand a
web encoder writes. A column whose `accept` names only `mp4`, `webm`, `mp3`, `m4a`, `wav` and
`ogg` may say a `maxBytes` up to 2 GiB (2147483648) from Adminium 0.4.11 (`file.mediaLarge`: the
releases before took such a manifest and could not finish its install); every other column stays at
100 MiB. The install's `files.allowedTypes` takes `m4a` and `vtt` by default, and an owner's saved
list takes them where it took `mp3` and `text`. See [Media](https://docs.adminium.dev/reference/manifest/#media). The install's own `files.maxBytes` still holds every upload, and the owner may set it
lower. A column may also say what a guest may upload into it (`upload`, below).
