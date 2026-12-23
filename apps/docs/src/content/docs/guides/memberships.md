---
title: Sell memberships from your app
description: For app authors. What the memberships manifest word declares, the period payable, what Adminium writes and what the app never writes, the public client's membership calls, members-only entries, member prices through Offers, the staff panel's rights and the Adminium version each piece needs. Bookings is the worked example.
---

From Adminium 0.4.0-rc.13. The public client's `client.memberships`, the plan each period pays for
(`periods.plan`) and the staff upgrade at once came in 0.4.0-rc.14.

An app sells a **membership**: a plan, paid every period until it ends. A member joins on the app's
own page, pays on the Stripe or PayPal page (or by a pay link each period, or starts a free trial),
and the app gives them what the plan gives: classes, lessons, a member price, a members-only service.

This page is for the person who writes the app. How a business switches memberships on, chooses its
rules and looks after its members is in [Run memberships](/guides/run-memberships/).

## Who the seller is

Adminium is software the business runs. **The business is the seller.** It opens its own Stripe or
PayPal account, decides its plans and prices, and is responsible for the memberships it sells and
for its members' questions about them. Adminium holds no payment account, no money and no card, and
charges nothing. The payment service charges the member each period; Adminium listens and writes
down what was paid.

Your app maps its tables; it never takes money, never decides who is current, and never writes a
membership itself.

## How it fits together

Adminium keeps each membership in its own record, in the meta store: who holds it, the plan, the
price the member joined at, how far it is paid, and its status. That record decides who is current.

Your app keeps three tables of its own, which the `memberships` word maps column by column:

- **plans**: what a member can join. Your staff write these rows.
- **members**: one row per membership. Adminium makes, changes and ends it, as a mirror of its own
  record, so your screens, rules and emails can read it.
- **periods**: one row per period paid or owed. Adminium writes each one. A period is paid through
  your app's own payable on the periods table, so a period's payment lands in your payments table
  like any other payment.

Your app reads the member row and the period rows. It gives what a period gives when the period is
paid, and takes it back when the period's money goes back.

## The `memberships` word

A top-level array, one entry per member table, up to four. Bookings declares one:

```json
"memberships": [{
  "members": "memberships",
  "plans": {
    "table": "membership_plans",
    "name": "name",
    "amount": "price",
    "currency": { "connection": true },
    "period": "period",
    "periodCount": "period_count",
    "trialDays": "trial_days",
    "active": "active",
    "quantity": null,
    "joiningFee": "joining_fee",
    "maxPeriods": "max_periods",
    "minimumPeriods": "minimum_periods"
  },
  "member": {
    "customer": "customer_id",
    "email": "email",
    "plan": "plan_id",
    "nextPlan": "next_plan_id",
    "status": {
      "column": "status",
      "values": {
        "pending": "pending", "trialing": "trial", "active": "active", "pastDue": "past_due",
        "lapsed": "lapsed", "paused": "paused", "cancelling": "ending", "ended": "ended"
      }
    },
    "paidThrough": "paid_through",
    "renewsAt": "renews_at",
    "trialEndsAt": "trial_ends_at",
    "pausesAt": "pauses_at",
    "priceMovesAt": "price_moves_at",
    "way": "way",
    "legal": { "version": "legal_version", "acceptedAt": "terms_accepted_at", "earlyStart": "early_start" }
  },
  "periods": {
    "table": "membership_periods",
    "membership": "membership_id",
    "plan": "plan_id",
    "kind": "kind",
    "start": "starts_on",
    "end": "ends_on",
    "amount": "amount",
    "due": "due",
    "state": { "column": "state", "due": "due", "paid": "paid", "refunded": "refunded", "disputed": "disputed", "void": "void" }
  },
  "returnTo": "/membership"
}]
```

The plans, the members and the periods are three different tables, each one your app made, and
no table belongs to two entries. The install checks every column below and refuses the app with a
sentence naming the column when one is missing or of the wrong type.

### The plans table

