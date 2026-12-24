---
title: A status page by private link
description: How an app or an add-on gives each repair, order or delivery a page its customer opens with a private link and no account, what the page shows, how the link reaches the customer, when it ends, and what staff do with it.
---

"Is my bike ready?" "Where is my delivery?" An app or an add-on can give each row of a table a page
that answers. The customer opens it with a private link, on any phone, with no account. Adminium
draws the page and serves it at `/x/status`: neither an app nor an add-on ships a screen for it.
It needs Adminium 0.4.14.

The page shows, and nothing on it changes by opening it. It can also [ask for an
answer](#ask-for-an-answer): a yes or a no to each line of an estimate, a cost plan or a proof.

## What the page shows

The manifest names a table, the steps of one of its choice columns, and the few values the page
shows. This is a repair:

```json title="manifest.json"
"statusPages": [
  {
    "id": "repair",
    "table": "jobs",
    "title": { "en-US": "Your repair", "de-DE": "Ihre Reparatur" },
    "steps": {
      "column": "state",
      "path": [
        { "in": ["waiting"], "label": { "en-US": "Booked in" } },
        { "in": ["working", "testing"], "label": { "en-US": "On the stand" } },
        { "in": ["ready"], "label": { "en-US": "Ready to collect" }, "at": "ready_at" },
        { "in": ["collected"], "label": { "en-US": "Collected" }, "at": "collected_at" }
      ],
      "stopped": [{ "in": ["cancelled"], "label": { "en-US": "Cancelled" } }]
    },
    "show": [
      { "column": "bike", "label": { "en-US": "Bike" } },
      { "column": "total", "label": { "en-US": "Price" } },
      { "column": "from_at", "to": "to_at", "label": { "en-US": "Pickup window" } }
    ],
    "lines": {
      "table": "parts", "via": "job_id",
      "show": [{ "column": "name", "label": { "en-US": "Part" } }, { "column": "state", "label": { "en-US": "State" } }]
    },
    "language": "language",
    "person": "customer_id",
    "until": { "after": "collected_at", "days": 30 }
  }
]
```

The page shows the business's name and logo, the title, the steps with the one it stands at, the
values, and the lines. A value that is empty is left out. A state no step names (a draft) shows no
step as reached. A step that says when it was reached (`at`) and has no time was passed over, and is
left out: a repair that never waited for parts doesn't show that it did. A choice is shown by its label in the reader's language, on the row and in a line
alike.

### Several things under one link

A customer who brings three bikes gets one link, not three. The page is then of the visit, and each
bike is one of its lines with `steps` of its own:

```json
{
  "id": "visit",
  "table": "visits",
  "title": { "en-US": "Your visit" },
  "show": [{ "column": "total", "label": { "en-US": "Total" } }],
  "lines": {
    "table": "jobs", "via": "visit_id",
    "steps": {
      "column": "state",
      "path": [
        { "in": ["waiting"], "label": { "en-US": "Received" }, "at": "received_at" },
        { "in": ["ready"], "label": { "en-US": "Ready" }, "at": "ready_at" }
      ]
    },
    "show": [{ "column": "bike", "label": { "en-US": "Bike" } }, { "column": "price", "label": { "en-US": "Price" } }]
  },
  "person": "customer_id",
  "until": { "after": "collected_at" }
}
```

Each line shows the step it is at and when it got there; the reader opens it to see every step. With
one line only, its steps are drawn in full at the top. The page's own `steps` may be left out, as
here, or say how far the visit as a whole is. A `money` column is written as an amount, on the row and
on a line. A line is on the page while it is linked to the row: moved to another visit, it is on that
one's page from then on.

The reader sees the page in the language the row's `language` column names, or else in their
browser's, and can change it. Times are on the business's clock.

## Ask for an answer

An estimate goes out, and its customer says yes or no to each line, on the same page and with the
same link. `answers` says what was sent, where its lines are, and where the answer is kept:

```json
"answers": {
  "table": "estimates", "via": "job_id",
  "title": { "en-US": "Your estimate", "de-DE": "Ihr Kostenvoranschlag" },
  "state": { "column": "state", "open": ["sent"], "to": "answered" },
  "version": "version",
  "seal": "seal",
  "validUntil": "valid_until",
  "while": { "column": "state", "in": ["waiting", "working"] },
  "lines": {
    "table": "estimate_lines", "via": "estimate_id", "orderBy": "position",
    "title": "title", "note": "reason", "marks": ["urgency"], "pictures": "pictures",
    "net": "net", "tax": "tax", "gross": "gross",
    "choose": { "unless": { "column": "kind", "in": ["note"] } }
  },
  "before": "agreed",
  "button": "orderWork",
  "say": ["call", "question"],
  "upTo": { "table": "settings", "column": "online_limit" },
  "terms": { "table": "settings", "column": "terms_url" },
  "record": {
    "table": "answers", "row": "job_id", "of": "estimate_id",
    "lines": { "table": "answer_lines", "via": "answer_id", "of": "line_id" }
  }
},
"pay": { "table": "invoices", "via": "job_id" }
```

**What the reader does.** Nothing is chosen beforehand, and the button waits until every line has a
yes or a no. The page adds up the yeses, and shows the tax in them, what was agreed to before
(`before`) and the last day. The button carries the words a contract needs where it costs something
("Place the order: I agree to pay"), and plain ones where it does not. "Decline everything" takes two
presses. `via` may lead to the page's row or to one of its `lines`: a visit with three bikes shows
each bike's estimate as a card with a button of its own.

**What makes the answer count.** The page sends which card it showed, a yes or no for each line, and
no amount that is believed. Adminium locks the row, and refuses the answer when anything the reader
saw is different now: another version, a changed word at the same total, a day that has passed, a job
that moved on. The reader is told which, and sees what stands now. So an estimate has to hold still
once it is sent. Its table names the sent, the answered and the replaced states in
`states.lock.when`, locks its lines with it (`states.children`), and has a `seal`: a
[stamp](/reference/manifest/#stamps) of `hashOf` over all the page shows of it, made as it is sent. A
newer estimate that replaces the older one (`states.supersedes`) leaves one to answer.

**What is kept.** Adminium writes a record and one line for each choice, into two tables of the app
with [columns of fixed names](/reference/manifest/#answers): what was said, when, how it came in, the
version and its seal, the amounts, the very words on the button, the address the link was last sent
to (most of it hidden), and which member of staff copied the link before. Nobody else writes these
tables or makes that move to the answered state, by any door: no role, no import, no rule, not the
owner.

**What follows.** Hang it from the record: an [`issues`](/reference/manifest/#a-row-issued-when-another-moves) entry that
orders a part for each line with a yes, a mail to thank the customer, a rule for the next step.
Adminium does this after the answer is saved, in its own name. The page waits a moment for it, up to
three seconds, so the reader sees the next step and the new sums with the "Thank you"; where it takes
longer, the page reads again by itself. Whoever answers from a page that was open since before is told
what was answered already.

**When there is no answer yet.** With `say`, the reader asks to be called or asks a question of up to
500 characters. Each is a record of its own `kind`, and what was sent goes on waiting. Five a day are taken from one link. `upTo` names a setting with the most a link may agree to under one row, all
its answers together: over it the page asks for a call. So it does when somebody takes a deduction (a
line below zero) and declines a part of the rest. Staff may note either.

**What is due.** `pay` names one of the app's [payable](/reference/manifest/#payments) tables. Once an
invoice for the row is open, the page shows what is due, with a button to Adminium's own pay page
where the shop takes payments online.

**An answer given in person.** Staff with the app's grant `answers:@:note` note what a customer said at
the counter, on the phone or in a message, from the app's own screen:
`GET /api/v1/status-answers` gives the cards as the customer sees them, and `POST` notes the answer to
one, up to seven days after it was said: what was said on the last day still counts. It makes the same
record, which says who noted it. `unshown` in the reply counts what waits for an answer and cannot be
shown, because a line has no price, the amounts are in several currencies or there are more than 60
lines. An add-on's role cannot
hold the grant: on an add-on's page, only the owner notes an answer.

The connection needs a currency, or a card with an amount is not shown. The record keeps the currency
it was agreed in.

## What it never shows

Whoever holds the link reads the page: a mail is forwarded, a phone is borrowed. So only what the
manifest lists is shown, and some things cannot be listed at all:

- a secret, a code, a member of staff, a file, a place on the map, or a link to another row (the
  pictures of `answers.lines` are the one exception, and only while an answer is wanted);
- anything of a table that is private, read only by the people it names, read-logged or special;
- **personal data, unless the entry says `"personal": true`**. A customer's name or address is
  refused without it, also where the column itself says `"personal": false`: that mark is for
  staff's screens. With it, the owner reads what the page shows of people, column by column, before
  they install, and an update that would show more asks first.

Say `person`, the link to whose row it is, wherever the table has one. If the row is ever given to
another person, the old link stops. A row that was nobody's (a walk-in the desk adds as a customer
later) keeps its link, which is that person's from then on.

## Send the link

An outbox names the kinds of message that carry the link, and their templates print
`{{status_link}}`:

```json
"outbox": {
  "links": { "job": "job_id" },
  "statusLinks": [{ "kind": "job_ready", "page": "repair" }]
}
```

Adminium makes the link as the message goes. Every message about one row carries the same link. A
message whose link would open nothing is not sent, and its row says why: the row is gone, the page
has closed, or strangers cannot reach the server. That last one is a server with no public address,
one that is not `https`, one on a private network or on this computer, one with network features
switched off, and the desktop app. **Copy link** refuses with the same reason.

The link goes only to an address on the row itself, or on the row of its `person`. So the page's
table must link to the table the outbox reads the address from, and name that link as `person`. A
message somebody typed another address into, one to an address from the settings or to staff, one to
somebody else the row links (a supplier), and one to the person the row belonged to before, is not
sent with a link. A test mail to staff shows where the link would be, and it opens nothing.

### A message that may go without its link

A shop whose server only its own network reaches still wants to say "we have your bike". Say
`"orWithout": true` on the entry, and the message goes also where nobody could open the link, with
`{{status_link}}` empty:

```json
"statusLinks": [{ "kind": "job_ready", "page": "repair", "orWithout": true }]
```

It goes without the link only where strangers cannot reach the server, a public demo included. Every
other reason still stops it: the row is gone, the page is off or has closed, or the address is not
the person's own. The message's `error` column then reads "Sent without its status link: it would
open for nobody, because …" beside the status `sent`, so name that column.

Write the template so that it holds without the link:

```json
{ "block": "email.text", "showWhen": { "var": "status_link" },
  "otherwise": "Ring us to hear how far it is.",
  "data": { "text": "Follow it here: {{status_link}}" } },
{ "block": "email.button", "data": { "label": "See how far it is", "url": "{{status_link}}" } }
```

- A block with `showWhen` or `onlyWith` on `status_link` is left out, and one with `onlyWithout` is
  sent only then.
- A button whose address is `{{status_link}}` alone is left out.
- `{{status_link|}}` prints nothing. In a text it is the only way: `{{appName}}: your bike is ready.
  {{status_link|}}`.

Where the words need the link, as in "Follow it here: {{status_link}}" in a block of its own, the
message is not sent, as without `orWithout`. Checking the manifest warns of such a template, by
language, and the same holds for words somebody changes later.

A **text** may carry the link too, to a page that shows no personal data. A text is read on a
locked screen and kept by the carrier, so a page with a `personal` entry is refused for a text.

## When a link ends

- `until` names a moment of the row, such as `collected_at`. The link works for `days` days after
  it (30 when left out). While the moment is empty the link works on: a repair that is finished and
  not yet collected keeps its page. The moment is read each time: emptied again on the day the
  link closed, it opens the page again; after the next night it does not, and a new link is needed.
- No link works for more than a year after it was made.
- The link ends at once when the row is deleted or given to another person, when staff end it or
  make a new one, and when the app or add-on is removed. While it is switched off, its links open
  nothing.
- **Two records of one customer.** The person is a row, not a name: moving a repair from a duplicate
  customer to the right one stops the link the customer has. The record says so, and the next copy or
  message makes a new link.
- **A person who is erased** takes their links along: those of their own rows, and those of every row
  whose `person` they are. The row stays as the business keeps it, and the erasure's preview and
  result count the links.
  A customer who deletes their own details through the app's `forget` takes them along too. So does
  a guest whose address stands on the row itself, also on a row the law keeps. A page that names no
  `person` cannot say whose a row is: there every row that links to an erased one loses its link,
  which is one more reason to say `person`.

A link that has ended, a wrong one and one that never existed all open the same page, "This link
doesn't work any more".

## What staff do

The record page of such a row has a **Status page** part, for somebody who may read everything the
page shows:

- **Copy link** puts the row's link on the clipboard, for a chat or a phone call.
- **New link…** makes a new one. The old one stops, also in messages already sent.
- **End link…** stops it.

Where the page asks for an answer, one person copies at most twenty links a day.

The part says who copied the link that works now, and when. When the last
link stopped because the row was given to somebody else, the part says that instead. An API key can
copy no link, since nobody could be named for it. When somebody leaves, **People** offers
to end all the links that person copied, right after their account is closed. The next message
about such a row makes a new link.

Copying, renewing and ending are in the audit log. The link itself never is.

## What keeps the link private

The link's secret is 24 random bytes. It stands behind a `#`, which a browser never sends to a
server, so it is in no access log and no referrer. Adminium keeps a hash of it to find the row, and
the secret itself encrypted, to print the same link again. If the server's own key changes, the
next message or copy makes a new link.

A mail scanner that opens the link changes nothing and uses nothing up. The page asks search
engines not to list it, no other site can put it in a frame, and the number of tries from one
address is limited.
