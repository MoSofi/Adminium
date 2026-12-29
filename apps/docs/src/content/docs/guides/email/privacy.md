---
title: A person's data
description: Find everything kept about one e-mail address, download it for an access request, erase it in place, and set the privacy notice and the sender's postal address.
---

When somebody asks what you keep about them, Adminium finds it by their
e-mail address, across every app, and hands you a file to send them. The same
search says what an erasure would have to leave behind, and why.

This is the **privacy** permission (`system:privacy:manage`). It reads every
people table whole, past the table and row limits a role normally has, so only
the **Super Admin** holds it. Give it to another role on purpose (Team →
Roles) — for example to the person who answers access requests. The built-in
Admin role does not get it, on a new install or an old one.

On screen it is **Server settings → Privacy & public pages**, shown only to
whoever holds the permission. Its tabs are the privacy notice, **Your
websites**, **Tracking** (see [Visitors and Tracking](/guides/privacy/visitor-counting/)),
**A person's data** (find, download, erase) and **How long we keep things**. The
address you search for stays on the page: it is sent to the server in the
request, never put in the page's address.

## Finding a person

`POST /api/v1/privacy/find` with `{ "address": "…" }`. The address is compared
trimmed and in lower case, nothing more: `Marta.Kovac@Example.com` finds
`marta.kovac@example.com`, and never `xmarta.kovac@example.com`.

It looks in:

- every table an installed app declares as **people** (the manifest's
  `people` list, with the owner's changes), by the address column;
- each **copy** of a person the app declares on another table (a quote's
  recipient): by the address, or by the link back to one of the person's rows;
- the app's **outbox**: mail to the address, or to one of their rows;
- what they **hold on an add-on's tables** (a voucher, a gift card, a membership
  card), where the add-on says whose its rows are ([`holders`](/guides/add-ons-with-tables/#rows-a-person-holds)),
  and the add-on's mail to them about it. A row two people share (who paid, who it is
  for) is downloaded with this person's own part alone, without the other's name and
  address and without the words written on it. A code, and which member of staff did
  it, are left out. Somebody the add-on knows by a number alone is found by it, on the
  searches by a number. An app's owner sees the add-ons that only their app uses;
- the **consent history** and the **do-not-email list**;
- every forms add-on's **answers** given by the address (a sign-up still
  waiting for its confirmation too) and the **survey invitations** sent to it;
- **Pages they saw**: at Per visitor, the pages seen by a visitor who said
  yes and then sent a form with the address;
- what Adminium keeps itself: campaign mail sent to them and its failures,
  rendered documents, invoices, payments, the payment services' messages, the
  rules' run history, staff notifications, and files attached to their rows
  (on a row that is theirs only as a copy, the files its copy columns hold,
  and those the bin still keeps of them: the same files an erasure takes).

A record may have somebody else on it too: a quote for one person that another one signs. What
Adminium keeps about such a record is in a person's download only when it is surely theirs:

- a document, with its file, that is made out to their name or address;
- a payment they were asked for, or of a record whose documents are all made out to them;
- a notification that names them and nobody else;
- a file in a column of theirs.

For everything else of such a record, and for a document that only mentions the address, the search
says how many there are and names them by number or record, for you to look at. None of it is in a
download, neither yours nor the one a person makes on a public page.