| Field | Column | What Adminium reads from it |
|---|---|---|
| `table` | | The plans table. |
| `name` | text | The plan's name, shown on the service's page. |
| `amount` | money or decimal | The price of one period. |
| `currency` | | `{ "connection": true }` (the database's currency), `{ "fixed": "EUR" }`, or `{ "column": "currency" }` on the plan row. |
| `period` | enum or text | `day`, `week`, `month` or `year`. An enum column must hold those four values. |
| `periodCount` | whole number | Every how many periods it renews: 2 with `month` is every two months. |
| `trialDays` | whole number, optional | Days free before the first charge. Empty or 0: no trial. |
| `active` | yes/no | Only an active plan can be joined. |
| `quantity` | whole number, optional | How many places one membership may take. `null`: always one. |
| `joiningFee` | money, optional | A one-off fee charged with the first period. |
| `maxPeriods` | whole number, optional | "3 monthly payments": the membership ends after this many paid periods of this plan, refunded ones included. Map `periods.plan` too, so that a member who changes plans is counted right. Empty: until cancelled. |
| `minimumPeriods` | whole number, optional | A cancel takes effect at the later of the end of the paid period and the end of this many periods. |
| `noticeMonths` | whole number, nullable, optional | Months of notice, 1 to 12, once the first term is over: see [A month's notice](#a-months-notice-after-the-first-term). Empty or 0: a cancel ends with what is paid. Adminium 0.4.14. |
| `content` | optional | `{ "column", "recorded": [values] }`: what a plan sells. A plan whose column holds one of `recorded` sells recorded content only, and is withdrawn from by its own rule ([Withdrawal](#withdrawal)). Needs `member.legal`, and Adminium 0.4.0-rc.17 (the word `memberships.content`). |
| `memberPause` | optional | A pause the member makes themself, by columns of the plan: see [A pause the member makes](#a-pause-the-member-makes). Adminium 0.4.9. |

Adminium reads the plan again at every sign-up and every change: the browser names a plan, never
an amount. A row that does not read whole (no name, an amount with more decimals than its currency,
a period Adminium does not bill by) is no plan, and is never offered.

A member keeps the price they joined at. A new price in the plans table reaches new members at
once and existing members only when someone who manages payments moves them to it, with a month's
notice ([Run memberships](/guides/run-memberships/#a-new-price)).

`currency` may also name a settings row's column (`{ "setting": { "table", "column" } }`), as a
payable may, but plans priced that way are not offered on the app's page: use one of the three
forms above.

### The member row

| Field | Column | What Adminium writes |
|---|---|---|
| `customer` | link to the app's customer table | The person who holds it: the customer your app's public access signs in. |
| `email` | text | The address the member proved at sign-up. Emptied once the person is erased and the membership has ended. |
| `payer` | link to the same table as `customer`, nullable, optional | Who pays, when that is not the member: a child's guardian. See [A guardian pays](#a-guardian-pays-for-a-child). Adminium 0.4.9. |
| `plan` | link to the plans table | The plan in force. |
| `nextPlan` | link to the plans table, nullable, optional | A plan booked for the next renewal, or an upgrade waiting for its difference to be paid. Empty otherwise. |
| `status` | enum | `{ "column", "values" }`: your column's value for each of Adminium's eight statuses (below), each a different value; `scheduled` too, with `startsAt`. |
| `paidThrough` | date or timestamptz | The last day paid for, on the business's calendar. |
| `renewsAt` | timestamptz | The next renewal. Empty when it will not renew. |
| `trialEndsAt` | timestamptz, optional | When a trial ends. |
| `startsAt` | timestamptz, nullable, optional | The day a membership starts, when that is after the day it was joined. Naming it turns the [later start](#starting-after-the-withdrawal-period) on. Adminium 0.4.9. |
| `endsAt` | timestamptz, nullable, optional | The moment a cancelled membership ends, so your pages, filters and mail can say it. Emptied when the cancel is taken back. Adminium 0.4.14 (the word `memberships.endsAt`). |
| `pausesAt` | timestamptz, optional | When a pause booked by staff starts, so your mail can say it. |
| `priceMovesAt` | timestamptz, optional | When the plan's new price is first charged, so your mail can say it. Kept until a period at that price is paid. It moves on to the next renewal when the payment service had already made this one's charge at the old price (Adminium 0.4.14). |
| `way` | enum or text | How the member pays: `provider`, `link` or `trial`. An enum must hold those three values. |
| `legal` | optional | `{ "version", "acceptedAt", "earlyStart" }`: the legal texts' version the member accepted (text), when (timestamptz), and whether they asked to start before the withdrawal period ends (yes/no). |

The moments are timestamptz so an outbox producer can send a mail before them.

The statuses:

| Adminium's word | The membership | Current? |
|---|---|---|
| `pending` | A sign-up is open on the service's page. | No |
| `scheduled` | Joined, and starting on a later day (only with `startsAt`). Nothing is charged before. | No |
| `trialing` | A free trial. | Until the trial ends |
| `active` | Paid. | Until the end of the paid period, and three days more while a renewal is on its way (a bank debit: 14 more) |
| `pastDue` | A renewal failed and the service is trying again. | As the business's [failed-renewal rule](/guides/run-memberships/#when-a-renewal-fails) says |
| `lapsed` | The service gave up. The member comes back by paying. | No |
| `paused` | Staff paused it, or the member did. | Until the end of the paid period |
| `cancelling` | Ends at the end of the paid period, or by its [notice](#a-months-notice-after-the-first-term). | Until then |
| `ended` | Over. | No |

The status column must not be the column of the table's own [states](/reference/manifest/#states):
Adminium moves it, and a state machine of your app's would refuse its moves or let a person make one.

### The period rows

| Field | Column | What Adminium writes |
|---|---|---|
| `table` | | The periods table. |
| `membership` | link to the member table | The membership it belongs to. |
| `plan` | link to the plans table, optional | The plan this period pays for (Adminium 0.4.0-rc.14). See [Credits per period](#credits-per-period). |
| `kind` | enum or text | `period`, `difference` (an upgrade's difference) or `fee` (the joining fee; needed only when the plans map `joiningFee`); `trial` too with `trials`. |
| `trials` | `true`, optional | The kind column also takes `trial`: a no-card trial that gives credits is written as a period of that kind, paid and worth nothing, over the trial's days (Adminium 0.4.0-rc.14). See [Credits per period](#credits-per-period). |
| `start`, `end` | date or timestamptz | Its first and last day, on the business's calendar. |
| `amount` | money or decimal | What it costs. |
| `due` | money or decimal | What is still to pay. |
| `state` | enum | `{ "column", "due", "paid", "refunded", "disputed", "void" }`: your column's value for each. |

A period paid by the service is written when the service reports it, at what the service took. A
pay-link period is written `due` a number of days before the end of the paid period, at the
member's kept price; the business sets the days. A period is `void` when it can no longer be paid
(a membership ended, a later upgrade replaced an earlier one's difference).

### Starting after the withdrawal period

Adminium 0.4.9 (the word `memberships.startsAt`). A member who joins online may withdraw for 14 days. One who does
not ask to start at once should not be given, or charged for, anything before those days are over. Map
`member.startsAt`, a `scheduled` value of the status, and `member.legal`:

```json
"member": {
  "status": { "column": "status", "values": { "scheduled": "scheduled", "…": "…" } },
  "startsAt": "starts_at",
  "legal": { "version": "legal_version", "acceptedAt": "terms_accepted_at", "earlyStart": "early_start" }
}
```

Then a `start` with `legal.earlyStart: false` makes a membership that is `scheduled` until the fifteenth day after
the day it was joined, on the business's calendar:

- It gives nothing: `current` is `false`, a members-only entry stays shut, no period is paid.
- A card is first charged on that day. A pay-link member has nothing to pay until then; on the day, the joining fee
  (a period of kind `fee`) and the first period are due, each on its own.
- The minimum term is counted from the start; the 14 days to withdraw from the day it was joined.
- It can be cancelled, withdrawn from, and ended by staff before it starts. Cancelled with no minimum term, it ends on
  the day it would have started and nothing is charged. With one, it starts, and ends with the term.

A free trial runs from the day it is joined, as ever: nothing is paid in it. At Stripe the wait is kept as a delayed
first charge; the payment add-on says the start on its page where it can. Stripe and PayPal add-ons before the release
that knows a later start take a joining fee at sign-up.

### A month's notice after the first term

Adminium 0.4.14 (the word `memberships.noticeMonths`). A yearly member who cancels in May would otherwise be a member,
and out of pocket, until March. In Germany a consumer's contract that renewed by itself can be ended at any time with a
month's notice at most (§ 309 Nr. 9 BGB). Map a whole-number column of the plans table, and the day on the member row:

```json
"plans": { "minimumPeriods": "minimum_periods", "noticeMonths": "notice_months" },
"member": { "endsAt": "ends_at" }
```

On a plan whose row holds 1 to 12, a cancel made after the first term (`minimumPeriods`, or one period where it is
empty) ends the membership that many months after it arrived, to the end of that day on the business's calendar, or with
what is paid when that is sooner. A cancel on 31 January ends on the last day of February. Inside the first term, and on
a plan that holds nothing, it ends as it always did.

- **Nothing more is charged**, and access ends on that day by the clock.
- **What is paid for after it goes back by itself** on that day, to the day and rounded down: a year of €190 paid from
  1 March and cancelled on 10 May ends on 10 June, and €137.42 goes back. An upgrade's difference is counted the same.
  Where the payment service gives nothing back, the payment is marked "Refund owed" and the payment managers are told;
  they are told too of a period paid by hand, and give it back by hand. A charge the bank holds in a dispute waits, marked
  "Refund owed", and is given back by itself once the dispute is won.
- **What your team refunded before for another reason doesn't count against it.** €50 given back in April for a broken
  sauna leaves the €137.42 as it is. Never more goes back than the payment still holds, and the member is told that sum.
  Refund more between the cancel and the last day, and the member and the payment managers are told the new sum.
- **Say it before they press the button.** `mine()` answers `cancelTakesAt` and `cancelGivesBack` (`{ amount, currency }`
  or `null`) while a membership runs, and `endsAt` and `givesBack` once it is cancelled. The sums are for whoever pays: a
  member whose guardian pays reads the day alone. The cancel page's receipt says both.
- Taken back with `undoCancel`, the day and the sum are gone. A later cancel counts from its own arrival.
- The cancel page counts from the moment it was sent, and a letter that staff record from the day it arrived. A day asked for (`endsOn`)
  is kept when it is later than the notice.
- **Staff's own "Cancel" button**, and a cancel made at the payment service itself (in the list of automatic
  payments at PayPal), end with what is paid: no notice is counted. Record a member's letter as a letter.

Tell people the notice where they join: `available()` answers each plan's `noticeMonths`.

### A guardian pays for a child

Adminium 0.4.9 (the word `memberships.payer`). Map `member.payer`, a nullable link to the same table as `customer`, in
an app whose sign-in entry names [`guardians`](/reference/manifest/#public-access). A guardian signed in then joins for a
child they follow: `start({ …, for: childKey })`. The child is the member (`customer`), the guardian the payer, and the
row's `email` is the guardian's.

- The link must reach when they join: active, with both proofs. Otherwise `PUBLIC_NOT_GUARDIAN`.
- One membership per child and plan, so two children on one plan hold one each. Each child has a free trial of their own,
  and one payer takes at most 5 for others, ever.
- While one parent's sign-up for a child is open, another parent's for the same plan is refused
  (`already-a-member`). The open page stays the first one's.
- A child with a sign-in who deletes their details ends the membership with the period that is paid.
- What the membership gives is the child's: members-only entries open for the child.
- Every action is the guardian's alone. The child's own `mine()` says `paidByOther: true` with no `actions`, and an
  action they try is refused `not-payer` (403). The guardian's `mine()` lists it with `for`, the child's key.
- The guardian keeps their actions when the link ends, since the contract is theirs, and can start nothing new for the child.

### Only people your app let in

Adminium 0.4.14 (the word `memberships.startRequires`). Some places decide who may join: a club votes, a community reads
an application, a studio wants a first visit. Without this word a person who still waits can already pay, and you would
have to give the money back. Name the row that says they were let in:

```json
"memberships": [{
  "members": "memberships",
  "startRequires": {
    "table": "admissions", "by": "person_id",
    "where": [{ "column": "let_in_at", "empty": false }, { "column": "state", "in": ["active"] }]
  },
  "…": "…"
}]
```

`by` links to the same table as `member.customer`. `where` takes one to six conditions, and one row must meet all of
them: `in` (one of up to eight values), `empty` (true or false), `notAfter` or `notBefore` (`"now"` or `"today"`, with
`orEmpty`).

- **What asks.** `start`, `join`, `change`, `preview`, `resume`, `undoCancel` and `acceptPrice`, a free trial included,
  and `pay` while nothing was paid yet. It is read before anything is made, counted or sent to a payment service.
  Without the row they are refused `PUBLIC_MEMBERSHIP_REFUSED` (409) with the reason `not-admitted`.
- **What never asks.** `cancel`, `withdraw`, `manage`, and a period owed by somebody who has paid before.
- **For a child** the child's row is read, not the guardian's.
- **On your page.** `available()` answers `admitted`: `true`, `false`, or `null` while nobody is signed in. Show the join
  button only on `true`. It is "not now" and never why. `mine()` leaves out what would be refused.
- **Who writes the row.** Your team, or a rule of your app. A public entry may add the row (an application) while it
  leaves a column of `where` empty, and may never write a column named here: the install refuses such an app.
- **A pay link** asks again each time its page opens.
- **A first payment that comes too late goes back by itself.** A payment service's own page cannot be called back:
  somebody who opened it while they were let in, and is put out before they pay, can still pay there. That payment opens
  nothing: the membership ends, all of it is refunded and the payment managers are told. Where the payment service gives
  nothing back, the payment is marked "Refund owed".
- **One that starts on a later day**, and a trial with a card, are asked again the day before the first charge, and end
  uncharged when the row is not there.

Putting somebody out later does not end a membership that runs. End it from its own page, with or without a refund.

### A pause the member makes

Adminium 0.4.9 (the word `memberships.memberPause`). Without it only staff pause. It takes the plan's rules and a table
to keep each pause in:

```json
"plans": {
  "memberPause": {
    "allowed": "pause_on",
    "longest": "pause_max_periods",
    "shortest": "pause_min_periods",
    "aYear": "pauses_a_year",
    "notice": "pause_notice_days",
    "fee": "pause_fee",
    "movesTerm": "pause_moves_term"
  }
},
"pauses": {
  "table": "pauses",
  "membership": "membership_id",
  "from": "from_on",
  "until": "until_on",
  "fee": "fee",
  "state": { "column": "state", "unpaid": "unpaid", "booked": "booked", "running": "running", "over": "over", "dropped": "dropped" }
}
```

`allowed` and `movesTerm` are yes/no columns; `longest`, `shortest`, `aYear` and `notice` whole numbers (lengths in the
plan's periods, the notice in days); `fee` money. `shortest`, `notice`, `fee` and `movesTerm` are optional. A plan
whose row says no, or gives no length or no number a year, cannot be paused by its members.

- A pause begins at the first renewal its notice allows, lasts whole periods and ends by itself: a card is charged that
  day, a pay-link member has the period due.
- "So many a year" is counted over the twelve months before the new pause begins.
- With a fee, the pause waits `unpaid` until the fee is paid through the app's payable on the pauses table. Not paid by
  the day it would begin, it is dropped. The payable's `amount` is the pause's `fee`, its `status` moves the state from
  `unpaid` to `booked`, it is payable while `unpaid`, and its `due` column is a formula of the fee and its payments.
- With `movesTerm`, the paused days are added to the minimum term, while one still runs when the pause begins.
- It is refused while a payment has failed, once cancelled, and while another pause is open. It is offered only by a
  service whose add-on says it can bring a pause back (`resumesAtOnce`), and for pay links: not for PayPal.
- A card declined on the day it ends makes the membership `pastDue` under the business's rule. It is tried again after
  1, 3, 7 and 14 days, then lapses.

Say the dates, the fee and the minimum term before the member confirms, from `previewPause`. Do not offer a pause on
the way to a cancel.

### Told of a serious-reason cancel

Adminium 0.4.9 (the word `memberships.requests`). A cancellation for a serious reason waits for the owner's decision.
An app that takes a proof for it (a file) needs to know when one opened and when it was decided:

```json
"requests": {
  "table": "cancel_proofs",
  "ref": "ref",
  "membership": "membership_id",
  "state": { "column": "state", "open": "open", "decided": "decided" }
}
```

Adminium makes one row when a request opens and moves it to `decided` when the owner decided, either way. `ref` is a
unique text of at least 40 characters. The row never says the reason or the decision, and a cancel that matched no
membership has none. Mail the way to send a proof from the row (an outbox producer on its creation) to the membership's
address, never to one typed on the cancel page, and delete the file when the row reads `decided`.

**Who is told how many wait.** The reasons, the names and the decision are the owner's. A manager or the desk may be told
the number alone: name their roles in `requests.counted` (Adminium 0.4.9), and
`GET /api/v1/payments/memberships/requests/count?app=<app key>` answers `{ "waiting": 2 }`. It counts the members that
person reaches, so a manager of one location is told of theirs. Any other role is refused.

```json
"requests": { "table": "cancel_proofs", "…": "…", "counted": ["manager", "desk"] }
```

### Who said yes to a new price

A dearer price that needs a yes is an offer, one for each membership. For whoever sees payments,
`GET /api/v1/payments/memberships/price-offers?settingsId=…&plan=…` lists them all, newest first: the member's row, the
old and the new amount, the day it was offered, the day it moves and the day they said yes (`acceptedAt`, or `null`). A
page holds 100 (`limit`, up to 200); `next` is the `after` of the following page. An offer that was replaced or taken back
is not in it. Adminium 0.4.9.

### `returnTo`

A path on the app's customer side, with no query and no fragment: where the member comes back to
after the service's page, the card page or the pay page. Bookings sends them to `/membership`. The
page there reads `mine` again.

## The period payable

A period is paid through your app's own payable on the periods table, in `payments.payables`
([the payments word](/reference/manifest/#payments)). The install checks that it pays a period as
memberships move it:

- `amount.column` is the periods' `amount`, `due.column` is their `due`;
- `currency` is taken from the same place as the plans' currency;
- `status` moves the state column to the `paid` value, and a refund to the `refunded` value, and
  `status.from` is exactly the `due` value;
- `payableWhen` holds while the state column is `due`;
- its payments table's reference column is `unique`. A table built on a shape is refused.

Bookings' period payable:

```json
{
  "table": "membership_periods",
  "label": "code",
  "amount": { "column": "amount" },
  "currency": { "connection": true },
  "due": { "column": "due" },
  "payments": {
    "kind": "table", "table": "payments", "link": "period_id", "amount": "amount", "paidAt": "paid_at",
    "method": { "column": "method", "values": { "*": "online" } }, "reference": "payment_ref",
    "refunded": "refunded", "provider": "provider", "currency": "currency"
  },
  "status": { "column": "state", "paid": "paid", "refunded": "refunded", "from": ["due"] },
  "customerEmail": "holder_email",
  "payableWhen": [{ "column": "state", "eq": "due" }],
  "returnTo": "/membership",
  "receipt": "engine",
  "instantOnly": true,
  "refunds": {
    "model": "rows", "table": "purchase_refunds", "payment": "payment_id", "amount": "amount",
    "when": [{ "column": "method", "eq": "online" }], "providerRef": "provider_ref", "state": "refund_state",
    "auto": { "values": { "automatic": true } }
  }
}
```

A memberships entry whose period payable is refused at install is not set up. When someone who
manages payments switches memberships on, this payable is switched on with it.

Set `receipt` to `engine`, or to `app` when your own email about a paid period is its receipt. With
`engine`, send no receipt of your own, or the member gets two. With `app`, Adminium sends its receipt
only for a period your app sent no email about (from Adminium 0.4.14; before it, both went).

An app that keeps refunds as rows (`refunds.model: "rows"`) gets a row for each refund of a period,
including a member's withdrawal and a staff "cancel now" (Adminium 0.4.0-rc.14; before it, such a
refund was refused).

## What Adminium writes, and what your app never writes

Adminium alone:

- makes a member row when someone joins, and never deletes one while its membership lives;
- writes every column the `member` block maps;
- makes every period row and writes every column the `periods` block maps;
- writes a period's payment into your payments table, and moves the period to `paid` or `refunded`
  through the payable, as for any payment.

Everyone else is refused, by name, for those rows and columns: a person's create, change or delete,
a bulk edit, a file import, an undo, an API key, an automation, the assistant, and your app's public
entries. The answer is `403 MEMBERSHIP_DOOR_ONLY`
([errors](/reference/errors/)). Your app's own sample and seed rows are let in as they are; with
`sampleData.memberships`, the sample's member rows are recorded as Adminium's own test memberships
([Sample members](/reference/manifest/#sample-members), Adminium 0.4.0-rc.17).

Your other columns stay yours. Bookings lets staff write a `staff_note` on a member, and fills its
own columns with [copies that follow](/reference/manifest/#copies-that-follow) and formulas
(the plan's name, the credits, whether the membership counts for the member price).

At install, a public entry that names one of these columns as `writable` or as a `default` is
refused. In your roles, give staff `read` on the periods table, and `read` and `update` on the
member table for your own columns; the door refuses the rest anyway, but a role that seems to allow
it confuses the people reading it.

Every write Adminium makes is announced like any other write: your outbox and live screens hear of
a status move, a new period or a paid one.

## Credits per period

A plan that gives credits each period (Bookings: ten classes a month) gives them when the period's
money stands, as a pack in Offers, and takes them back when it goes back.

**Read the credits from the plan the period pays for.** With `periods.plan` mapped (Adminium
0.4.0-rc.14), Adminium names on every period the plan it pays for: the plan in force, or the plan a
change brings in at the renewal. The renewal into a booked plan is written before the member row's
own `plan` moves, so a period that copied its credits from the member row would give the old plan's
credits. Bookings copies them from the period's own plan, once, when the period is written:

```json
{ "ref": "plan_id", "type": "fk", "references": "membership_plans", "nullable": true },
{ "ref": "credits", "type": "int", "nullable": true,
  "rules": { "copy": { "via": "plan_id", "from": "credits", "mode": "always" } } }
```

Then a [posting](/guides/apps/postings/) on the periods table makes the pack once the period is paid
(or disputed and not lost yet), and recalls it when the period is refunded in full or its dispute is
lost:

- `sell-pack` with `amount: 0` (the period's payment is the sale), the period's credits as `uses`,
  `valid_until` set to the period's `end` (its last day), `quiet: true` (no pack mail; your period
  mail shows the credits) and `proved: true`;
- `recall-pack` with `even_if_used: true` on the move to `refunded`.

An upgrade's `difference` period gives what the new plan gives more than the old one. A joining fee
gives none, and a plan with no credit limit makes no pack (a pack holds at most 50 uses).

A no-card trial gives no credits unless the business switches **Credits during a free trial** on and
your periods map `trials: true`. Then Adminium writes one `trial` period when the trial starts, paid
and worth nothing, from the start to the trial's end: give its credits as you give a period's
(Bookings' formula reads `kind` in `period` or `trial`). `available()` says whether a trial gives
credits (`ways.trialCredits`), so your plans page can say so.

Packs bound to a period (`valid_until`, `quiet`, `even_if_used`) need Offers 1.0.46 or later.

## Members-only entries

A public entry can be open only to a person who holds a current membership, for reads and for
creates, with `holds` (Adminium 0.4.0-rc.13):

```json
"holds": {
  "membership": {
    "table": "memberships",
    "cover": { "table": "plan_services", "plan": "plan_id", "column": "service_id", "row": "service_id" }
  }
}
```

- `membership.table` is a member table of your `memberships`. Any current membership of it is
  enough, or only one of `plans` (up to 20 plan keys).
- `cover` limits it to rows a plan of theirs covers, through a link table: here, a booking whose
  `service_id` is one of the services in `plan_services` for the member's plan.
- `rows` (up to eight) lets a row of your own count too: an enrolment, a ticket, with `by` (the
  column naming the person), `where` and an optional `match`. Any one source is enough.

A person who holds none, or asks for a row their plan does not cover, gets `403
PUBLIC_NOT_HOLDING`: show them the plans that do. The entry needs a signed-in person; a row's own
link never counts. `holds` reads Adminium's record, never your mirror, and goes on answering while
the business has payments switched off, so paying members are never locked out by it.

A course gated by enrolments, credits, programmes and classes, with drip, prerequisites and
completion, is in [Courses held by enrolments, credits and classes](/guides/apps/course-gates/).

Bookings books a members-only service through its own entry, `DOOR_MEMBER`, with no money taken
online: what a member owes past their credits is paid at the studio.

## Member prices

A member price is an Offers offer limited to a customer group, with the member kept in that group
while their membership counts. Your app posts Offers' `group-member` action from the member table:

```json
"postings": [{
  "id": "member-price",
  "into": { "addOn": "offers", "ledger": "value", "action": "group-member" },
  "needs": "memberships",
  "only": { "column": "offers_group", "set": true },
  "post": { "on": { "column": "counts", "in": [1] } },
  "reverse": { "on": { "column": "counts", "in": [0], "from": [1] } },
  "map": { "group": "offers_group", "email": "email" }
}]
```

`counts` is a formula of Bookings' own: 1 while the status is trial, active, past due or ending.
The post puts the person in the group by their address; the reverse takes them out. Offers keeps the
group's row when they leave and marks it not active (Offers declares the yes/no column with
`adjuster.person.groups.active`), so a person who comes back is the same row. Two memberships hold a
person twice, and the first to end leaves them in. A row staff added by hand is left alone.

Member prices need the Offers release with `group-member` (Offers 1.0.47), which needs Adminium
0.4.0-rc.14.

## The customer side: `client.memberships`

The public client's `memberships` (Adminium 0.4.0-rc.14) makes the calls under the app's own key.
`members` names the member table when your app has more than one; leave it out otherwise.

| Call | Sign-in | What it does |
|---|---|---|
| `available({ members? })` | none | The active plans and which ways of joining are open: `{ plans, ways: { provider, trial, trialWithCard, link } }`. Every way is `false` while memberships are off, the app's payments are off, or no live payment service can take them: show no Join button then. |
| `start({ plan, way, for?, quantity?, legal?, locale? })` | proved | Joins; with `for`, a child the guardian follows. Answers `{ id, next, url, startsAt }`: `next: 'page'` with the service's page (or the pay page for a pay link) to send the person to, `next: 'trialing'` when a no-card trial began at once, or `next: 'scheduled'` when it starts on `startsAt` with nothing to pay before. A human-check proof is owed; the client solves it. |
| `mine({ members? })` | proved | `{ member, memberships }`: whether the person is current now, and each membership (running, or ended in the last 90 days) with its `status`, `current`, `plan`, `nextPlan`, `way`, `paidThrough`, `renewsAt`, `trialEndsAt`, `endsAt` and the `actions` open to them now. From Adminium 0.4.9 also `startsAt` (a later start), `for` and `paidByOther` (a guardian pays), and `pause` (the member's own). From 0.4.14 `cancelTakesAt`, `cancelGivesBack` and `givesBack` ([a month's notice](#a-months-notice-after-the-first-term)). |
| `pay(id)` | proved | A pay-link member's period due: the pay page. |
| `cancel(id, { locale? })` | proved | At the end of the paid period, or of the minimum term when that is later; sooner where the plan has a [notice](#a-months-notice-after-the-first-term). |
| `undoCancel(id)` | proved | Takes a cancel back while the paid time runs, where the service can. |
| `manage(id, { locale? })` | proved | The service's own card page for this member (Stripe). PayPal has none: the member changes how they pay in their PayPal account. |
| `change(id, plan, 'renewal' \| 'now')` | proved | Another plan from the next renewal (up or down), or at once: an upgrade only, to a dearer plan of the same period and currency, while the business allows upgrades at once. |
| `preview(id, plan)` | proved | What an upgrade at once would charge now: `{ amount, currency, until, then }`. Show it before the member confirms. |
| `previewPause(id, periods?)` | proved | What a pause would be: its days, its fee, the end of the minimum term before and after, and a `quote`. Changes nothing. |
| `pause(id, { periods, quote })` | proved | The pause as it was previewed. With a fee, `url` is its pay page. `payPause(id)` answers that page again. |
| `resume(id)` | proved | Takes a pause back before it begins, ends one running (charged now), or tries a declined card again. |
| `join(id, { locale? })` | proved | A no-card trial into a paid membership: the service's page, with the first charge at the trial's end (now, when the trial ends in under two days). |
| `withdraw(id)` | proved | Withdrawal within 14 days of joining: ended now, and refunded (below). Answers `refund` and `pending` too (Adminium 0.4.14). |
| `cancelForm({ kind?, reason?, name, email, plan?, endsOn?, members?, locale? })` | none | The cancel page anyone may use (below). Answers `{ sentTo, receivedAt, kind, endsOn, plan }`, the address masked, the same for every address. A proof is owed. |

**Proved** means a session that proved the person's mailbox: signed in by an
[emailed link](/guides/apps/public-access/#signing-in-with-an-emailed-link) or by an
[emailed code](/guides/apps/public-access/#the-emailed-code). A session that only found the person
by their details is refused `PUBLIC_CLAIM_LEVEL`, and learns nothing about whether they are a member.
The person joining is the customer your app's public access signs in, and the member row's
`customer` column links to that customer.

The actions answer `{ url }`: a page to send the person to (the card page, an approval at PayPal,
the pay page of a period now due), or `null`.

`available` reads the plans through your key's public read entry on the plans table: give the key
one. A plan that entry's filter hides is not offered, and at most 200 are read.

### Joining and coming back

```ts
const memberships = client.memberships;
const { plans, ways } = await memberships.available();

// Signed in by link or code, the terms ticked:
const started = await memberships.start({
  plan: plans[0].key,
  way: ways.provider ? 'provider' : 'link',
  legal: { version: legalVersion, earlyStart: askedToStartNow },
  locale: 'de_DE',
});
if (started.next === 'page' && started.url !== null) window.location.assign(started.url);

// Back on returnTo, read again: a sign-up still open is asked how it stands first.
const { member, memberships: held } = await memberships.mine();
```

The page the person comes back to carries no token. `mine` asks the service about a sign-up that is
still open before it answers, so the status may already read `active` on the first read. If it
still reads `pending`, say the payment is being checked and read again in a few seconds. A person
who left the service's page without paying comes back with `?left=1`.

A trial with a card is `way: 'provider'` on a plan with trial days, while trials are on and need a
card (`ways.trialWithCard`): the first charge waits until the trial ends. A no-card trial is
`way: 'trial'`. One person gets one free trial per app, counted by their normalised address; a
second is refused `trial-used`, and a paid sign-up of a plan with trial days then charges at once.

When the member row maps `legal`, `start` without `legal` is refused `400 PUBLIC_WRITE_REFUSED`
("Accept the terms first."). Send the version of the legal texts the person was shown
([Legal texts](/guides/legal-texts/#for-app-authors)).

### The actions open

Draw a button for each entry of `actions`, and nothing else:

| Action | Open when |
|---|---|
| `pay` | A pay-link member has a period due. |
| `cancel` | Running (trial, active, past due or paused) and not cancelled already. |
| `undo-cancel` | Cancelled and the paid time still runs. A card membership paused and ended at once at its service has nothing to take back. |
| `manage` | Paid through a service that has a card page. |
| `change` | Active or in a trial, not cancelled. |
| `upgrade` | The same, while the business allows upgrades at once. Call `preview`, then `change(id, plan, 'now')`. |
| `join` | A no-card trial, while the business takes payments through a service. |
| `withdraw` | Within 14 days of joining, or of a UK renewal cooling-off (`coolingOffUntil`). From Adminium 0.4.14 also on a membership that ended meanwhile, where something was paid for it. |
| `pause` | The plan lets its member pause, and nothing stands in the way now. Call `previewPause`, then `pause`. Adminium 0.4.9. |
| `pay-pause` | A pause waits for its fee: `payPause(id)`. |
| `resume` | The member's own pause is waiting, booked or running, or its card was declined on the day it ended (`pause.state` is `declined`). |
| `accept-price` | A dearer price is offered and needs the member's yes (`priceOffer`, below). Adminium 0.4.4. |

PayPal changes what a member pays only from the next period, so a member who pays through it is not
shown `upgrade` (from Adminium 0.4.7; before, `change(id, plan, 'now')` was refused
`not-an-upgrade`). PayPal also ends a membership only at once: once such a member cancels, there is
no `undo-cancel`, and the paid days still run.

**A new price that needs a yes** (Adminium 0.4.4). Where a dearer price needs the member's consent
(the Memberships setting, by default on for a shop in Germany: German courts do not read silence
as a yes), moving a member to the plan's new price only offers it. `mine()` then answers
`priceOffer: { amount, previous, currency, from }` (per period, before the quantity) and the
`accept-price` action. Show both prices and an "Accept the new price" button that calls
`acceptPrice(id)`: the price is charged from the renewal `from` names, or the next one after now
if that has passed. Whoever never accepts keeps `previous`; the business may end their membership
by its own notice after the minimum term. A cheaper price needs no yes. If the plan's price has
moved again since, `acceptPrice` is refused `not-now`: the business offers it again.

### Withdrawal

Within 14 days of joining, `withdraw` ends the membership now, at the service and in Adminium, and
refunds through the refund flow: each paid period in full when the member did not ask to start
early, otherwise its unused part, pro rata to the day. A joining fee is refunded in full; an
upgrade's difference is refunded as its period is. A bank debit still on its way is refunded once it
is confirmed. When the payment service gives nothing back, the payment is marked "Refund owed" in
Payments › Activity and the payment managers are told how much, by when. Adminium never asks the
service for that sum again by itself; the mark goes once staff refund it, and what they mark as checked counts as
paid another way. Every refund made since the membership ended, or since staff decided on a refund as they
ended it, counts towards what it owes. What staff refunded before the
withdrawal for another reason is not counted against it, but a charge gives back no more than it
still holds. While the bank has a dispute open on the charge, the refund is marked as owed and
waits: won, it is asked by itself; lost, what the bank gave back counts, and only the rest is asked.
What was paid at the desk goes back by hand: the payment managers are told how much, by when. Staff see
the refund as "Withdrawal by the member". Your app shows the withdrawal information and records the
member's early-start request at sign-up (`legal.earlyStart`).

**After the membership ended** (Adminium 0.4.14). The 14 days run on when staff ended the membership, or
when it ended by the member's own cancel: `withdraw` stays among the `actions` of the ended membership in
`mine()` until they are over, where something was paid for it. It gives what the withdrawal gives by the
day the membership ended, less every refund made since that day, and never more than was paid. A refund
staff gave as they ended it and still owe becomes a part of it. Not where the member was turned away
(`startRequires`), or gave the right up as below.

`withdraw` answers `{ url, refund, pending }`. `refund` is what still comes back to the member, as decimal
text in the membership's currency; `null` when nothing more does. `pending` is true while a payment is
still on its way at the member's bank: it goes back once it arrives. Say each plainly on your page:
"€16.06 comes back to you", "Nothing more comes back: it was refunded already". An Adminium before 0.4.14
answers `url` alone.

A declaration sent through a form of your app's own (the [withdrawal form](/guides/legal-texts/) that
works without signing in) is a row for staff to act on: Adminium moves no money by it.

**By what the plan sells** (`plans.content`, Adminium 0.4.0-rc.17). A plan that sells recorded
content only gives no share back: a withdrawal refunds each paid period whole. Its right of
withdrawal ends at first access when the member asked to start at once (§ 356(5) BGB): the first
time a [members-only entry](#members-only-entries) returns rows, or an address for a picture or a film of one, through
the membership (the membership itself, or a credit it gave), Adminium stamps it, and from then `withdraw` is no longer
among the `actions` and is refused with `params.reason` `right-ended`. A member who did not ask to
start at once keeps the right to the end of the 14 days, whatever they opened. A plan that sells
live teaching, or both, keeps the rule above. Your app words the sign-up's consent so the member
knows they give the right up at first access.

### The cancel page

Consumer law asks that anything signed up for online can be cancelled online without signing in.
In Germany (§ 312k BGB) a "Verträge hier kündigen" button on every page leads straight to a page
that asks for these fields and nothing else, then a "jetzt kündigen" button:

| Field | What |
|---|---|
| `kind` | `ordinary` (the default) or `extraordinary`, for a serious reason. |
| `reason` | The serious reason; required for an extraordinary one. Plain text, at most 500 characters. |
| `name`, `email` | Who cancels, and where the receipt goes. |
| `plan` | Which plan, where a person may hold two. |
| `member` | The member's first name, where the person pays for several of one plan (a parent for two children). Free text; never list members' names on the page. Adminium 0.4.4. |
| `endsOn` | The day it should end (`YYYY-MM-DD`); left out, the earliest possible. |

No pause, offer or feedback field belongs on that page (BGH I ZR 200/25); an offer may sit before the
button. Use `@adminiumjs/legal-kit`'s `CANCEL_PAGE_WORDS` for the words and `checkCancellation` to
check the fields before sending. After sending, show what `cancelForm` answers (the moment it
arrived and what was sent) with a way to print or save it.

Adminium answers at once with the address masked, whatever the address is. It then looks the person
up as a sign-in would: one live membership whose person's name agrees is cancelled at the end of its
period (or minimum term, or by its [notice](#a-months-notice-after-the-first-term)), or at the first period's end on or after `endsOn` when that is later (a
pay-link membership renews until then). The address gets a receipt at once with the moment it was
received, what was sent and the day it ends. A membership whose member row holds the address is
matched too (a parent's address on a child's membership, the child the customer); `plan` and
`member` tell two of them apart. Anything else (no such person, a name that does not agree, two
memberships the form does not tell apart) is not guessed at: the address is told someone will look,
and the payment managers are told whom to look up. An address gets at most three receipts a day.

A membership cancelled on the cancel page is marked so on the member panel ("cancelled through the
cancel page, without signing in", with the moment it arrived). Three days before it ends, the
member is mailed at the address on file that it ends then, because of a cancellation received
then, and that signing in keeps it (or, paid through PayPal, that it cannot be taken back): anyone
who knows an address and a first name can use the page.

**A serious reason** (extraordinary cancellation). Adminium never decides it: the membership is
cancelled at its earliest end all the same, as the member's fallback, and a request waits in
Admin → Payments → Memberships → "Serious-reason cancellations". A serious reason is often a
medical one, so only the owners (Super Admins) read it and decide; the other payment managers see
that one waits. The owner accepts it, ending the membership now (the unused part of the period
refunded, pre-filled) or on the day the member asked, or refuses it, saying why: the ordinary end
then stands. The member is mailed the decision, in the language they wrote in, at the address the
cancellation came from. The receipt asks for no doctor's note and no illness by e-mail.

**A letter or an e-mail.** A cancellation that reaches the business another way is recorded on the
member panel ("Record a cancellation by letter or e-mail", the front desk may) with the moment it
arrived. That moment sets the end: the end of the period that ran then, or of the minimum term. One
whose end passed while it waited ends now, what was paid for the days after that end given back.
The member is mailed the cancel page's receipt, and a serious reason goes to the owners' list.

### The UK subscription rules

For memberships made from 1 January 2027, the UK subscription rules (Digital Markets, Competition
and Consumers Act 2024) apply when the business's shop country (the pay page) is the United
Kingdom, or when the Memberships settings set them on. Adminium then sends, itself and whatever the
app's own mails say:

- the end-of-contract notice when a membership is cancelled or withdrawn from: the day it ends and
  any refund, or that nothing more is refunded for a withdrawal. One withdrawn from after it ended gets
  a notice of its own;
- a reminder before a trial with a card turns into its first charge: the amount, the minimum the
  member pays by doing nothing, and how and by when to cancel;
- a reminder before each renewal the rules name (Adminium 0.4.4): the one that ends each six months
  of the contract (counted from its start, or from a trial's first charge) for a plan of six months
  or less, every renewal of a longer plan, and an extra one 60 days ahead of a yearly renewal. It
  says the renewal's date and amount, the previous amount and any increase, how often and how much
  after it, the minimum paid by doing nothing, the next payment's date, and how and by when to end
  it. The window is the reminder days the join page states (`reminderDays`);
- the renewal cooling-off notice (Adminium 0.4.4) on the first day after a yearly renewal, or after
  a trial's first charge: 14 days to cancel, until when, and that the days after the cancel are
  given back. `withdraw` opens for those 14 days (`coolingOffUntil` says until when), ending the
  membership now and refunding the renewed period's unused part, day by day.

While the rules apply to a membership, your app's own mails these replace are held for it, so the
member gets one mail, not two (Adminium 0.4.4): its renewal reminder (the `memberships: 'renewal'`
lead) before a renewal Adminium reminds of, and its member mails on a move to ending, and to ended
after a cancel or a withdrawal. A lapse, a trial's end and the other renewals keep your app's mails.

`available()` answers `ukRules: true` then, and each plan's `minimumTotal` and `reminderDays`: show
the key information right above the join button (that it continues until ended, any minimum term,
the trial's end and first charge, how often and how much, the minimum total, how to end it, and when
the reminders go).

### Price notices in the United States

California and a few other states ask for a second notice of a new price 7 to 30 days before it is
charged, with how to cancel. Adminium cannot know a member's state, so with US notices on (the
Memberships setting, by default on for a shop in the United States) every member of the table whose
price moves up gets it, once, from 14 days before the new price is charged (Adminium 0.4.4). Your
app's own mail on `priceMovesAt` stays the first notice.

### Refusals

| Code | Status | When |
|---|---|---|
| `PUBLIC_MEMBERSHIP_REFUSED` | 409, or 503 for `service-away` | `params.reason`: `way-off` (the plan cannot be joined that way now), `quantity`, `trial-used`, `already-a-member`, `service-away` (no payment service can take it now: try again later), `not-now`, `not-supported`, `same-plan`, `not-an-upgrade` (the change waits for the renewal) `pauses-used` (no pause left this year) or `not-admitted` ([your app has not let them in](#only-people-your-app-let-in)). |
| `PUBLIC_MEMBERSHIP_REFUSED` | 403 | `params.reason` `not-payer`: somebody else, a guardian, pays for this membership, and only they change it. |
| `PUBLIC_NOT_GUARDIAN` | 403 | `start` with `for`: no link that reaches joins this person to that child. |
| `PUBLIC_CLAIM_LEVEL` | 403 | The session has not proved the mailbox. |
| `PUBLIC_NOT_HOLDING` | 403 | A members-only entry, and the person holds nothing it accepts. |
| `PUBLIC_REF_NOT_FOUND` | 404 | No such membership of this person, no such plan, or no such member table. |
| `PUBLIC_RATE_LIMITED` | 429 | Too many sign-ups from one address or for the install. |

The client throws a `PublicApiError` with `code`, `status` and `params`. All codes are in the
[error reference](/reference/errors/).

While cards are being tested against the install (many declined from many addresses), `start`
answers `service-away` for every way but a no-card trial.

## Emails

Your app's own outbox sends the member's mails, keyed on what Adminium writes:

- a status move (`onChange` on the status column): welcome on `active`, payment failed on
  `past_due`, lapsed, ending, ended;
- a new pay-link period `due` (`onCreate` on the periods table): its pay link;
- a renewal reminder before `renewsAt`, with the lead the business set:
  `"before": { "table": "memberships", "at": "renews_at", "lead": { "memberships": "renewal", "max": 1440 } }`.
  `max` is in hours and at least 720, because a yearly plan's renewal is told at least 30 days ahead,
  whatever lead the business chose;
- a trial's end (`before` on `trialEndsAt`), a booked pause (`pausesAt`), a new price
  (`priceMovesAt`), a change booked (`nextPlan`), the end of a cancelled membership (`endsAt`).

The receipt for each period is the payable's (`receipt`). Adminium sends these itself, as service
mail that cannot be switched off: the cancel page's receipt, the decision on a serious reason, the
cancel page's last word three days before the end, the UK notices, a price that needs a yes, and
the US second price notice.
Bookings' outbox has fourteen member mails; read them in its `outbox.ts` for a full set.

## Staff screens and their rights

Adminium draws the **member panel** on a member row's record page: status, plan, next plan, paid
through, renewal, way, every period with its payment, failure and dispute, and the actions the
person may take. Your app adds nothing for it. Two rights decide the actions:

| Right | Who | What it allows |
|---|---|---|
| `memberships:@:manage` (in an app role) | The front desk | The panel of a member whose row they can read, under their own row limits. Pause, resume, cancel at the end of the period and undo it, change the plan at the renewal, take a desk payment for a period due, record a cancellation by letter or e-mail. |
| `payments.manage` (**Set up payments**) | Whoever manages payments | Everything above, and: switching memberships on and off and every setting, cancel now with a refund of the unused part, an upgrade at once for a pay-link member (Adminium 0.4.0-rc.14), moving a member to the plan's new price, ending a trial early, ending every no-card trial early, ending every membership, the test panel. |
| `payments.view` (**See payment activity**) | | Reads Admin's Memberships tab. |
| Super Admin | The owners | Reads a serious reason and decides it (accept now or on the day asked, or refuse). |
| Give refunds (`payments:@:refund` in an app role) | | Refunds a period, through the refund flow. |

Every action is a signed-in person's, never an API key's, and is audited. Bookings gives its owner
and front-desk roles `memberships:@:manage`, and its owner `payments:@:refund`.

## Updates and uninstalls

The memberships arrive switched off, with no failed-renewal rule; nothing in your manifest, sample
data or column defaults can choose one. An update that changes how a member table is mapped
switches its memberships off and tells the payment managers. A member table the new version no
longer names is let go, unless memberships live there: then it stays, switched off.

An uninstall is refused while a membership of the app lives (`409 MEMBERSHIPS_LIVE`). The business
ends every membership at its period's end first.

## Which Adminium each word needs

Raise [`minAdminiumVersion`](/reference/manifest/#compatibility) to the highest release your
manifest uses:

| What the manifest uses | From |
|---|---|
| `memberships` | 0.4.0-rc.13 |
| `holds` on a public entry | 0.4.0-rc.13 |
| `memberships:@:manage` in a role | 0.4.0-rc.13 |
| An outbox `before` whose lead is `{ "memberships": "renewal" }`, or whose `max` is over 336 hours | 0.4.0-rc.13 |
| `periods.plan` | 0.4.0-rc.14 |
| A screen that uses `client.memberships` | 0.4.0-rc.14 (and the public client of that release) |
| `member.startsAt`, `member.payer`, `plans.memberPause` with `pauses`, `requests` | 0.4.9 |
| `plans.noticeMonths`, `member.endsAt`, `startRequires` | 0.4.14 |
| Member prices: Offers' `group-member` (Offers declares `adjuster.person.groups.active` and more than 16 ledger actions) | 0.4.0-rc.14 |

Bookings needs 0.4.0-rc.14. A server below the floor tells the operator to upgrade instead of
reporting the manifest as invalid.

## Try it

Before you ship, walk your app as a member in a rehearsal: in Admin → Payments, **Try {app} as a
customer** ([Take payments](/guides/take-payments/#try-an-app-as-a-customer)). A membership started
there is a test membership on sample rows, paid through a payment service's test mode or the demo
service, and its member panel has a test panel that moves it to the next renewal, fails a renewal,
opens a dispute and more ([Run memberships](/guides/run-memberships/#test-memberships)).

## See also

- [Run memberships](/guides/run-memberships/): the business's side.
- [Take payments](/guides/take-payments/): pay links, the pay page, refunds and disputes.
- [Rows that post into an add-on's ledger](/guides/apps/postings/).
- [Legal texts](/guides/legal-texts/).
- [Error reference](/reference/errors/).
