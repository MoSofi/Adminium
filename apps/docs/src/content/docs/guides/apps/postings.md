---
title: Rows that post into an add-on's ledger
description: How a table's rule hands its rows to an add-on that keeps a ledger (stock, gift cards) in the same save, the four moments a rule fires on, lines of an order, what each way of writing a row does, what "put it back first" means, a hold's end, the answer of a dry run, and what happens when the add-on cannot be asked.
---

Some add-ons keep a **ledger**: tables where every change is a row, added up into what is left —
units of stock, the money on a gift card. An order that sells two totes should take two totes off
the shelf, in the same save, or not be saved at all. An app says so with a **posting**: a rule on
one of its tables that hands the row to the add-on at a moment the rule names.

When a save reaches that moment, Adminium asks the add-on's own code which rows to write, checks
the answer, and writes them inside the same transaction as the row itself. If the add-on says no
("there are only 3 left"), nothing is saved. The fields are in the
[manifest reference](/reference/manifest/#postings); this page is how they behave.

## A posting

```json
{
  "ref": "orders",
  "states": {
    "column": "status",
    "initial": "placed",
    "moves": { "placed": ["ready", "cancelled"], "ready": ["picked_up", "cancelled"] }
  },
  "postings": [
    {
      "id": "stock",
      "into": { "addOn": "inventory", "ledger": "stock", "action": "use" },
      "reserve": { "on": { "to": ["placed"] } },
      "post": { "on": { "to": ["picked_up"] } },
      "reverse": { "on": { "to": ["cancelled"], "from": ["placed", "ready"] } },
      "map": { "what": { "row": true }, "quantity": "quantity" },
      "heldUntil": "hold_until"
    }
  ]
}
```

| Field | Rule |
|---|---|
| `id` | The rule's name on this table. Up to six rules a table. |
| `into` | The add-on, one of its ledgers, and one of that ledger's actions. The app names the add-on under [`addOns`](/reference/manifest/#add-ons). |
| `reserve`, `post`, `reverse` | When each of the three phases happens. A rule has `reserve`, `post`, or both. |
| `map` | Where each input of the action comes from: a column of the row, the row itself, a column of the row its lines belong to, one of the add-on's settings, or a fixed value. |
| `heldUntil` | For an action that holds: the column that says until when. |

A rule has three **phases**. `reserve` holds something without taking it (stock set aside for an
order that is placed). `post` takes it for good (the order is picked up). `reverse` gives back
whatever the rule has written for this row so far (the order is cancelled). What each phase writes
is the add-on's business; the app only says when.

One life of a rule for a row — held, taken, given back — is a **round**. A row given back and
sent again starts round two. A phase a round has already seen is not run twice: a save sent again
after a lost reply writes nothing new.

## The moment a phase fires

| A point | Fires |
|---|---|
| `{ "create": true }` | when the row is created |
| `{ "to": ["placed"] }` | when the row moves into one of these states, or is created in one |
| `{ "to": ["cancelled"], "from": ["placed", "ready"] }` | only when it moves there from one of those states |
| `{ "column": "status", "in": ["seen"] }` | when a plain column takes one of these values (a table with no [states](/reference/manifest/#states)) |
| `{ "column": "voided_at", "set": true }` | when a column that was empty is filled |

A change that crosses no point posts nothing and costs nothing: the row is saved as ever.

`from` is how an app says a give-back is no longer possible. An order whose stock goes back when
it is cancelled from `placed` or `ready`, and not once the kitchen is `preparing` it, leaves
`preparing` out of `from`.

## The lines of an order

Most orders sell several things. The rule then sits on the **lines'** table and names the link to
the order with `via`:

```json
{
  "ref": "order_lines",
  "postings": [
    {
      "id": "stock",
      "into": { "addOn": "inventory", "ledger": "stock", "action": "use" },
      "via": "order_id",
      "reserve": { "on": { "create": true } },
      "post": { "on": { "to": ["picked_up"] } },
      "reverse": { "on": { "to": ["cancelled"], "from": ["placed", "ready"] } },
      "map": { "what": "item_id", "quantity": "quantity" },
      "heldUntil": { "parent": "hold_until" },
      "unlessSet": "voided_at"
    }
  ]
}
```

Under `via`, a point is judged on the **order**: when the order moves to `picked_up`, every line
is handed to the add-on in one call. Two points are the line's own: `{ "create": true }` (a line
is held as it is added) and a column point marked `"own": true` (a payment voided by its own
`voided_at`).

- A line added to an order whose other lines are already held is held in the same save. One whose
  order has already been picked up is taken in the same save.
- `unlessSet` leaves a line out of every call while that column is filled: a voided line of a till
  ticket hands nothing over.
- `only` hands over only the lines that match: `{ "column": "method", "eq": "gift_card" }` on a
  table of payments, so a cash payment is never a card's.
- `{ "parent": "hold_until" }` reads a column of the order rather than of the line.

Two tables of lines under one parent give their rules different ids.

## Put it back first

While a round is open for a row — something is held or taken and not given back — the row is
kept as the add-on read it:

- A column the rule maps, multiplies by or filters on cannot be changed:
  `409 POSTING_REFUSED {reason: "mapped-changed", column}`.
- The row cannot be deleted: `409 POSTING_REFUSED {reason: "receipt-open"}`.

The way through is the rule's own `reverse`: cancel the order (or void the line), change it, and
send it again. That is "put it back first". A line with no open round changes freely.

### Posted again on a change

A rule can say instead that a change of what it read moves the posting with it:
`"onChange": "repost"`. While its round stands, a save that changes a column the rule maps,
multiplies by or filters on (`only`, `unlessSet`) is not refused. In the same save:

1. The round is given back, planned on the row **as it was posted**: the add-on is told the old
   values, so it takes back what it gave for them.
2. The rule posts again, in the next round, on the row **as it is now**, when the row still stands
   where the rule posts (at its `post` point; for a rule that posts at the create, anywhere short
   of its `reverse` point).

A member kept in an Offers group while their membership counts is the case it was made for: the
group is a copy of their plan's, and a move to a plan with another group takes them out of the
old group and puts them in the new one.

```json
{
  "id": "member-price",
  "into": { "addOn": "offers", "ledger": "value", "action": "group-member" },
  "only": { "column": "offers_group", "set": true },
  "post": { "on": { "column": "counts", "in": [1] } },
  "reverse": { "on": { "column": "counts", "in": [0], "from": [1] } },
  "map": { "group": "offers_group", "email": "email" },
  "onChange": "repost"
}
```

- A change that leaves the row out (`only` no longer met) gives the round back and posts nothing;
  one that lets it in while the row stands posts at once, whether or not a round was open before.
- A save that changes what the rule read and crosses its `reverse` point gives the round back once,
  on the row as it was, and posts nothing.
- A change while the row does not stand where the rule posts gives back a round still open, and
  posts nothing.
- While the add-on is switched off or cannot answer, such a change is refused only where the add-on
  has something of its own on that very row: `409 POSTING_REFUSED {reason: "add-on-holds"}`, with the
  add-on's name and what to do ([below](#a-row-changed-meanwhile)). A rule switched off by the owner
  only gives back.
- A write of many rows is refused `one-at-a-time` when it would post again, as any write that
  posts is.

Only a row's own rule says it: not a rule of lines (`via`), not one that holds first (`reserve`),
and not one into an action that decides an amount. It needs a `post` and a `reverse`.

A many-row change is held to the same thing and to one more: it cannot move a row into a state
its rules take things for good in while a payment of that row is still kept until a time. Only a
save of that one row tells the payment it now stands.

The same holds for the rule itself. An owner's rule that rows still hold something under keeps
where it goes, when it fires and what it hands over, and cannot be removed, until those rows are
put back: `409 POSTING_REFUSED {reason: "receipt-open", rows}`.

## A hold has an end

An action that holds needs to be told until when, or a customer who never comes back keeps the
stock for ever. `heldUntil` names a date-and-time column of the row (or of its order). When that
moment passes and nothing has taken or given back the hold, Adminium's
[minute job](/guides/apps/timed-moves/#a-hold-that-nobody-finishes) gives it back, as the rule's
`reverse` would.

A table whose state has a [timed move](/guides/apps/timed-moves/) into a state the `reverse` point
names needs no `heldUntil` for that: the move itself gives the hold back.

When a buyer's new hold lets their old one go (the public API brings the old order's end forward),
what the ledger holds for the old order is brought forward with it, and given back by the next
minute's run. Until then the old hold still counts: a buyer taking the very last ones again may be
told they are out for up to a minute.

## Hearing back

A posting asks; what became of it is on the add-on's own row. A part set aside for a repair is
here, or on order until Friday, or used. `hears` brings that back to the row that asked:

```json
"postings": [
  {
    "id": "part",
    "into": { "addOn": "stock", "ledger": "stock", "action": "hold" },
    "reserve": { "on": { "to": ["wanted"] } },
    "map": { "item": "item_id", "quantity": "quantity" },
    "hears": { "part_state": "state", "part_got": "got", "part_due": "expected_on" },
    "receipt": "part_receipt"
  }
]
```

On the left a column of the app's table, on the right one the action **tells**. `receipt` names one
more column of the table, a whole number that may be empty: Adminium keeps there which posting the
row waits on, and gives an answer only to the row that holds it. A new row that comes to an old
one's key (after a delete, or an app removed and installed again) holds none and is told nothing.

The add-on lists what it tells in its own manifest, and nothing else ever leaves it. A secret or
personal data (marked so, or known by its name, as `email` is) is never told: link the person from
the app's own table.

```json
"hold": {
  "tells": { "table": "reservations", "columns": ["state", "got", "expected_on"], "only": { "column": "part_of_id", "set": false } }
}
```

- **Whoever moves the add-on's row is heard**: its ledger, a person on its page, a move made when a
  moment passes, a figure it announces.
- **It is written a moment later**, as a save of its own, by a job that waits in the queue over a
  restart. It writes what the add-on's row says by then, and nothing when the row says so already.
- **It is an ordinary save**: formulas, states' own rules, automations, e-mails and open screens
  follow it, and it is on the record's history. Only locks do not stop it: a part is often used up
  when its job is closed.
- **Nobody else writes these columns**, the receipt among them. What a form, an import or a rule sends for one is left out.
  Who may read them is said by the app's roles, as for any column; a role needs no access to the
  add-on's tables.
- When a row was posted, given back and posted again, only the **newest** round counts. Lines
  (`via`) each hear their own.
- **What is erased stays erased.** When a person's details are deleted and one of these columns held
  some, the row lets go of its receipt too, and hears nothing more.
- The two columns hold the same kind of value. A column with a list of values must take each one it
  may be told, and a text column must be long enough for it.
- A column that hears starts empty (no `default`), and the posting reads neither it nor a formula
  over it.

The columns are empty until the add-on answers, and stay so while it is not there: plan the page for
that. When the add-on is removed, the last answer stands. When it comes back, or an update tells
more than the last version did, Adminium looks through the rows and brings them up to date; it also
looks once a day. An add-on too old to tell a column stops nothing: the posting runs and that column
stays empty. A row posted before the app's version that hears has no receipt: it hears once it is
posted again.

When the app's row refuses the answer (a limit on the column, a rule of its own), the save is tried
again twice. Then the add-on's row stands, the refusal is on the audit log as `ledger.refused` with
the reason `answer-refused`, and the owner is told once a day for each rule.

If hearing makes the row post again, and that moves the add-on's row, which is heard again, Adminium
stops after three rounds.

## When the row is about a person

A posting that maps a name, an address or a number puts them on the add-on's rows. So that
[erasing a person](/guides/email/privacy/#erasing-a-person) reaches them there, the app adds the
posting to the copies of its `people` entry, and the add-on says on the action which of its columns
hold them (`holdsPeople`):

```json
"copies": [{ "table": "orders", "column": "email", "holds": "email", "via": "customer_id" }, { "posting": "van" }]
```

The rows are found by their receipts, and by the address or the person that stands in them. [People handed to an add-on](/reference/manifest/#people-handed-to-an-add-on)
has both sides and their rules. Needs Adminium 0.4.17.

## When the row is somebody's leave

A table with the `leave` word is saved like any other, so its rows can post: a request decided,
moved or withdrawn, a sick report made, extended or ended. The state and the days reach the add-on
as the leave rules decided them.

```json
{
  "id": "away",
  "into": { "addOn": "rota", "ledger": "days", "action": "away" },
  "post": { "on": { "to": ["approved", "reported", "recorded"] } },
  "reverse": { "on": { "to": ["withdrawn", "cancelled"] } },
  "onChange": "repost",
  "map": { "person": "employee_id", "first_day": "first_day", "last_day": "last_day" }
}
```

- Leave ends as `closed` with its days standing: a sickness that is over, leave cut short because
  the person left. Its new last day is posted again, and nothing is given back for good. So `closed`
  belongs in neither list.
- A leave run posts what it changes of a request, on each person's own line: an add-on that says no,
  or cannot answer, leaves that line with the reason and the rest goes on. A recount, which moves
  neither the days nor the state, posts nothing.
- Leave brought over by an opening run is history, like an import: nothing is posted for it.
- Hand over the person and the days, never the kind of leave or the state: whoever reads the plan
  would learn who was ill.

Needs Adminium 0.4.17.

## What a rule cannot stand on

Two things change a row with no save of it, so nothing would tell the ledger. A rule that depends
on either is listed as unavailable on the rules page, and an owner's cannot be saved:

- a column that is a [copy that follows](/reference/manifest/#copies-that-follow) the row it is copied from —
  as an input, a multiplier, `heldUntil`, `unlessSet`, `only` or `via`. Map the column it is copied
  from, or a copy that does not follow;
- a point on the state a place kept for a waitlist is moved to when it is claimed (`releaseTo`).

## Every way of writing a row

A rule fires on a save of **one row**, and on a create of a row with its child rows. Everything
that writes many rows in one go is refused when one of them would fire a rule, change what an open
round read, or delete a row with an open round — rather than write rows the ledger never heard of.

| Way in | A rule fires |
|---|---|
| A create, a change, a button on a record; a create with child rows | yes |
| A guest's create or change through an app's [public access](/guides/apps/public-access/) | yes |
| A [timed move](/guides/apps/timed-moves/), an automation's step, project code | yes |
| `POST /data/:connection/:table/one-by-one` | yes, one save a row |
| A move of a leave request, and a leave run | yes, one request at a time |
| A bulk edit, an [undo](/guides/apps/undo-a-status-move/), a form's child rows, a public batch, a [state's effect](/reference/manifest/#states) on another row | no: `409 POSTING_REFUSED {reason: "one-at-a-time"}` when it would |
| An import, sample data | a new row is history: nothing is posted and nothing refused. A change of a stored row that would post is that row's own refusal, and the import goes on |
| A row the add-on's own code writes | never: its tables' own rules do not fire on it |

A list page's bulk change that is refused this way is sent again row by row through the
one-by-one route, and says what became of each.

A save that posted cannot be undone with an Undo: its reply carries no undo token. The rule's
`reverse` point is the way back.

## Trying a save first

A [dry run](/reference/manifest/#dry-runs-price-checks-and-retries) asks the add-on too, and writes
nothing. A ledger's refusal is its **answer**, not a failure:

```json
{ "data": { "…": "…" },
  "postings": [{ "ledger": "stock", "state": "refused", "reason": "out-of-stock", "line": 2, "left": "3", "item": "Tote" }] }
```

`state` is `ok`, `refused` or `unavailable`. `left` and `item` are told only to a caller who may
read the ledger's own tables; a guest is told what the add-on's owner chose to show. A dry run
reads without locking, so it can say `ok` a moment before somebody else takes the last one: the
save is what decides, and is told the same reason.

## When the add-on cannot be asked

An add-on's code may be missing for a while: it is being updated, switched off for the app, or its
files are not there.

| The rule's add-on is | A save that would fire the rule |
|---|---|
| not installed here, or not connected to the app | goes through. The rule reads as not there. |
| one that lowers prices, switched off for the app by the owner | a row that has nothing of the add-on goes through with no receipt; one that has something already goes through and leaves a receipt that waits; one that would put something new on is refused, reason `add-on-off` ([more](/guides/apps/discounts-and-codes/#switched-off-for-a-while)) |
| installed, and cannot answer now (another add-on switched off for the app is one of these) | a `reverse` always goes through; a `reserve` or `post` is refused `409 POSTING_REFUSED {reason: "add-on-unavailable"}` — unless the action says which rows may be taken unasked (stock a shop sells whether or not the count is right), and every row it would take from says so |
| switched off by the owner (the rule's own switch) | starts nothing; a round already open is still given back |

A save let through unasked leaves a receipt marked as waiting. Nothing is taken off the ledger
yet. The add-on's rules page says how many wait and offers **Record them now**, which works them
out oldest first once the add-on can answer.

A row that hands over a thing the add-on keeps nothing for (a product on none of its lists) is saved
with no receipt, whatever the add-on's state: asked, it would take nothing. Adminium reads that from
the add-on's own tables, where the action says how it finds the thing by the row handed over.

### A row changed meanwhile

A rule with [`onChange: "repost"`](#posted-again-on-a-change) moves what the add-on has when
the row changes. While the add-on cannot be asked, nothing can be moved:

| The row | A change of what the rule reads |
|---|---|
| is left out by the rule, does not stand where it posts, or stood there and was never posted | saved, with no receipt |
| was posted without an answer, and its receipt still waits | saved. The receipt waits on and is worked out once, on what the row says by then |
| has something of the add-on's: rows behind an open round, or a give-back that still waits | refused `add-on-holds`. Nothing else about the row is held up |
| comes under the rule by this very change | something new: what the table above says |

The refusal names the add-on (`name`) and why it cannot be asked (`cause`): `off`, the owner switched
it off for the app and can switch it on again; `away`, it is being updated or its files are missing;
`unread`, its tables cannot be read, so nobody can tell what it has. In the last case a row the rule
never took is still saved. Removed or disconnected, an add-on is in nobody's way. A guest hears that
this cannot be changed at the moment, and not which add-on it is. (Adminium 0.4.17. Before, every
change of a column such a rule reads was refused.)

A rule that names something the add-on does not have — an action or an input from another
version, a column that is gone — cannot answer either. It is listed as unavailable on the rules
page and never half-run.

## Worked out again

The add-on's code may answer with no row at all: it had nothing to go by, or it caught a fault of its
own so that the save would not be lost (somebody clocks in at the door, and the hours can wait). The
row is saved, and nothing stands behind it.

An action can let such a row be asked for again. It says whose right that takes, by a table of the
add-on where rows are put right by hand:

```json
"tap": { "phases": ["post"], "again": { "table": "corrections", "may": "update" }, … }
```

The add-on's page then asks with
[`useWorkOutAgain`](/guides/add-ons-with-tables/#the-data-kit), or anything with a session or an API
key asks with `POST /api/v1/ledgers/{addOn}/{ledger}/again` and
`{ "connectionId", "table", "row", "posting" }`.

- **Only what produced nothing.** A row whose posting wrote something is left alone, so asking twice,
  or two people asking at once, writes once. Of the lines under a row, all are asked for or none: when
  one of them got something, that may have been for all of them. A row let through while the add-on
  could not be asked is worked out by the same call.
- **Never what was given back.** A sale that was cancelled takes nothing a second time, whatever state
  it is moved to later. The receipts say so, not the state.
- **Keep a rule's `id`.** Receipts name the rule by it. A row that has a receipt of a rule that is not
  there any more is not worked out again: that rule may be this one under its old id.
- **Only where the rule takes.** The row must stand at the rule's `post` point now, and not at its
  `reverse` point. A draft is never posted this way.
- **Only with the right, and only rows the person can see.** The person needs the right the action
  names, and reads the row under their own role's limits. Someone who may correct only some rows (or
  adds corrections and reads only some of them), but reads all of the rows asked about, is refused:
  which of them are theirs to correct cannot be told.
- **As things are now.** The code is handed the row, its reads and the clock of this moment. A row
  from before the rule was there can be asked for too, and is then taken as the rule takes it.
- An action without `again` is worked out again for nobody.

## What the owner can change

An app's rules arrive with it and change with its updates. The owner of a server can switch
each one off (and on again), and can draw rules of their own on any of their tables, on the
add-on's rules page. A rule switched off starts nothing new and still gives back what it holds. An
update of the app never switches it back on.

An owner's rule and switch travel in the project's
[schema file](/projects/page-files/#a-schema-file) with the server's other customizations; an app's rules do not,
and are untouched when a file is applied.

## Asking who somebody is

An action may ask for a [`proof`](/reference/manifest/): the last digits of a guest's mobile, their address. Adminium
counts what is typed, so nobody finds it out by trying. Three things are your code's:

- **Say what you found.** For each line whose proof you looked at, put `{ "line", "right": true | false }` into the
  answer's `proofs`. Only `right: true` takes the try off the count, and it does so whatever you refuse afterwards: a
  guest with too few points has not guessed. Say nothing for a line that asks for no proof (undoing a reward): its try
  stays counted, so such a call is no way to try again for free.
- **Ask nothing of whoever knows.** A line with `known: true` is saved by somebody who reads this person's details
  anyway: the tables your `proof.of` inputs find the person in, whole, with their personal columns. Take it without a
  proof. Nothing is counted for them, so a stranger who used up a person's tries never keeps such a colleague from serving them.
- **Refuse a wrong proof with `not-allowed`.** Any other refusal beside a proof that was not right is told as
  `not-allowed` too, without what is left; a customer is told no more than that even when the proof was right.

Whoever reads a person's details can let the others try again:
`POST /api/v1/ledgers/{addOn}/{ledger}/proofs/lift` with `{ "connectionId", "action", "person": { "member": 7 } }`, where
`person` names them by the inputs in `proof.of`. Named by their row, they are lifted by the address in it as well. The
activity log says who did it. Put it behind a button on the person's page in your add-on. The count of one user, 20 an
hour, is not lifted: it ends by itself.

## What a writer is told

| Code | Reason | Meaning |
|---|---|---|
| `POSTING_REFUSED` | `out-of-stock`, `expired`, `needs-batch`, `blocked` (from 0.4.25 on), `number-known`, `number-unknown`, `not-ours` (from 0.4.33 on) | the add-on's own refusal on a stock ledger |
| | `not-valid`, `inactive`, `void`, `empty`, `used-up`, `over-limit`, `needs-customer`, `refund-over` | the add-on's own refusal on a ledger of value (a card, a voucher) |
| | `too-many-tries` | too many wrong [proofs](/reference/manifest/) were typed for this person, or by this user: wait, `details.retryAfterSeconds` says how long, or ask somebody whose role shows every personal column of the person's row: they need no proof, and can let you try again |
| | `mapped-changed`, `receipt-open` | put it back first |
| | `one-at-a-time` | this way of writing cannot post: save the row by itself |
| | `add-on-unavailable` | the add-on cannot be asked now |
| | `add-on-holds` | the add-on cannot be asked now and has something of its own on this row: `name` says which one, `cause` why |
| | `add-on-off`, `add-on-keeps` | the owner switched it off for the app: nothing new of it is put on, and what a row has of it stays |
| | `rows-waiting` | rows saved without the add-on's answer are worked out before this one (a stock count): try again in a moment |
| | `too-much` | a save from outside hands over more than one save may: make it smaller, or send it in two parts |
| | `planner-failed`, `too-large`, `hooked`, `guarded` | a fault of the add-on or of the setup: an audit row `ledger.refused` says which |
| | `card-pays-card` | a line of the same order forbids it |
| `WRITE_CONFLICT` | | something this save stood on moved while it waited: send it again |
| `CAPACITY_BUSY` | | another save held the same ledger rows for ten seconds: send it again |

A guest hears two of these by name: `PUBLIC_OUT_OF_STOCK` (with the line, and what is left when
the owner shows it) and `PUBLIC_CARD_REFUSED` (always `not-valid`, whatever the real reason: a
stranger learns nothing about a card they do not hold — a code that names no card at all is told
in the same words). Every other reason reaches a guest as the
plain refused write. The full lists are in the [error reference](/reference/errors/#a-ledgers-refusal).