An app may keep [two addresses for a person](/reference/manifest/#people): one for
letters, which a family may share, and one to sign in with. Only the address they sign in
with opens anything: what is kept under it, in every app, is theirs. The address for letters
was only typed in, so it finds the row it is written on and nothing else.

### Who is meant

The answer's `people` is a list of the people the address or the number may mean. Each has an
`id`, a `name`, the lists they are on (`places`) and what hangs on them (`holds`). `by` says how
they stand there:

| `by` | Who |
| --- | --- |
| `own` | the address or the number is theirs |
| `letters` | only their letters go to that address |
| `child` | a child with no address of their own, whom somebody on the list follows |
| `address`, `number` | what is kept under it on a row with nobody's name |

Two rows are one person only when they are linked, or proved with the same address, **and** carry
the same name. In doubt they are two. On an add-on's tables, what links to a row of theirs and
names nobody else goes with them, however they were found: the parts of a member's points are the
member's. Any other row with no name on it is nobody's in particular: it stands
on a line of its own (`address`), also beside the only person with a name, and `phoneEnds` says how
the phone numbers on such rows end, to tell whose they may be. Tick the people you mean: send their ids as `people` on the
routes below. A download or an erasure takes them alone, and everybody else stays as they are.
With one certain person `people` may be left out: they are taken with everything kept under the
address, and `namelessRows` in the answer (of the preview, the download and the erasure) says how
many rows with no name went along. With several it is `409` with
`reason: "choose-people"`. When a ticked person's rows or name have changed since the search, it is
`409` with `reason: "people-changed"`: search again.

### By a phone number

Send `{ "phone": "…" }` instead of `address`, on every route here. A number is compared by its
digits, however it was written. Where a row holds it without its country, only the digits
after the country's part are compared: such a hit comes with `maybe: true` and is never taken
unless it is ticked. A search with no hits says which forms of the number it looked for (`looked`).

"Download my data" on a customer page goes by the address the person signed in with and
their own row, never by an address they typed for their letters. A row with another person's
name on it is left out. Its `read-me.txt` says which rows were found by the address alone, and that
the business can be asked about anything else.

The answer lists each source with how many rows it holds and their keys. A
private table is not read. Secret columns are never read out.

## Downloading everything

`POST /api/v1/privacy/exports` writes a **.zip** with one JSON file and one
CSV file per source, in the background. One file is about one person: ask once for each. Only the person who asked can
download it (`GET /api/v1/privacy/exports/:id/download`), and only while they
still hold the permission. It is deleted after `retention.exportsDays` (30 days by default).

A copy of a person on another table is downloaded as the columns that hold
them (and the row's key), not the rest of the row.

Every row is counted. A file holds the first 2,000 rows of a source; when there are
more, `not-in-this-file.json` says of which source, how many were found and how many
are left out.

The pictures and papers on their rows are in the file themselves, under `files/`;
`files.json` lists each with its place there (`file`). One larger than 25 MB, or past
200 MB of files in one download, is named only, and `whyNot` says so. Files given with a
form's answers are named only. When a person downloads their own data on an app's page,
the file holds the pictures and papers they gave there; what the business put on their row
is named, and they can ask for it.

What a person holds on an add-on's tables (a card, a pass, a membership) comes with
what happened to it: the add-on's rows that link to it, up to three links away, each
table a source of its own (`held: "trail"` in the search). While another person is on
the card, or a row links to another person's, the words on it are left out. Never in the
file: a code that spends the card, which member of staff did it, and data a till sent
(JSON). An erasure leaves these rows; they say nothing of the person once the card names
nobody.

Form answers are downloaded whole as JSON, and as CSV with each question a
column of its own under its label in the language the answer was given in (a
choice by its label). An invitation is downloaded without its token's code.

## What stays

`POST /api/v1/privacy/what-stays` lists what an erasure leaves, each with a
reason the screen words in your language:

| What | Why | How long |
| --- | --- | --- |
| Rows of a table the app marks `keep: { law }` (theirs, a copy of them, or one that points at them) | tax, health, contract, safety or working time | as long as the app keeps them |
| Rows that only point at them, on a table a record class with a `law` names, and that the erasure empties nowhere else | the class's `law` | as long as the class keeps them |
| Rendered documents | an issued document is kept as it was sent | `retention.documentsDays`, or for good while it is empty. Then its file and every text it printed are deleted; its number, kind, day, currency and amounts stay |
| Invoices you wrote | tax | for good |
| The [original](/reference/manifest/#the-one-original-of-an-issued-row) of an issued invoice, listed with the invoices | tax | until the end of the eighth year after the year it was made, whatever `retention.documentsDays` says; for good while that is empty |
| Payments | payment records | for good |
| A payment service's messages | payment records | `retention.paymentEventsDays` |
| Rule runs, staff notifications | kept a while | their own retention settings |
| Data exports of a table | kept a while | until each expires |
| The do-not-email list | so they are never e-mailed again | for good, as a code, never the address |
| The address on a membership that still runs (`memberships`). Their own record is emptied at once, unless it is the membership itself | the period is paid for; it is cancelled at its end, and the message about it goes to that address | until the membership has ended. An address of somebody else who pays stays |
| What stands under the address their letters go to (`other-address`) | they never signed in with that address | until it is erased: search for that address too |
| What holds a number of theirs with somebody's name on it and no address (`other-number`) | it may be somebody else | until it is erased: search for that number too |

The same list, by kind and number and never with the data itself, is in the answer to an erasure
(`kept`), in the download (`not-in-this-file.json`) and in the activity log.

## Erasing a person

`POST /api/v1/privacy/erase/preview` with `{ "address": "…" }` counts what
an erasure would take (their rows, copies of them, their mail, consent
entries, campaign sends, files on their rows) and lists what stays (above).
`POST /api/v1/privacy/erase` with `{ "address": "…", "confirm": "…" }` does
it; `confirm` is what the preview's `confirm` asks for, typed again (any case), or the answer
is 409: the address or the number, or the name when you ticked one of several people.

An erasure ends a membership Adminium runs, with the period paid for (it is listed under what stays),
and nothing else. So the preview says two things to see to first:

- `running`: what of theirs still runs, by table. A class they are booked on, or a
  membership the app keeps by itself, goes on without a name. Read from the app's record classes: what `keep.while` names and is still open,
  and a row whose day in `keep.from` is empty or still to come, unless its state leads nowhere.
- `desk`, with a support desk: their requests still open, copies of their mail in a connected
  mailbox (Adminium deletes nothing there), and internal notes that may name them.

The person is erased **in place**: their rows are kept and emptied, so every
link to them stays whole (a deal still opens, a sent quote still reads as
sent). It writes as Adminium itself, not as you: no role's table or row
limits stop it half-way, no rule fires, nothing is mailed, and a copy that
follows another row is never moved.

- **Their rows** on each people table: the address, the name, the first
  name, the language, the consent column and the stamps it sets (who ticked
  it, and when), the opt-out mark, every column marked personal, and what the
  app's own "delete my details" empties. Never a key or a link. A field that
  may be empty becomes empty; a yes/no that may not reads "no"; a name that
  may not be empty reads "Erased person" in the install's language; a unique
  column that may not be empty gets a value of its own
  (`erased-…@erased.invalid` for an address, a domain no mail goes to). A
  column that can be none of these (a date that may not be empty) is left,
  and the answer lists it under `left`.
- **What Adminium worked out from those fields** on the same row (a formula: a
  short name, an address joined into one line) is worked out again from what is
  left. A unique one is emptied, and so is one marked personal.
  For people removed before 0.4.20 this is done once, after the first start of a
  newer version, wherever a removal left a sure sign on the row: the words or the
  address it writes, or the app's own "deleted at" stamp. The audit log then has
  one entry that says how many rows it was. See
  [Texts that may be left from removed people](#texts-that-may-be-left-from-removed-people)
  for the others.
- **Copies of them** the app declares on other tables. A row is theirs when
  one of their copies on it links to one of their rows, holds their address,
  or holds one of their phone numbers and names nobody (a number written
  another way, with a leading 0 or a country code, is the same number). On a row theirs by a link or the
  address, their copies go, each other copy of theirs with no link on it (an
  unlinked enquiry's name) too, and, when nobody else is on the row, every
  column marked personal (their own words on it: a stay's note, an enquiry's
  message). A row found by the number alone loses the number and nothing
  else, because a number may be shared (a household's, a switchboard's). One
  that has the number and somebody's name, address or link stays as it is:
  it may be somebody else's, and "What stays" counts it.
  Where a copy links to another person (a quote sent to one contact and
  accepted by another), only what is theirs by a link, the address or the
  number goes.
  Nothing else on the row changes. A table the app marks `keep: { law }` is
  left whole, and "What stays" counts their rows on it.
- **What an add-on made of their rows** (a stop on a van's round, made of
  their order), where the app and the add-on say so: the columns the add-on
  names are emptied, and rows it says go whole (a photo at the door) are
  deleted with their files. It finds them by the order they were made of,
  also while the add-on is switched off for the app.
- **Their mail** in each app's outbox loses its address; a message still
  waiting is skipped.
- **The pages they saw** are deleted, with the visitor they were joined to.
- **Their form answers** are deleted, a waiting sign-up's too; the **survey
  invitations** sent to them lose the address and the name and are kept, so a
  survey's invited and answered counts stay whole.
- **Their consent history** is deleted. **The do-not-email list** keeps their
  address as a code alone (added if they were not on it), so they are never
  e-mailed again; a link in mail sent before only ever says they are
  unsubscribed. The list is one for the whole server, even when the server
  sends for several businesses under their own senders.
- **Campaign sends** keep their state with the address and name emptied.
  Their downloads and the files on their rows are deleted, those in the bin
  too. Of a copy of them, the files its copy columns name go, and so do
  those the bin still keeps of the row that the audit log shows in one of
  those columns (a proof made again: the one it replaced). A file attached
  to the row and removed, never in a column, stays in the bin.
- **The audit log and removed rows** keep every entry (who changed what, and
  when), but the images of their rows lose the fields above, their own
  writes through a public page lose where they came from, and any text that
  still holds the address is emptied.
- Their customer sessions end and open sign-in links are taken back.

The erasure's own audit entry keeps the counts and a keyed code of the
address, never the address.

An erasure that is cut short (the database went away, a file store would not
answer) loses nothing: who it was about and what is left to do is written down,
sealed, before the first row is emptied. It goes on by itself within a quarter of
an hour, or at once when you erase the same person again, by whichever address or
number you asked before. The answer says `done: true` only when nothing is left and a second search finds nothing. A
search by that address says `unfinished: true` until then, and
`POST /api/v1/privacy/erase` with `finish: true` goes on with it. The list is
emptied as soon as the erasure is done.

### Texts that may be left from removed people

A removal before 0.4.20 left the texts Adminium had worked out from the person's
details: a short name, a full name joined from two columns. After an update they
are worked out again by themselves only where the row says for sure that a person
was removed there. A row that is just blank next to such a text proves nothing:
another program may have written a customer down with a full name and no more.
Adminium never changes such a row by itself.

It lists them under **Privacy → A person's data → Texts that may be left from
removed people**, each text as it stands and as it would be. The list is there
only while there is something to decide. Whoever may erase people chooses rows
and says one of two things:

- **Empty the chosen texts**: they are worked out again from what is left on the
  row, and the old text goes from the activity log. This can't be undone.
- **They are right**: the rows stay as they are and go off the list.

The same list holds **what an add-on may still have of a removed person**. An app can hand an order
to an add-on, a van's round say. If the add-on didn't yet say which of its rows hold people, or was
switched off meanwhile at such a version, a removal left the name and the address there. Once a
version that says it is installed, Adminium looks through the add-on's rows one time for the people
removed before (within an hour, also after a start). It empties by itself only what is certain: the
person was removed, and the order was emptied with them, or the law keeps it and the app wrote down
when they were removed, after the order was last handed over. The audit log gets one entry with how
many rows it was. Anything less certain is on the list, with the add-on's name. A row that the
add-on says goes whole, such as a photo at the door, reads "the row would be deleted".

A row on hold, or whose person has a name again, is not shown and never changed.
The list holds about 500 rows for each database, and of an add-on about 500 for
each app, and shows 50 at a time. If more were found, the page says how many. Once
those on the list are decided, Adminium looks for the next ones, until none is
left. A row that is on the list stays there until somebody decides on it.

A database that is read-only or paused, or whose app is not fully installed, is
left alone until that has changed. A row the database refuses to change is tried
five times, then listed too.

## How long we keep things

`GET /api/v1/privacy/keeping` lists the keeping table. Two rows are fixed and
cannot be shortened: the **consent history** is kept until the person is erased
(it proves what they agreed to or asked), and the **do-not-email list** is kept
for good (once the person is erased, as a code).

Each forms add-on adds a row for its **form answers** (`key: "form-answers"`,
with the add-on's key and name). How long is the add-on's own setting, a whole
number of months in its settings table's `answers_months` column, changed in
the add-on's settings; empty keeps them until someone removes them. Every night
Adminium deletes the answers submitted longer ago than that: the add-on runs no
timer of its own.

The rows that belong to visitor counting are shown here read-only, with a link: they are set in
one place, under **Tracking → Keeping** (see
[Visitors and Tracking](/guides/privacy/visitor-counting/#keeping)).

Once a shop has booked a parcel, a **Shipping labels** row appears. A label's file is deleted 90 days
after its last state, and erasing a person deletes theirs. See
[Ship parcels](/guides/shipping/#what-is-shared-and-kept).

## The privacy notice and the postal address

- **Business name** and **Privacy notice address** (`PUT /api/v1/privacy/notice`).
  The address must start with `https://`. New public forms and chat open only
  once both are set; the pages your apps already have (checkouts, booking) are
  not affected.
- **Postal address** (`PUT /api/v1/privacy/postal-address`, the marketing mail
  settings' permission). Every marketing mail prints it; a marketing send is
  refused until it is set.

Pages a stranger sees read the name and the notice address without signing in
at `GET /api/v1/privacy/notice/public`. The unsubscribe pages link the notice
in their footer ("Privacy notice", in the page's language) once its address is
set, and show no link before.

One name is used everywhere a stranger looks — the pay page and its mails,
the marketing mail's footer, the unsubscribe pages: the pay page's own shop
name first, then the Business name, then the server's name, then the host
of the public address. It is never "Adminium".

Nothing written about a search or a download names the address: the audit log
keeps the counts and a keyed code of the address.
