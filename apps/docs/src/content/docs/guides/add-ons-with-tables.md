---
title: Add-ons that keep tables of their own
description: What an add-on may declare beside its code — tables under its own prefix, pages, roles, option lists, starting rows, emails, public entries — and how Adminium installs, updates and removes it.
---

Most add-ons draw something for an app: an invoice, a shipping label. Some keep data of their own:
a stock list, gift cards. From Adminium 0.3.18 such an add-on declares its tables, pages and roles
in its manifest, in the same words an app uses, and Adminium installs them the way it installs an
app. This page says what that means for you as the owner of the server. The fields themselves are
in the [manifest reference](/reference/manifest/#add-on-manifests).

## What it may declare

- **Tables**, always under the add-on's own prefix: the add-on `stock-kit` makes `stock_kit_items`,
  never `items`. A table of yours that already has one of those names is never renamed or changed:
  the check says so and the install stops.
- **Pages** in the dashboard, generated ones and screens of its own code, in a section of the
  sidebar that carries the add-on's name.
- **Roles** that open those pages and tables. Whoever installs the add-on is given its first role,
  so they can open what they just installed. Nobody else gets one until you assign it.
- **Lists of choices** for its columns, **document layouts** for its rows, **emails** it sends from
  a table of its own, and a few **starting rows** (units of measure, reasons, its one settings row).
- **Public entries**, described [below](#what-it-opens-to-the-public).

## One database

All of an add-on's tables go in one database, chosen at install and kept on its record. With one
database connected, nobody is asked. With several, the install dialog asks "Which database?" and
shows what will be made there before you confirm. An add-on cannot be moved to another database
later; uninstall it and install it again where you want it.

## The check, before anything is made

Admin › Add-ons shows, before you confirm: the tables it creates, the pages and roles it adds,
its lists, whether its tables start with rows, and what it would open to the public. The install
makes exactly that. If the database changed between the check and the install, the install stops
and asks you to check again.

An install that stops part way (a full disk, a lost connection) undoes nothing and says at which
step it stopped. Press Install again: it carries on from there, and nothing is made twice.

## Its pages are a screen, not a wall

A page of the add-on's own code is shown only to someone whose role holds that page. That hides
the screen. What actually protects the data is the same thing that protects every table in
Adminium: a person reads or writes one of the add-on's tables only with a role that grants that
table, whichever screen or API they come through.

The page's code is handed out the same way: only to someone who may open the page, and to nobody
while the add-on is switched off for the dashboard. Three rules keep that true:

- A page is built into a file of its own. A file a slot loads is served to everybody signed in, so
  an add-on whose page and slot name the same file is refused.
- A page's name opens it, so no two add-ons installed together may share one. An add-on whose page
  is named under another installed add-on's key (`inventory` naming `inventory-pro-stock` beside
  `inventory-pro`) is refused with `ADD_ON_PAGE_REF_TAKEN`.
- A version that drops a page takes the page back from the add-on's roles, and uninstalling takes
  it back from every role, your own included.

## The data kit

A page of the add-on's own code does not fetch its tables itself. It imports
`@adminium/add-on-data`, which the build aliases to a shim, and gets the dashboard's own parts and
hooks: the signed-in reader's grants, the dashboard's cache, its look in light, dark and
right-to-left. A manifest whose pages use it says `"hostApi": 2`.

```tsx
import { Card, DataTable, StatusPill, useAccess, useRecords, useWrite } from '@adminium/add-on-data';

export default function Transfers() {
  const { rows, loading } = useRecords('transfers', { sort: [{ column: 'id', direction: 'desc' }] });
  const { canCreate } = useAccess();
  // …
}
```

Tables are named by the add-on's own short names (`transfers`, never `inventory_transfers`).
Nothing a page does through the kit is something its reader could not do on a generated page: a
read or a write the role does not grant is refused the same way.

| Hook | What it gives |
|---|---|
| `useRecords(table, options?)` | A filtered, sorted page of rows, and whether more exist. The server filters and pages. |
| `useRecord(table, key)` | One row. |
| `useRead()` | `list` and `get` as promises, for a read made when something happens (a scan, a run over a sheet's lines) and not while the page is drawn. |
| `useWrite(table)` | `create`, `update`, `remove`, and `createEach` / `updateEach` for up to 500 rows, one save each. `updateEach` takes `{from}`, the state the rows were seen in, and answers what a ledger said of each row. `remove(key, { reason })` says why, for a table that asks ([Removed rows](/reference/manifest/#removed-rows)). |
| `useTreeWrite(table)` | A row with the rows under it in one save, and a `dryRun` of it. |
| `useStateMove(table)` | Makes one of the table's declared [actions](/reference/manifest/#buttons-on-a-record) on a row. |
| `useAccess()` | `canRead`, `canCreate`, `canUpdate`, `canMove`, `has(feature)`, and `currency`: the currency of the database your tables are in, or `null` when the owner set none. From Adminium 0.4.17 also `timeZone` and `timeZoneGuessed`: see [Times on your pages](#times-on-your-pages). |
| `useLookUp()` | Finds a row by a typed or scanned code, through the add-on's [`lookUp`](/reference/manifest/#what-a-typed-code-may-find). |
| `useWords(id)` | Asks the add-on's [stock words](/reference/manifest/#stock-words) about up to 60 rows. |
| `useDocument()` | Draws a document for a row and opens it, or prints it. |
| `useExport()` | Starts an export of a table's rows and downloads it. |
| `useFormSummary(formId)` | A forms add-on: the form's results, counted by Adminium over every answer (per choice, per score, per star, the recommend score, answers per language, and how many were invited and answered), under the reader's read grant on the answers. No row reaches the page. From Adminium 0.3.40. |
| `useFormTables()` | A forms add-on: the tables an app opens to forms (its `publicAccess` entry under the key `forms`), each with its app's name and the columns an answer may fill, the link columns marked (filled only from a named survey's invitation). A page lists them and reads none of their rows. From Adminium 0.3.40. |
| `useUpload(table, column)` | `upload(key, file, { name? })` puts a file into a file column of one of the add-on's own rows: the bytes are judged by the column's rule, then the row is saved with the file. Answers the reference the column holds, the file's id, name, type, size, and `removed`: what was taken out of an SVG. See [Files in its own columns](#files-in-its-own-columns). From Adminium 0.3.43. |
| `useLiveTable(table, { enabled? })` | Follows one of the add-on's own tables: whenever a row of it is written, by anybody and through any door, the page's lists and rows of that table are read again. They are also read again each time the live line comes up, because what was written before that was told to nobody. Only while the reader may read the table; nothing of the row is handed to the page. From Adminium 0.3.64. |
| `useQueueSession()` | The session an [offline queue](#saves-made-with-no-signal) sends through, as the signed-in person. From Adminium 0.4.14. |
| `useWorkOutAgain(ledger)` | `ask({ table, key, posting })` has a row that produced nothing in one of the add-on's ledgers [worked out again](/guides/apps/postings/#worked-out-again), for somebody with the right the action names in `again`. Answers `{ state, rows, reason? }`: `made`, `nothing` (still no row), `not-due` (nothing to work out) or `refused`. A missing right throws and stands in `error`. Asking twice writes once. From Adminium 0.4.17; absent before. |
| `useKept(name, { table, … })` | Rows as `useRecords` gives them, kept on the phone for a page that says [`offline`](/guides/apps/without-a-signal/), with `live` and `asOf`. From Adminium 0.4.17. |
| `openAssistant({ prompt? })` | Not a hook: a call for a button's press. Opens the assistant's panel beside the page, with `prompt` (cut to 4,000 characters) in its box for the person to read and send; nothing is sent by the call. Answers `false`, and opens nothing, for someone who may not use the assistant. From Adminium 0.3.64. |
| `studio` | Not a hook: Adminium Studio's calls, where the server's operator switched Studio on. `studio.available` is true only there, for someone whose role has **Make content with AI**: ask it before offering anything (`studio` itself is absent before 0.4.5). `presets()` lists what Studio makes for the apps installed here, in the person's language, each with its inputs, the record columns it `reads` (of the record, a row it links to, the rows that link to it, or the one row of a settings table, never a secret or personal column), its outputs and its credits, and beside them `tables`: for each app and add-on installed here, its short table names as this database names them (`{ "ecommerce-shop": { "products": "ecommerce_shop_products" } }`), which a page uses in its record picker, a run's `record` and its saves; `credits()` what the account has left. `run({ preset, inputs, record? })` runs one: inputs are words or `{ fileId }` of a picture the person may read (at most the preset's `max_pictures`, 4 unless it says more and never past 8, 5 MiB each), `record` is `{ connectionId, table, id }` (the table by its real name, or the preset's short name). Only the columns the preset reads leave the server, as the person reads them, and pictures only cleaned. Texts come back as they were made; each picture, and each file that is no picture (a print PDF, an MP4 video, kept only where the server takes that kind), as the person's own new file (`fileId`), marked as made with AI, which a save puts into a column; `notes` say what was changed on the way, or a file that was not kept. A long job answers 202 with its id and `poll_after` (and `queued: true` while it waits its turn): `poll(id)` until it is no longer `running`. A job's results are kept on the server the first time a poll finds it done, for its person alone, after a restart too, for a week. A refusal is thrown with the server's `code` and Studio's own `message` (`STUDIO_NO_CREDITS` carries `billing_url` in `details`, for an "Add credits" button). |
| `ai` | Not a hook: own-key AI, through this server's own AI connection and picture maker, for someone whose role has **Make content with AI** (`ai` itself is absent before 0.4.5). `ai.text({ prompt, system?, schema?, maxTokens? })` answers a prompt (at most 32,000 characters; a system text at most 8,000; at most 8,000 tokens back) on the person's daily AI allowance, the one the assistant counts; with a JSON `schema` (its root an object, at most 16 KB) the reply comes back as `json`, checked against it and asked again once when it does not fit. `ai.pictures({ prompt, shape?, count?, connectionId? })` makes up to 4 pictures with the picture service chosen for the Designer, on the same daily counts, each kept as the person's own new file (`fileId`), marked as made with AI. No picture goes in: the services take words only. A refusal is thrown with the server's `code` (`AI_ALLOWANCE_USED` carries `resetsAt` in `details`). |

The parts are `Card`, `Grid`, `Stack`, `Sheet` (with `SheetHeader`, `SheetBody`, `SheetFooter`),
`StickyBar`, `Divider`, `Skeleton`, `DataTable`, `Stat`, `KeyValueList`, `StatusPill`,
`ProgressBar`, `Pagination`, `MonoText`, `Field`, `Input`, `NumberInput`, `Textarea`, `DateInput`,
`Select`, `Combobox`, `Switch`, `Checkbox`, `RadioGroup`, `RadioCard`, `ToggleChip`, `InputGroup`,
`Menu`, `MenuItem`, `ConfirmModal` and `Link`, and three for work [on a phone](#on-a-phone):
`MapView`, `SignaturePad` and `PhotoInput`.

Three things to know:

- **Lay a page out with the parts.** A class of your own is in no stylesheet the dashboard
  loads. A part carries no words: pass every label from the add-on's own strings.
- **Money and decimals are text** in a row, so no figure is rounded on the way.
- **An older Adminium has no kit.** Importing the shim there throws, and the dashboard shows "This
  page needs a newer Adminium." in place of the page. `compatibility.minAdminiumVersion` keeps the
  add-on from being installed there in the first place.

### Printing from a page

`useDocument().open(kind, table, key, options?)` draws one of the add-on's
[documents](/reference/manifest/#documents) for a row of one of its tables and opens it;
`{ "print": true }` opens the print dialog, and `paper` picks one of the papers the kind lists
(`a4`, `letter`, `receipt-80mm`, `a6`). The reader must be able to read everything the document
reads. A document that prints a [money code](/reference/manifest/#documents-that-print-a-money-code)
is kept nowhere, so it is not in the documents register: pass the `once` ticket the create
answered to print the code that was shown once.

### Times on your pages

From Adminium 0.4.17, `useAccess()` gives `timeZone`: the time zone Adminium holds for the database
your tables are in, as an IANA name such as `Europe/Berlin`. Emails and reminders write their times
in it. Draw a row's times in the same zone, not in the browser's, so a page and an email name the
same hour:

```tsx
const { timeZone, timeZoneGuessed } = useAccess();
const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: timeZone ?? 'UTC' });
```

- `timeZone` is `null` when the database has none. Emails are then in UTC.
- `timeZoneGuessed` is `true` while the zone is only the server's own and nobody has set it. On a
  server that runs in a container that is mostly UTC: say which zone the times are in. An
  administrator sets it under **Data connections › Regional settings**, or answers the question about
  it on **Getting started**.

### Files in its own columns

A column of one of the add-on's tables holds files when its manifest gives it a
[`file` rule](/reference/manifest/#files-in-a-column): the kinds it takes and how large one may be. A
page puts a file there with `useUpload`:

```tsx
const { upload, uploading, error } = useUpload('bases', 'outline_file');

const done = await upload(base.id, picked); // a File from an <input type="file">
if (done.removed.length > 0) say(`We removed ${done.removed.join(', ')}.`);
```

It does what a record form does, in two steps. The bytes go to the files route for that table and
column, where they are read whole: a file of a kind the column does not take is refused by what it
is (not by its name), an SVG is kept only as Adminium writes it again (a script, an event handler
or an editor's notes are taken out, and named in `removed`; a part that would draw something else,
such as a `foreignObject`, refuses the file), and a WOFF2 font, a GLB, STL or 3MF model is checked
before it is kept. Then the row is saved with the reference in the column, through every rule of
the table. That save is when the file becomes the row's.

The reader needs `update` on the table, and their role must be able to write that column. A
reader without them is refused (`403`), and so is a file the column does not take (`415`, with a
sentence that names what was wrong). A file whose save is refused is thrown away at once.

`useUpload` is absent from an Adminium older than 0.3.43. Check for it before offering an upload
(`host.data.useUpload` is undefined there), and ask for 0.3.43 in
`compatibility.minAdminiumVersion` once the add-on relies on it.

### On a phone

Three parts for a page somebody uses outdoors. They are the parts an app's own screens
[mount](/guides/apps/kit-parts/), drawn in the reader's language and theme, and each fetches its
code only when a page draws it. They need Adminium 0.4.14 (`host.data.MapView` is undefined
before).

```tsx
const { MapView, SignaturePad, PhotoInput } = host.data;

<MapView
  pins={stops.map((stop) => ({ id: String(stop.id), lat: stop.lat, lng: stop.lng, label: stop.name }))}
  selected={open}
  onSelect={setOpen}
  route
  aria-label={words.stops}
/>
<SignaturePad table="proofs" column="signature" value={signature} onChange={setSignature} label={words.sign} />
<PhotoInput table="proofs" column="photos" value={photos} onChange={setPhotos} max={4} label={words.photos} />
```

- **`MapView`** draws pins, and the same places as a list beside them, so nobody needs the map to
  read the page. A pin with no position is left out. `route` draws the way through the pins in
  their order and says how long it is; hand it a function to measure it yourself. `onMovePin(id,
  { lat, lng })` lets a pin be dragged, or moved with the keyboard: save the new place there, and
  answer `{ refused: 'why' }` to put it back. Whether maps are shown is the server's setting, so
  say [`"maps": true`](/reference/manifest/#maps) in the manifest for the install to ask. With maps
  off, the list is what is drawn.
- **`SignaturePad`** and **`PhotoInput`** put files into a [file column](#files-in-its-own-columns)
  of one of the add-on's own tables. They send the bytes, and hand `onChange` the reference to
  save with the row. The reader needs the same rights as for `useUpload`.

### Saves made with no signal

`@adminiumjs/app-kit/offline` keeps a save on the phone when there is no signal and sends it, once
and in order, when there is one again. On an add-on's page, give it the session from
`useQueueSession()`:

```tsx
import { openQueue, phoneStore } from '@adminiumjs/app-kit/offline';

const session = host.data.useQueueSession();
const queue = useMemo(() => openQueue({ session, store: phoneStore(session.storeName) }), [session]);
useEffect(() => queue.watch(), [queue]);
```

- **A table it creates rows in needs a retry key**, or a reply lost on the way could make a row
  twice: a `text` column, `unique`, nullable and at least 43 long, with the
  [`retryKey` rule](/reference/manifest/#column-rules).
- **It sends to the add-on's own tables only**, under the person's own rights. A rule of the table
  that refuses a line leaves it in the list with the reason.
- **What is kept belongs to one person.** When somebody else signs in on the same phone, nothing is
  sent as them. Signing out asks first while something was not sent, and then deletes it.
- **A photo or a signature waits too**: hand `queue.fetchFor(…)` to the part as its `fetch`.
- A page that opens again finds what it had kept. Opening the page itself needs a signal, unless the
  page says [`offline`](/guides/apps/without-a-signal/).
- **`OfflineBar`** draws the line above the page: since when the rows are, how many saves wait, and
  the list of them with a way to take one off. Hand it `queue`, `asOf` and `describe`. From Adminium
  0.4.17.

### Reading an app's prices

An add-on's features may cost the shopper something, and the price is the app's: each app sells
them at its own price. The app keeps it on a row of its own that links to the add-on's row with
[`addOnLink`](/reference/manifest/#binding-an-add-on-to-the-apps-rows), and a page of the add-on reads it
there. Nothing new is granted for it.

```json
{ "ref": "options", "columns": [
  { "ref": "feature_id", "type": "int", "nullable": true,
    "rules": { "addOnLink": { "addOn": "customiser", "table": "features" } } },
  { "ref": "price", "type": "decimal", "scale": 2 },
  { "ref": "cost", "type": "decimal", "scale": 2 } ] }
```

A table with a link into one of the add-on's tables is one of those that hand it rows, so the
kit's read lists it as `maker:options`, and `useRecords('maker:options', …)` reads it. The page
reads it with the reader's own grant on the app's table, which the app's role gives. Give it only
the link and the price:

```json
{ "key": "designer", "name": "Designer",
  "permissions": ["table:@options:read"],
  "limits": { "options": { "readable": ["feature_id", "price"] } },
  "tables": [{ "addOn": "customiser", "table": "features", "actions": ["read"] }] }
```

```tsx
const { rows } = useRecords('maker:options', {
  filter: [{ column: 'feature_id', op: 'in', value: featureIds }],
  columns: ['feature_id', 'price'],
});
```

The price comes back as text, so nothing is rounded. A page only reads such a table: a write there
is refused. A reader whose role does not read it is refused (`403`), so show the feature without
its price then.

## Starting rows

An add-on may ship rows its tables hold from the first second. They are written once, at install,
into a table that is empty, in the language of the person installing. They are your rows from then
on: change or delete them freely. Installing the add-on again over tables you kept adds none of
them a second time, and removing sample data never touches them.

## Updating

An update may add tables, columns and indexes to the add-on's own tables. Admin shows what it
adds first when it changes a table or would open something new to the public. While an update
runs the add-on does nothing; when it stops part way, press Update again.

An add-on installed on several databases (one copy for each app's database) runs one version
everywhere: **Update** on the Add-ons page updates every copy in turn, each through its own check
named by its database. An app whose new version needs a newer add-on is updated after every copy
of that add-on is.

A version that would let visitors see or do more through an endpoint they already use (its entry shows
one more column, lets them fill one more, drops a check, or changes in any way not known to be narrower) lists each such endpoint on the check, and the update waits until you tick
**Allow it**. Through the API, send `"publicWider": true`; without it the update is refused with
`PUBLIC_WIDER` before anything moves.

A version that keeps a table from roles that read it today lists the table and those roles, and what each loses. See
[A table only named roles read](#a-table-only-named-roles-read).

What you changed is kept: a page you edited, a rule you changed, a role you narrowed.

## Removing

Uninstalling removes its pages, roles, rules, email templates, public entries and keys. **Its
tables stay, with every row**, unless you tick "Also delete its tables" and type its key, which
needs Super Admin. A page you edited stays as an ordinary page of your own.

A key you made by hand that reads one of its public entries loses that entry too: it does not go
on serving a table the add-on left behind.

It cannot be removed while an app still hands rows to it or uses it for a feature that is switched
on; the dialog says which.

## A ledger, and code that decides

An add-on may keep a [ledger](/reference/manifest/#ledgers): tables Adminium writes for it inside
the save of another table's row, from rows the add-on's own code answers. The add-on thinks;
Adminium reads and writes.

The code is **one file**, a classic script with no `import` and no `require`, at most 512 KiB,
that sets `module.exports = { rows }`. `rows(input)` is called with the lines to plan, the rows
Adminium read for it (the action's `reads`), the add-on's one settings row, and the moment as
text (`now`, `today`, `zone`). It answers the rows to insert or update, any refusals, and — in
`words` mode — what is left of each line.

- **It is pure.** No clock, no randomness, no network, no timers: `Date`, `Intl`, `Math.random`,
  `fetch`, `setTimeout`, `eval` and `Function` are not there. The same input gives the same
  answer.
- **A moment is text in UTC**, `2026-05-01T06:00:00.000Z`, whichever database the rows are read from
  and whatever zone the server runs in: `now` and a date with its time in `reads`, `settings`,
  `written` or an input are spelled the same way, so the one can be taken from the other. A day is
  `2026-05-01`. (Before Adminium 0.4.17, SQLite's moments came as the server's own clock time with no
  zone.) MySQL and SQLite keep a moment as the server's clock shows it, which says the hour from two
  to three twice on one night in autumn: a server whose clock is UTC has no such night.
- **It is quick.** A call has 250 ms of computing time; a call over 50 ms is logged. Only the time
  your code computes counts, not the time a busy computer makes it wait. After two seconds by the
  clock a call is stopped either way. A call the computer kept from computing is made again at once;
  one that used up its own time has failed. The server waits on it, so a slow answer slows every
  request; code that runs out of its time three times in a row is left alone for ten seconds, in
  that database and for that question. Only calls a person makes in
  the dashboard count towards that: not those of a guest, a customer, an API key, a payment or an
  automation. One save by a guest, a customer or a public key may hand your code 800 KB at most (640 before Adminium 0.4.27),
  all its calls together: more is refused (`too-much`) before your code runs. A giving back has no
  such limit.
- **It is checked.** Every row it answers must be for a table and column the ledger's `writes`
  list, must hang under a row one of its reads returned, and is prepared, capped and settled by
  Adminium like any row. An answer that fails a check fails the save
  (`POSTING_REFUSED {reason: "planner-failed"}`) and leaves one audit row, `ledger.refused`, that
  says which check. A call that threw or ran out of its time fails the same way.
- **A row that may stand without it, does.** Where the action declares
  [`unavailable`](/reference/manifest/#ledgers) and every row it asks about allows it, a save goes
  through when your code cannot be asked, and also when it was asked and failed. The save leaves a
  receipt with the state `unplanned` and none of your rows. The same goes for a giving back.
  A save by a guest, a customer or a public key that your code failed to answer is refused all the
  same, or an order too large to judge would be the one that always goes through. Say
  `unavailable.public` where such a save may stand too. (What such a person gives back always
  stands.) If a setting of yours can forbid what the
  column allows, name it in `unavailable.allow.unless`, and under it such a save is refused for
  staff as well.
  Adminium asks again by itself: about 15 seconds later, then after growing pauses, the oldest
  receipt first, each answered once. A receipt without an answer holds the later ones back for its
  first five tries, and no longer than 15 minutes after it was saved; the later receipts of the same row always wait for it. After 20 tries, or a
  week, Adminium stops asking and tells the Super Admins; the time your add-on is away, or
  switched off, does not count. A rule that cannot be asked (your add-on is switched off for its
  app, or the rule names something you do not have any more) holds back its own rows only, and the
  Super Admins are told at once why. **Studio → Add-ons** shows what waits, why, and a button that
  asks at once.
- **A save that needs all of them first says so.** A stock count is laid beside what the books say,
  so a sale still waiting would be taken off twice. An action with
  [`settledFirst`](/reference/manifest/#ledgers) has what waits worked out at once, for up to four
  seconds; while some is left it is refused (`POSTING_REFUSED {reason: "rows-waiting", waiting}`)
  and may be tried again. A row that had its first five tries, or was kept more than 15 minutes ago
  and still gets no answer, or whose rule cannot be asked, does not hold it back: the save goes
  past it, and from then on Adminium does not work that row
  out by itself. In **Studio → Add-ons** a person has it worked out, or closes it because the count
  has it in it already. Both buttons are there from the 15 minutes on.
- **This is hardening, not a sandbox.** It stops mistakes, not an attacker. So the file runs only
  when its package is one this server can vouch for: bundled with this release or an earlier one
  (from add-ons 1.0.48 on, known by their exact bytes), downloaded from the catalogue, or put in
  the host's own add-on folder (`ADMINIUM_OPERATOR_ADD_ONS`). Any other
  package uploaded by hand installs, and every save that would ask its code is refused
  `add-on-unavailable` until that version is released. On a developer's own server,
  `ADMINIUM_ADD_ON_DEV_TRUST` names the add-ons whose code runs as it is.

**An uninstall lets go of holds.** When an app is removed with its tables, Adminium first gives back
every round of its rows that only holds something, by a `reverse` your code answers like any other.
A round taken for good stays as it is.

**A receipt belongs to one row, not to its number.** When an app is removed with its tables, or a new
row gets the number of one that is gone, the old receipts are set aside: the table they name gets
`~` and the receipt's id behind it (`shop:orders~812`), so they are never taken for the new row's.
They are not deleted, and your rows still point at them by `receipt_id`. A table of your own that
keeps a row's `source_table` and `source_row` is yours to look after: Adminium does not change it.

The contracts package ships a conformance suite, `postingRowsConformance`, that an add-on's own
tests run over its case table: every answer inside `writes`, a give-back that nets to zero, two
calls that agree.

## Checking a design

An add-on that keeps designs may answer the question an order line asks before it is ordered:
does this design stand, and which priced features does it use? It declares
[`addOn.checker`](/reference/manifest/#the-design-question) and provides the contract
`design-check`, version 1, as one more method of the same kind of file: `module.exports = { check }`,
pure, at most 250 ms of computing time, run only from a package this server can vouch for. An app asks it with a
[`check`](/reference/manifest/#a-design-an-add-on-checks) rule on its order lines.

`check(input)` is called once for the save's lines (and once for the dry run, the same way):

- `mode`: `save` or `dry`;
- `lines`: for each line that names a design, its `key`, the `design` row, the `rows` of each
  declared read by its `id`, the feature codes the line pays for (`paid`, each once, sorted), and
  the design's `files`: `{ column, kind, size }` for each file a file column of the design holds
  (`kind` its type as stored, `size` in bytes; `""` and `0` for a file that is not there), never
  its bytes;
- `settings`: the add-on's settings row; `version`: its installed version.

It answers `{ lines: [{ key, ok, used, refusals }] }`: one entry for each line and no other, the
features the design `used`, and `refusals` (`{ part?, reason }`, from the closed list) exactly
when `ok` is false. The answer is checked before it is read; a fault in it refuses the save.
Adminium then holds each line to it: a refusal refuses the save, and the features used must be
the features paid for, both ways. There are no fonts: a rule about how much text fits is
arithmetic on the sizes the design declares (its most characters at its base size, scaled by the
size chosen), the same arithmetic the browser runs.

The contracts package ships `designCheckConformance` (in its testing entry, beside
`priceAdjustConformance`) for an add-on's own tests to run over its case table — the answer's
shape, every line answered once, a dry run answered as the save, the same answer twice — and
`checkQuestion` to build a question the way Adminium puts one.

## A panel on another table's record

A page of the add-on's own code may also be drawn on another table's record page:
[`addOn.panels`](/reference/manifest/#a-panel-on-another-tables-record) names the file, the
add-on's table that the record links into, and the tab's title. The panel is handed the record and
the key of the row it links to, and runs with the data kit of the add-on's own tables. It is
shown only to a reader who reads the record, holds a grant on that table of the add-on's, and
holds the panel's permission, which the add-on's roles grant as `page:@<id>:view`.

## What an app's roles may hold of its tables

An app that names the add-on may give its own roles a hold on the add-on's tables: a hotel's
housekeeping adds stock transfers, a sales team reads what is in stock. Those rows are the
add-on's, and another app may use them too. So the add-on says how far an app's role may go, table
by table, with [`appGrants`](/reference/manifest/#what-an-apps-role-may-hold-of-an-add-ons-table):
which actions, and which columns it may read, change or fill in.

```json
{ "ref": "items", "columns": [ … ],
  "appGrants": { "actions": ["read"], "never": ["cost_avg", "supplier_cost", "value"] } }
```

- **Say it for every table an app may use.** Once one table has it, a table without it is given to
  no app's role.
- **Name what an app may write.** `writable` and `creatable` are lists, never "every column". Leave
  out what decides where something is sent or what it costs: a supplier's address, a price.
- **Keep back what only your own staff should read** with `readable` (the only columns) or `never`
  (every column but these). A secret is never read either way.
- An add-on that says nothing is held only by its own shape, as before: no hold on a ledger's
  receipt table, read only on a table its ledger writes. Add `appGrants` in a release that asks for
  Adminium 0.3.28.

### Rows that are somebody's

A driver should see their own stops, an employee their own shifts. Say on the table whose a row is, with a
staff column and [`belongs`](/reference/manifest/#whose-a-row-is); a table that hangs off it says so through
its link:

```json
{ "ref": "runs", "belongs": [{ "column": "driver_id" }],
  "columns": [ …, { "ref": "driver_id", "type": "text", "maxLength": 36, "nullable": true, "rules": { "staff": true } } ] },
{ "ref": "stops", "belongs": [{ "via": "run_id" }], "columns": [ … ] }
```

This limits nobody by itself. Your own role is held to its rows with
[`limits`](/reference/manifest/#whose-a-row-is) (`"stops": { "rows": { "read": { "reach": "own" } } }`), an app's
role with `limit.rows` in its [`tables`](/reference/manifest/#a-role-on-an-add-ons-tables), and the owner can set
or lift either under **Roles & permissions → Rows**. The limit then holds on every way to a row: lists, counts and
search, dashboards, exports, files, live updates and the assistant.

- **Ways lead through your own tables.** They cannot name an app's: several apps may use the add-on, and it may be
  installed before any of them. An app that wants its own rows to decide uses
  [`host`](/reference/manifest/#a-role-on-an-add-ons-tables).
- **Rows nobody has yet are every app's**, unless the table says which app a row is of
  ([`appGrants.appColumn`](/reference/manifest/#what-an-apps-role-may-hold-of-an-add-ons-table)). With two
  apps on one add-on, a role that also reads the unassigned rows (`"unowned": true`) reads the other app's
  too. With the column, it is held to its own app's.
- **Say it from the first release that has the table.** A later release that names more people to a row, or drops
  `belongs`, changes what apps' roles hold: the first asks the owner before it is given, the second takes those
  roles' hold of the table away.
- `private` and `readLog` are not taken on an add-on's table.
- Needs Adminium 0.4.14.

## A table only named roles read

A role that may use every table reads your add-on's tables too: Viewer, Editor, Admin, and any role an owner made like
them. For a table such as working hours or absences that is too many people. Give it `access`:

```json
{ "ref": "hours", "access": "named", "columns": [ … ] }
```

Only a role that names the table then reaches it: one of your own (`"table:@hours:read"` in its `permissions`), an app's
role through its [`tables`](/reference/manifest/#a-role-on-an-add-ons-tables), or one the owner gives the table under
**Roles & permissions**. That holds for lists, search, exports, the activity log, the generic record pages and the
assistant, for live updates, imports and scheduled reports, and for what a role is told through a link: how many such rows
hang off a record is said only to a role that reads the table. An endpoint, a scope or an API key over it is made only by
somebody who reads it. A Super Admin still reads it. The mark stays when the add-on is uninstalled and its tables are kept.

- **Say it from the first release that has the table.** When a later release adds it to a table that is in use, the
  update's check lists the table with every role in use that loses it, and what it loses. Pressing **Update** goes on.
  Through the API, send the check's `tablesClosedMark` as `tablesClosed`; without it, or with another list's, the update
  is refused with `TABLES_CLOSED` before anything moves. The same holds for an app's install or update that brings the
  add-on along.
- **Taking it off opens the table again** to every role that may use all tables. The check lists that the same way, and
  the update waits for the same word. A table the owner closed stays closed.
- **Who reads a row's history** ([`history`](/reference/manifest/#who-reads-a-rows-history)) is asked about in the same
  list: a release that adds or drops `"history": "named"` lists the table with the roles that read it, as an entry of its own
  whose one action is `history`.
- **A public endpoint made before stays**, and goes on showing what it shows: whoever looks after the public API decides
  about it.
- **Give your own roles the table in the same release**, or nobody but a Super Admin reads it.
- Needs Adminium 0.4.17.

What an app asks for past it is left out and named. As the owner, you see each role's hold with its
columns on the install check, under the add-on's row ("…'s roles get 6 of its tables"). An app
update that would let its roles do more with an add-on's tables shows what is new and asks before
it is given. An add-on update that narrows its `appGrants` narrows what the apps' roles hold at
once; one that widens them lists each app's role that would get more, and asks before it is given
(Admin's **Update** button allows it; through the API, `"roleTables": true`, or the update is
refused with `ROLE_TABLES_WIDER`).

## Rows a person holds

A pack of visits, a gift card or a membership belongs to somebody. When that person asks to be
forgotten, the row keeps their name while it is still worth something, and loses it after. The table
says how to tell, with `holders`:

```json
{
  "ref": "passes",
  "holders": {
    "live": { "status": "status", "open": ["issued"], "left": "uses_left", "until": "expires_on" },
    "people": [{ "email": "holder_email", "name": "holder_name", "phone": "mobile", "key": "holder_key", "forgotten": "holder_forgotten" }]
  },
  "columns": [ ... ]
}
```

- **`live`**: the row is worth something while `status` is one of `open`, `left` is above zero and
  `until` has not passed. A status listed in `waiting` counts whatever `left` says.
- **`people`**, 1 to 3: each person a row can name. `email` and `name` are their columns; `key` is the
  column ruled `customerKey` of the address; `sale` (`{ "table", "row" }`) names the columns that say
  which row of an app sold it. `forgotten` is a yes/no column, set when the person asks. Two entries
  with the same `forgotten` are one person.
- **`phone`**: the column with their number. Name it when somebody can hold a row with a number and no
  address (they joined at the till): the search, the download and the erasure by phone then find them,
  by the exact number. On a row that has an address, only the number goes. Needs Adminium 0.4.17.

An entry needs a `key`, a `sale` or a `phone`, and every column that is emptied must be `nullable`. What
hangs off such a row (its visits, its money in and out) is in the person's download without being named
here: mark a column of yours `personal` or `plainText` when it may say something of somebody else.

## Rules, tabs and stock words

Three more things are declared, not coded:

- **Rules it ships** ([`automations`](/reference/manifest/#automations)): installed with the
  add-on and shown on the rules page under "From your add-ons", where the owner switches them or
  edits a copy.
- **A tab on another table's record** ([`addOn.recordTabs`](/reference/manifest/#a-tab-on-another-tables-record)):
  the add-on's rows for a dish, a product or an order, listed on that record's own page. Where the
  add-on needs its own code there, it declares a [panel](#a-panel-on-another-tables-record).
- **Stock words** ([`addOn.words`](/reference/manifest/#stock-words)): "in", "low" or "out" for
  each row a page asks about, answered by the ledger's code with nothing written. Answer each line
  by itself: a page asks about many rows at once, and one row's answer must not depend on the
  others in the same question.

## What it opens to the public

An add-on may ask for two kinds of public access. Neither is opened by installing it.

1. **Entries served through an app's public key.** A gift-card add-on may let a customer read a
   card's balance by typing its code on the shop's own page. Such an entry is put on the public key
   of an app that names the add-on, and only when you tick **Allow public access** — and only if
   you may manage API keys. Left unticked, the add-on is installed and its entries wait.
2. **One link key of its own.** Whoever holds a row's link opens that one row and can only read
   it. It is made with the same tick.

The entries leave an app's key the moment the add-on stops being there for that app: when you
switch it off for the app, uninstall it, or update it to a version that drops the entry. Switching
it back on does not put them back by itself; Admin asks.

See [An app's public access](/guides/apps/public-access/#what-an-add-on-adds) for how this looks
from the app's side.
