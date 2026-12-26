---
title: Sample data
description: Load an app's example records to try it out, and take them out again later without touching the records you made or changed.
---

Some apps ship **sample data**: a few example records in the app's own tables, so a new install
has something to click through. Adding it is always your choice, and taking it out again removes
only what it added.

Adding and removing sample data needs the **Install and manage apps and add-ons** permission.

## Adding it

There are two ways in:

- **At install.** The **Sample data** box on the table check reads **Add sample data** and is
  **not** ticked. When you tick it, the records are added after the install has finished. If that
  part fails, the app stays installed and you can add the data later.
- **Later.** On the app's settings page (**Admin → Hosted apps**, then the app's name), the
  **Sample data** card shows **Not loaded** and an **Add sample data** button.

The dialog says how many records go into each table, how many images go to **Files**, and the
total, before anything is written. Nothing else in the database is touched.

What happens when you confirm:

- **All or nothing.** Every record is written in one transaction. If one is refused, nothing is
  written and the dialog says which table refused it.
- **Beside your records, never over them.** Sample records are added as new rows; they never
  replace or change a record you already have.
- **Your codes and numbers stay yours.** When a sample record carries a code or a running number
  that a row in the table already has, the sample's value is dropped and the column's own rule
  fills in a fresh one, exactly as for a record a person creates. A sample record that leaves a
  code empty gets one too, so a sample handover link opens. The code a shared link opens a record
  by is always made fresh: one printed in the app's package would open the same sample page on every
  install. See
  [Column rules](/guides/schema/column-rules/#filled-in-by-adminium).
- **Your settings stay yours.** A sample row meant for a table that holds one row, such as the
  app's own settings, is added only when that table is empty. When you already have a row there,
  the sample leaves it alone and uses it.
- **One of a kind stays one of a kind.** Any other column that must be unique (a weekday's opening
  hours, a day already closed) is never worked around: if a sample record would repeat a value
  one of your records holds, nothing is added, and the dialog names the table, the column and the
  value. Sample data is meant for tables that hold none of your own records of that kind yet.
- **Rules apply, automations do not.** The records go through the same column rules as a person's
  write, but no hooks or automations run, so a sample booking sends no email.
- **Images go to Files.** A picture the sample uses is stored in the **Files** library under the
  app's connection, like any other upload. See [Attaching files to records](/guides/files/).
- **Two apps' samples do not double a shared table.** When another installed app's sample already
  put the same row in a table the two apps share (the same `@label`, the same values, still as that
  sample wrote it), the row is taken as this app's sample row too and not written again: a copy of
  an app beside its original shows one menu, and the copy's sample orders are of the dishes already
  there. Removing one app's sample leaves such a row in place for the other; it goes when the last
  app that lists it removes its sample. A row that differs (a dish at another price), or that you
  changed since, is left alone and the app writes its own beside it.
- **A shared menu keeps its real dishes.** An app that shares a table with another app can leave
  its sample rows out once that table holds real ones. See
  [A menu two apps share](/guides/apps/shared-menu/#sample-data-on-a-shared-menu).

The card then reads **Loaded**, with the number of records and the date. It reads so only once the
whole add has finished, the samples of the add-ons added with it too:
`GET /api/v1/apps/<key>/sample-data` answers `loaded: false` while the add is queued or running,
however many records are in by then (Adminium 0.3.45 and later). An app's sample data can be loaded
once at a time: remove it before adding it again.

## Rows that name each other

List tables parents first: a row's `{ "@ref": "…" }` names a row before it. The one exception is a
link that may be empty. It may name a row further down, so a member can name their mandate and the
mandate its member. The rules are in the
[manifest reference](/reference/manifest/#rows-that-name-each-other). Needs Adminium 0.4.17.

## Sample times that follow the calendar

Sample times are written relative to the moment the data is added, on the venue's clock, so a
sample never looks stale. Three forms keep it believable whatever day and hour that is. The
fields are in the [manifest reference](/reference/manifest/#sample-data).

- **Days that keep their weekday.** A hotel's sample has a weekend stay. With
  `{"@day": 3, "@week": true}` its days count from the bundle's `weekAnchor` (a weekday such as
  `"tue"`) in the week nearest the adding day, at most three days either way. Added on a Tuesday
  or a Thursday, the stay still arrives on a Friday. A `@week` day needs the bundle to name its
  anchor.
- **A status that matches the clock.** `@byStay` sets some of a row's columns by where the adding
  moment falls against its two times: before the stay, during it, or after it.

  ```json
  {
    "arrive": { "@day": 3, "@week": true },
    "depart": { "@day": 5, "@week": true },
    "@byStay": {
      "from": "arrive",
      "to": "depart",
      "times": { "from": "15:00", "to": "11:00" },
      "before": { "status": "booked" },
      "during": { "status": "in_house" },
      "after": { "status": "departed" }
    }
  }
  ```

  `from` and `to` are columns of the row, or times written in place. A date is read at the
  `times` given (arriving from 15:00, leaving by 11:00), else at its midnight. A set with
  `"@skip": true` leaves the row out. A row takes `@byStay` or `@byClock`, not both.
- **A time the venue is open.** A pickup order 20 minutes from now is no use at 21:10 when the
  kitchen closed at 21:00. `{"@in": "PT20M", "@slot": "orders"}` is the first open time of that
  table's slot limit at least that far ahead: its hours, closures and pauses, on its grid. It counts
  the rows already there and the sample rows placed so far, so a time that is full is passed over.
  When today has no open time left, it is the next day the venue opens. It looks about two weeks
  ahead, and a limit with no open time in reach keeps the plain time. The table must keep a slot
  limit, and `@slot` takes no `@grid` of its own.

Sample rows are real rows to the app's rules. A sample pickup order takes its place in the slot it
lands on, and a sample stay takes its room for its nights, so guests see that much less on the
customer pages. Remove the sample data before you open for real.

## Rows for an add-on the app names

An app may ship sample rows for the tables of an add-on it names, in a file of their own:

```json
"sampleData": { "file": "seeds/sample.json",
                "addOns": { "stock-kit": { "file": "seeds/stock.sample.json" } } }
```

The file says which add-on it is for (`"addOn": "stock-kit"`) and lists that add-on's tables by
their short names. A table of the app itself that links into the add-on goes in the same file,
marked `"own": true`. A row may point at a row of the app's own sample or of the add-on's own
sample by its label (`{ "@ref": "…" }`), and name one of the app's tables with `{ "@table": "orders" }`.

The file may ship its own files, as the app's own sample file does: an `assets` map from a label to
`{ "file": "seeds/…", "sha256": "<64 hex>" }`, and `{ "@asset": "<label>" }` in a row. A label is
read within this file only. Pictures go in a picture column; an SVG piece or a 3D model (`.svg`,
`.glb`, `.stl`, `.3mf`) goes in a column of one product asset whose `accept` names its kind; a PDF
(`.pdf`) goes in a column of one download whose `accept` names `pdf`. Each file is held to what an
upload of it is held to (the column's `maxBytes`, an SVG cleaned, a model read whole, a PDF what
its first bytes say) and to its `sha256`. The files leave with the rows. Needs Adminium 0.3.51:
`adminium app check` asks for that floor when the file ships one. See
[the sample directives](/reference/manifest/#sample-data).

These rows are added with the app's sample while the add-on is installed in the same database,
connected to the app and switched on. They are listed as the app's, and removing the app's sample
takes them out again. A file that names rows of the add-on's own sample waits until that sample is
loaded, and is taken out before that sample is, own rows and all.

An app never ships an add-on's history: what was counted is the add-on's to write. A movement, a
level, a reservation, a balance, a receipt — any table a total adds up, or that holds a total — is
refused in the file. What an add-on's ledger writes **beside** its books is not history, and an app
may ship it: the rows that say which of the app's rows uses which of the add-on's (Inventory's
`links`: "this visit type offers the flu kit", "this dish uses these items").

```json
{ "format": "adminium.sample/1", "app": "clinic", "addOn": "inventory",
  "tables": [
    { "ref": "links", "rows": [
      { "source_table": { "@table": "appointment_types" }, "source_row": { "@ref": "type:nurse" },
        "kind": "kit", "kit_id": { "@ref": "kit:flu-vaccination" }, "qty": 1 } ] }
  ] }
```

Adminium reads which tables those are from the add-on's own manifest: a table is one when no
total adds its rows up, it holds no total itself, and every action of the ledger that writes it
writes only such tables. Such a row never fills the link to a posting's receipt.

### Things with no history, and asking the add-on for their stock

An app that keeps its goods in an add-on wants its own goods in its sample: a furniture firm's
desks, not the add-on's own sample. Two more words let the file bring them without typing any
history.

**A row a person could make by hand.** A table the add-on's ledger also writes (Inventory's
`items`, a purchase order) may be brought when a role of the add-on is granted `create` on it:
what somebody makes on a page, a sample may make too. The row leaves out every column the ledger
keeps (an item's average cost, a status the ledger moves) unless it cannot be made without it (an
order line's quantity), and names no receipt, so it arrives as
a thing with no history: an item with no stock, a document still a draft. A table only the ledger
writes (a movement, a level, a reservation) stays refused.

**`moves`.** A list of changes of state, made after the file's rows are in:

```json
{ "format": "adminium.sample/1", "app": "crm", "addOn": "inventory",
  "tables": [
    { "ref": "items", "rows": [{ "@label": "item:desk", "name": "Bench desk, 1400", "sku": "BD-1400" }] },
    { "ref": "receipts", "rows": [{ "@label": "opening", "kind": "opening", "place_id": { "@ref": "place:depot" } }] },
    { "ref": "receipt_lines", "rows": [
      { "receipt_id": { "@ref": "opening" }, "item_id": { "@ref": "item:desk" }, "qty_typed": 24, "unit_cost": "310.00" } ] }
  ],
  "moves": [
    { "ref": "opening", "to": "posting" },
    { "table": "receipt_lines", "to": "posted" },
    { "ref": "opening", "to": "posted" }
  ] }
```

Each move names one row by its label (`ref`) or every row the file wrote of one table (`table`),
and the state it goes to. A move is of a row of the add-on's that this file itself brings, never
of the app's own rows, and a file takes at most 50.

- **Each move is a real save**, made in the order written, by the person who adds the sample: the
  table's own rules judge it (the move must be one the table allows from where the row stands,
  with what it requires), and whatever the add-on's ledger hands to that move runs. In the
  example the add-on itself writes the stock point, the level and the movement, and its totals
  are its own.
- **What the ledger wrote is listed as the app's sample.** "Remove sample data" takes it out with
  the rows that caused it, and a total it fed elsewhere is worked out again.
- **A move that is refused undoes the file.** Its rows, and what earlier moves posted, are taken
  out again, and the add says which move was refused and why. The app's own sample file stays in.
- `moves` are for an app's rows for an add-on only. A manifest's own sample file, an app's or an
  add-on's, writes its rows as they should stand.

### A quiz's key

A quiz among the rows for a forms add-on brings its answer key in a file of its own, never in a row:
`"quizKeys": "seeds/school.quiz-keys.json"` beside the section's `file`, holding
`{ "format": "adminium.quiz-keys/1", "keys": { "<form row's @label>": <key> } }`. Adminium keeps each
key that fits its quiz, marked sample, and serves it only while the quiz and its host row are still
sample rows; "Remove sample data" takes it with the form. See
[Quizzes](/guides/apps/quizzes/#sample-quizzes). Needs Adminium 0.4.0-rc.16.

## Sample people

An app whose rows belong to people (a deal has an owner, a visit has a crew) brings its sample
people with it. Adding the sample data makes them as staff members marked **Sample person** on
the Team page. A sample person cannot sign in, is never sent mail, and cannot be renamed,
suspended, deleted or given another role by hand. They hold the app's own roles and sit in the
sample's teams, so a manager's page shows a team and a rep's page shows that rep's rows.

Removing the sample data removes them and their teams. A sample person one of your own records
still names stays until that record names somebody else; adding the sample data again takes
that person back instead of making a second one. If you already have a team called "Sales", the
sample's team is made as "Sales (sample)" and yours is left alone.

### Rules that run on sample records

Adding the sample runs no automations, but the sample's records are real rows afterwards: signing
off a sample job runs the app's rule for a signed-off job. A rule never hands a row to somebody who
cannot sign in, with one exception: a rule running on a **sample** record may name a sample
person (the aftercare call of a sample job goes to the sample rep who sold it). On one of your own
records a sample person is nobody, and the rule's log says so.

What such a rule makes is sample data too. Adminium adds those records to its list of sample
records, so **Remove sample data** takes them with the rest, and the sample record they belong to
goes with them. A rule-made record you have since written something of your own under (a note on
that aftercare call) is kept, like any sample record your records use. A record a rule made from
one of your own records is never on the list. Adminium 0.3.35.

## While it is loaded

The app's own pages in the dashboard show **Sample data is loaded** at the top, with **Remove it**.
Only people who can manage apps see this line.

Adminium keeps a list of every record and image it added, in a table of its own in the app's
database, named after the app's key with `_sample_data` at the end (for example
`pos_sample_data`). The **Data** card lists it as "Adminium's list of sample records". It is made the
first time you add sample data, and it is left out of the app's pages and of the public API.

A help desk does not send its own mails about a sample request (we got your request, it is solved,
did we help, a follow-up was opened). Each stays on the request as **Not sent (stopped)**, and its
text begins with "Sample data (never sent)", so you see what would have gone out. To see a real one
arrive, send the desk a request from your own address. A reply you write yourself is sent, on a
sample request too, and your colleagues are told as on any other. Adminium 0.4.17.

## Removing it

**Remove sample data** on the card, or **Remove it** on the banner, opens a preview first:

- **Removes** — how many sample records go, per table.
- **Kept** — the sample records you have made your own:
  - a sample record one of your own records uses is **always** kept, with the records it points at
    in turn. Removing it would break your record;
  - a sample record you edited since it was added is kept while **Keep the ones I changed** is
    ticked, which it is by default. The preview names them. Untick the box to remove them too,
    whatever state they are in.

What Adminium does by itself while the sample is in is not an edit of yours: a class that ends and
is marked taught, a total that moves, a membership's next period, a pay line. The rows it makes from
sample records alone (a mark for a sample booking) are sample records too, and go with the rest. A
row it makes for one of your own records is yours, and so is one that names somebody real only by the
address, phone number or name written in it: it stays, and the preview names the sample record it is about.

From Adminium 0.4.17 that holds for all of it: what a help desk does by itself on a sample request (a target told at
risk, a request closed after its days or handed back, a mail it sent and what became of it), a quiz handed in when its
time ran out, a time that moves because another did, a link the nightly deletion empties, and a column an update of the
app fills. Where Adminium cannot tell whether a person did something, the record stays.

What somebody makes while they [try the app as a customer](/guides/take-payments/#try-an-app-as-a-customer) goes too, whoever they tried it
for: the membership or the booking, what they signed, a booking they cancelled again, and the messages Adminium
wrote about them. The person they tried it for stays. What they typed on the app's own staff screens meanwhile
stays too, a location or a price or a customer. An order or a booking typed there goes only when a test payment was
taken on it, or when it names an order, a booking or a membership the trial made. Any other may be a real one: the
preview names it among the records you changed. A record that only names the **person** who tried it (your own entry
in the team, a note about them) is yours and stays, and that person with it (Adminium 0.4.15). So does what somebody
with a real account wrote on the customer screens in those hours, when it is no part of what was tried out. The
preview says by name what goes of the trying out.

A real record keeps the sample record it uses: a member's booking keeps its class, the class's room
and teacher, and the weekly slot it came from. The class counts its bookings again without the
sample's. A slot that stays goes on making classes: switch it off when you do not want them.

**Remove** then deletes the rest in one transaction. If the database refuses a delete because
something still points at a sample record, **nothing** is removed and the message names the table.

You can press it while Adminium is still at work on the sample, a timetable being made or a round of
memberships: the removal waits until that has finished and takes those rows too. When it takes longer
than half a minute, the dialog says so and what is left goes by itself soon after. Until then it is still
sample data, never records of yours, and **Add sample data** waits for it.

When it is done:

- **The dialog lists what stayed, and why:** your own records use it, it was changed since it was added (and in which
  columns), or it belongs to a record that stays. Nothing stayed: the dialog closes (Adminium 0.4.17).
- **Kept records are yours.** They leave Adminium's list and are never treated as sample data
  again.
- **The list ends empty,** so the card reads **Not loaded** and **Add sample data** is offered
  again. Adding it again starts afresh. Where a record you changed and kept holds something only one
  record may hold (a pay code, a room and an hour), yours stands for the sample's: the sample's own is
  left out, the rows that name it name yours, and yours stays when the sample goes. A record you made
  yourself that is in the way stops the add, and the message names the table, the columns and the value.
- **Images follow their records.** An image goes to the trash in **Files** unless a kept record
  still uses it, and is deleted for good like any other
  [trashed file](/guides/files/#deleting-is-not-deleting).

A message on the card says how many sample records stayed, if any.

### Rows a ledger's receipt names

A sample row that posted into an [add-on's ledger](/guides/apps/postings/) is named by that
ledger's receipt, as text. **Remove sample data** keeps such a row, as it keeps one a real row
links to, and says how many it kept — unless the receipt is itself a sample row of the same
removal, when both go. The balances the kept rows feed are added up again.

Sample rows are brought in as history: creating them posts nothing and is never refused by a
ledger.

## On uninstall

Uninstalling an app does not remove its sample data on its own: the records are rows in the app's
tables, and those tables are kept unless you choose to delete them. See
[Uninstalling](/self-hosting/installing-apps/#uninstalling). To start clean, remove the sample
data before you uninstall.
