---
title: Error codes
description: The error codes Adminium's API answers with, their status, what their details or params carry, and how a refusal made on the desk's side reaches a guest.
---

Every refusal carries a stable `code`. Branch on the code, never on the `message`: messages are
for people, and are reworded and translated. This page lists the codes a write can meet, what
comes with each, and when each is said. Signing in, keys and the rest of the REST API are in the
[REST API reference](/reference/rest-api/).

## The two envelopes

### Staff and API-key routes

Everything under `/api/v1/` except the public API answers a refusal with one shape:

```json
{
  "error": {
    "code": "CAPACITY_FULL",
    "message": "That is sold out.",
    "requestId": "req_8f2a91cd",
    "details": { "column": "ticket_type_id", "rule": 0, "kind": "parent", "row": 0, "pool": { "key": "3" }, "left": 1 }
  }
}
```

`requestId` is the same id the server log carries for the request. `details` is there only when
the refusal has something to say, and its keys are listed with each code below.

### The public API

`/api/v1/public/*` answers with a smaller shape, with no request id and no details:

```json
{ "error": { "code": "PUBLIC_SOLD_OUT", "message": "That is sold out.", "params": { "column": "ticket_type_id" } } }
```

`params` is there only when the code has something to add, and says no more than the page
already knows: the column a guest filled in, the time they picked, their own row's place in the
request. It never says how many places are left, what another row holds, or which constraint
refused. `@adminiumjs/public-client` throws a `PublicApiError` with `code`, `status`, `params` and
`retryAfterSeconds`; a request that never got an answer is `PUBLIC_NETWORK_UNAVAILABLE`, status
`0`, which the server itself never sends.

### Headers a page reads

| Header | When | What it says |
|---|---|---|
| `Retry-After` | Every `429` `PUBLIC_RATE_LIMITED`; a `503` `PUBLIC_UPSTREAM_UNAVAILABLE` for a picture being prepared (`1`) | Seconds to wait before asking again. |
| `x-adminium-session-ended` | The first request after the session the page sent was ended from elsewhere | `elsewhere`: the person pressed "Sign out everywhere" on another device. `forgotten`: the person deleted their details, or their own links were stopped as part of it. |

The session-ended header is sent once, only to the holder of that session's token and on its own
key; the request itself goes on with no session. After that the token is simply unknown. Both
headers are exposed to cross-origin pages, so `headers.get()` reads them, and
`client.sessionEnded()` returns the reason.

## Public API codes

| Code | Status | When | params |
|---|---|---|---|
| `PUBLIC_API_DISABLED` | 503 | The Public API switch is off for this instance. | none |
| `PUBLIC_KEY_INVALID` | 401 | No key, or a key that is unknown, revoked or expired. | none |
| `PUBLIC_ORIGIN_REFUSED` | 403 | A browser key from an origin not allowed, or a server key used from a browser. | none |
| `APP_DISABLED` | 503 | The app that made this key is switched off. | none |
| `SURFACE_OFF` | 503 | The app is on, but the side of it this key serves is switched off. | none |
| `PUBLIC_STAFF_REQUIRED` | 403 | A kiosk's key used without its staff member signed in on that screen. | none |
| `PUBLIC_KEY_OFF` | 503 | A key the app switches in its settings row is off. | none |
| `SURFACE_CLOSED` | 403 | The customer surface this request is on is switched off, or its host names a surface the install no longer has. Only entries the app keeps open on every surface (`everySurface`) answer, with `/public/config` (reduced to those entries) and, when one of them asks for the human check, `/public/challenge?purpose=write` (its proof spends only on such an entry). The surface's `surface-config.json` answers `503` with this code when there is nothing to serve at all (its surface is gone, or the install's customer key was revoked). | `surface` |
| `SURFACE_COMING_SOON` | 404 | The customer surface this request is on is coming soon: its owner has not opened it yet. Every public door of it (its host, its `/apps/…/customer/` mount, its pay pages) answers the server's coming-soon page to a browser and this code to anything else; the public API answers it to every request but `/public/legal`. A staff preview (from Admin's "Preview the site") passes. Inbound payment webhooks and the mail door stay open. | `surface` |
| `SURFACE_SIGN_IN_REQUIRED` | 401 | The customer surface is open to signed-in customers (or to a group), and the request has no verified session opened on this surface. Show the sign-in. | `surface` |
| `SURFACE_ELSEWHERE` | 409 | `POST /public/claim/link/verify` with a sign-in link, or its code, for another customer surface of this install, used on this surface's address. Nothing was spent and nobody was signed in: open the same link (or type the same code) at `home`, that surface's address. | `surface`, `home` |
| `SURFACE_INVITE_REFUSED` | 409 | An invitation's link was continued by someone the shop has no customer record of, and the record could not be made in the app's people table (a column it requires, a rule that refused it). The shop's log says why. | none |
| `SURFACE_NOT_MEMBER` | 403 | The customer surface is open to its invited group, and the signed-in person's address is not on the list. Checked on every request: taking someone off refuses their very next one. | `surface` |
| `PUBLIC_RATE_LIMITED` | 429 | Over a rate limit, or out of [guesses at a typed code](#a-typed-code). `Retry-After` says when. | none |
| `PUBLIC_PROOF_REQUIRED` | 403 | The human check is missing, wrong, expired or used, or a batch of creates on an entry that asks for one. | none |
| `PUBLIC_UPLOAD_REFUSED` | 413, 415, 422, 429, 507, 400, 409 | A guest's file was not taken: too big, not a kind the column takes by its bytes, the owner's malware scanner found something in it, the address's day spent, no room left for guests' files, or no upload into that column. A [proof](/guides/apps/health-questions/#a-proof-for-one-request) also `409`: its row is no longer open (`closed`), or changed at the same moment (`changed`). | `reason`: `too-big`, `kind`, `found`, `cap`, `quota`, `column`, `closed`, `changed` |
| `PUBLIC_REF_NOT_FOUND` | 404 | No such endpoint, a method the key does not have, a row outside the endpoint's filter or someone else's, or an unknown shared link. All look the same on purpose. | none |
| `PUBLIC_ACTION_NOT_ALLOWED` | — | Listed for the client, not sent by this server: a method an endpoint lacks is `PUBLIC_REF_NOT_FOUND`. | — |
| `PUBLIC_QUERY_REFUSED` | 400 | A read the endpoint does not take. See [below](#a-refused-query). | `parameter` for U+0000 only |
| `PUBLIC_UPSTREAM_UNAVAILABLE` | 503 | The database cannot be reached, is paused, or a document could not be drawn. | none |
| `PUBLIC_SWITCHED_OFF` | 403 | The app switched this off in its settings. See [below](#switched-off). | none |
| `PUBLIC_PAY_REFUSED` | 409 | A payment could not be started for this record: `params.reason` is `off` (the app takes no payments online right now), `nothing-due`, `not-now` (not in a state it is paid in) or `not-payable`. Never more. | `reason` |
| `PUBLIC_MEMBERSHIP_REFUSED` | 409 | A membership could not be started or changed: `params.reason` is `way-off` (the plan cannot be joined that way now), `quantity`, `trial-used`, `already-a-member`, `service-away` (503: no payment service can take it now), `not-now`, `not-supported`, `same-plan`, `not-an-upgrade` (the change waits for the renewal) or `not-admitted` (the app has not [let this person join](/guides/memberships/#only-people-your-app-let-in)). Never more. | `reason` |
| `PUBLIC_MEMBERSHIP_REFUSED` | 403 | `params.reason` is `not-payer`: somebody else, a guardian, pays for this membership, and only they change it. |
| `PUBLIC_MEMBERSHIP_RUNNING` | 409 | Someone deletes their details while they still pay for a membership, their own or a child's. `params.reason` is `running` (cancel it first), `ends-later` (cancelled, and paid until `params.until`) or `starting` (a payment left open may still go through, until `params.until`). Nothing was deleted. From 0.4.10. | `reason`, `until` |
| `PUBLIC_FORGET_LATER` | 409 | Someone deletes their details, and it can't be done right now. Nothing was deleted, and their request has reached the team. Say both; the answer never says why. See [Delete my details](/guides/apps/identity-and-own-links/#delete-my-details). | none |
| `PUBLIC_QUIZ_REFUSED` | 409 | A go at a quiz could not be started, saved or handed in: `params.reason` is `not-open`, `closed`, `no-tries`, `unavailable` (no key, no quiz, or quizzes are off), `sign-in-again` (the session ends before the go would), `time-up` (a save past the end, or a hand-in past its grace) or `not-open-attempt` (the go is handed in). Never more. See [Quizzes](/guides/apps/quizzes/#the-quiz-door). | `reason` |
| `PUBLIC_HEALTH_REFUSED` | 400, 403, 409 | Health answers were not shown, kept or confirmed. `params.reason` is `consent` (400: the box was not ticked), `age-unknown` (ask for the date of birth), `guardian-only`, `self-only` (403), `version` (the consent was reworded: show it again), `both` (answer again, so that both agree), `nothing` (nothing to agree to or confirm), `not-asked`, or `changed` (409: look again). Never what was said. See [Health questions](/guides/apps/health-questions/). | `reason` |
| `PUBLIC_BUYER_REFUSED` | 403 | Something to pay for, asked by a signed-in person who may not buy, in an app that tells its minors by their date of birth. `params.reason` is `minor` (their guardian buys for them) or `age-unknown` (they give their date of birth first). See [Families](/guides/apps/families/). | `reason` |
| `PUBLIC_NOT_GUARDIAN` | 403 | A guardian's request for a student (`x-adminium-public-for`) that no active link of theirs reaches: not linked, still invited, ended, or proved on one side only. Never more. | — |
| `PUBLIC_SEATS_REFUSED` | 409 | A seat a buyer hands out or frees, refused: the purchase is not open (`closed`), every seat is held (`full`), today's invitations are spent (`invites`), the address holds a seat already (`taken`), or a taken seat moved as often as a period allows (`moved`). | `reason` |
| `PUBLIC_NOT_HOLDING` | 403 | The entry is open only to members (or to people holding a row the app keeps: an enrolment, a ticket), and the signed-in person holds none, or the row asked for is one their plan does not cover. Never more. | — |
| `PUBLIC_WRITE_REFUSED` | 400, or 409 | A write refused. See [below](#a-refused-write). | several shapes |
| `PUBLIC_WRITE_REJECTED` | 400 | A project hook refused the write. Its `message` is the project's own text, meant for people. | none |
| `PUBLIC_SLOT_FULL` | 409 | The time asked for has no room left. | `column` |
| `PUBLIC_SLOT_BUSY` | 409 | The write lost a race. Send it again in a moment. | none, or the row's place |
| `PUBLIC_SOLD_OUT` | 409 | What a line asks for is sold out. | `column`, and the row's place |
| `PUBLIC_NO_ROOM` | 409 | No room of the type asked for is free on one of the nights. | `column`, `night` |
| `PUBLIC_TOO_EARLY` | 409 | The guest's own row is not yet inside the window its change needs. | `at`, `from` |
| `PUBLIC_TOO_LATE` | 409 | Too close to the time for this change online. | `at` when known |
| `PUBLIC_PRICE_CHANGED` | 409 | The write came to another price than the one the guest was shown. Nothing was written. | `total`, `lines` |
| `LEGAL_VERSION_MOVED` | 409 | The legal texts version an order sent is not one the install takes now: texts were published while the page was open. Nothing was written. Read the texts again, show them, and let the customer press again. | `latest` |
| `PUBLIC_MEDIA_EXPIRED` | 410 | A film's signed link ran out, or its key was revoked: ask for a new link and play on from the second it reached. | |
| `PUBLIC_MEDIA_SESSION_ENDED` | 401 | The session a film's link was made for has ended (signed out, or every session of the person was ended): sign in again, then ask for a new link. | |
| `LEGAL_VERSION_FIXED` | 409 | A change that names another legal texts version than the one the row was placed under: by anybody but the customer, or (from 0.3.89) by the customer to an older version. | `column` |
| `PUBLIC_LIMIT_REACHED` | 409 | As many as may be made online have been made. See [below](#limits-reached). | none |
| `PUBLIC_CLAIM_NO_MATCH` | 403 | A lookup that matched no row. | none |
| `PUBLIC_CLAIM_UNAVAILABLE` | 403 | The key has no claim or identity for this, or the identity declares no "delete my details". | none |
| `PUBLIC_DOCUMENT_BEING_MADE` | 409 | The record's document is being made. Ask again in a few seconds. | none |
| `PUBLIC_CLAIM_LEVEL` | 403 | The session found the person but has not confirmed the emailed code, on an entry that needs it. | none |
| `PUBLIC_CLAIM_NO_EMAIL` | 409 | The person has no address a code could go to. | none |
| `PUBLIC_CLAIM_LOCKED` | 403 | Too many wrong codes for this person today. | none |
| `PUBLIC_CODE_TOO_SOON` | 429 | A code went a moment ago. | `retryAfter` |
| `PUBLIC_CODE_LIMIT` | 429 | This session has asked for as many codes as it may. | none |
| `PUBLIC_CODE_LOCKED` | 429 | The last code died of wrong tries; the session waits. | `retryAfter` |
| `PUBLIC_CODE_WRONG` | 403 | Not the code. | `triesLeft` |
| `PUBLIC_CODE_EXPIRED` | 410 | No code is open: expired, used or replaced. | none |
| `PUBLIC_CODE_STEP_UP` | 403 | Changing the address or deleting one's details needs a code confirmed, or a link pressed, in the last few minutes. | none |
| `PUBLIC_CODE_UNAVAILABLE` | 503 | No email can go from this server right now. See [below](#no-email-can-go). | none |
| `PUBLIC_EMAIL_CHANGE_LIMIT` | 429 | The address was changed today already. | none |
| `LINK_EXPIRED` | 410 | A sign-in link or a shared link that opens nothing any more: used, expired, stopped or given a new code. | none |

The sign-in codes are covered step by step in [An app's public
access](/guides/apps/public-access/#the-emailed-code). The rest of this section takes the write
codes one at a time.

### A lost race

`409` `PUBLIC_SLOT_BUSY` means another write held what this one needed at the same instant. It is
said for every race a guest's write can lose:

- another booking of the same slot or day was being written (`CAPACITY_BUSY`, `BOOKING_BUSY`);
- another row was taking the next number of the same series (`NUMBER_BUSY`);
- two writers changed the same rows at once, a row moved while it was judged, or the database gave
  this write up in a deadlock, a serialization failure, a lock wait or by running out of time
  (`WRITE_CONFLICT`);
- two creates made the same new person by address at once, twice running.

The same request a moment later goes through or gets its real answer. With a retry key
([`clientKey`](/reference/manifest/#dry-runs-price-checks-and-retries)), a retry of a create that
did go through answers that create, marked `replayed`, and makes no second one. On a create with
child rows, `params` names the row where it happened: `child` (the list), `index` and `path`.
The published client counts it as transient (`isTransient`).

It is never said for a slot that is full, a line that is sold out, or a value the guest typed.

**Upgrading:** a lost race used to answer `400` `PUBLIC_WRITE_REFUSED`. Treat both as "try again"
while pages built for the older answer are still in use.

### Full, sold out, no room

A limit that has no room left answers by what it counts, and names the column the guest chose it
by, never how many are left or who took them:

| Limit | Code | params |
|---|---|---|
| A [slot limit](/reference/manifest/#slot-limits): a pickup time, a table at 19:30 | `409` `PUBLIC_SLOT_FULL` | `column`, the time column. A table whose limit is the single slot rule of the original form (no `kind`, an `amount` column, one condition on the row) answers with no params. |
| A [booking rule](/guides/apps/booking-rules/): the time went while the guest was choosing | `409` `PUBLIC_SLOT_FULL` | none |
| A [parent limit](/reference/manifest/#parent-limits): tickets of a type, today's portions of a dish | `409` `PUBLIC_SOLD_OUT` | `column`, the line's link to what ran out (`ticket_type_id`) |
| A [night limit](/reference/manifest/#night-limits): rooms of a type | `409` `PUBLIC_NO_ROOM` | `column`, and `night`, a night of the stay with no room (`2026-12-24`) |

On a create with child rows, a refusal about a child row adds its place: `child` (the list's
name), `index` (its place in the list) and `path` (the whole way down, such as
`["order_items", 3, "order_item_modifiers", 0]`):

```json
{ "error": { "code": "PUBLIC_SOLD_OUT", "message": "That is sold out.",
  "params": { "child": "tickets", "index": 1, "path": ["tickets", 1], "column": "ticket_type_id" } } }
```

A limit that counts the uses of a [typed code](/reference/manifest/#typed-codes) is not "sold out"
for a guest: a code whose uses are all taken answers `PUBLIC_WRITE_REFUSED` with the reason
`used-up` on the column the code was typed into.

### Too early and too late

A change a guest makes can be open only inside a window: a check-in from half an hour before the
doors, a cancellation until two days before the stay.

- `409` `PUBLIC_TOO_EARLY`, `params: { at, from }`: the guest's own row is not yet inside the
  window. `at` is the time the window is counted from (the row's time, or the linked row's, such
  as the doors), and `from` is when the window opens. Both are instants. A kiosk check-in shows
  the guest their time with it.
- `409` `PUBLIC_TOO_LATE`, `params: { at }`: the window has closed, or a
  [late move](/reference/manifest/#late-moves) in mode `refuse` turns the change away. `at` is
  when it closed, when that is known. A late cancellation under a slot limit's `cancelHours` or a
  booking rule's window says it with no params.

Neither is said when the window is shut by something else: a linked row that is not in the state
the window asks for (the show takes no refunds), or a moment with no value. Those are a bare
`PUBLIC_WRITE_REFUSED`, since naming them would say what another row holds. A row outside the
guest's reach is `404` `PUBLIC_REF_NOT_FOUND`, never `PUBLIC_TOO_EARLY`. See
[windows on a moment](/reference/manifest/#windows-on-a-moment).

### Price changed

A page that shows a price and sends it back as `expect: { "total": "84.00" }` is held to it,
where the entry [checks a price](/reference/manifest/#dry-runs-price-checks-and-retries). If the
write works out another figure, nothing is written and the answer is `409`
`PUBLIC_PRICE_CHANGED`:

- `total` is the figure the write would have saved, as text with the column's places, or `null`;
- `lines`, on a create with child rows, is those rows as the reply would have shown them, so the
  page can redraw the basket.

A change answers `total` alone. An `expect` sent to an entry that checks no price is a bare
`PUBLIC_WRITE_REFUSED`, and so is one sent with any quote: a quote shows the figures and checks
none.

### A refused write

`PUBLIC_WRITE_REFUSED` is `400`, and `409` on "delete my details" and "make a new link". It takes
one of these shapes:

| params | When |
|---|---|
| none | Anything the guest cannot be told more about: a column the entry does not let them write, a value outside what it allows, a unique or foreign-key refusal, a state move, a locked row, a balance, a refusal that would say what another row holds. |
| `{ column }` | A value the entry `requires` (or, for the choice made, `requiresWhen`) was left empty, or text that must be plain holds a link, a handle or a web address. On a child row, with `child`, `index` and `path`. |
| `{ column, reason }` | The guest's own value, for the reason below. |
| `{ child, reason }` | A list the request sends: `not-offered` (the entry declares no such list), `too-many` or `too-few` (outside its least and most, or more than 200 rows in all). `path` is added for a list below a row. |
| `{ child, index, path }` | A child row writes a column, or a value, its entry does not let a guest write. |
| `{ child, index, path, column, reason }` | A child row's own value. `group` is added when a count by group refused it (too many options of one group). |
| `{ index }`, `{ index, column, reason }` | A row of a batch, by its place in `rows`. |
| `{ max }` | A batch of 0 rows or more than 500, or a request that costs more than the endpoint's rate allows in one window. |

The reasons:

| Reason | The value |
|---|---|
| `required` | Left empty on a create. A change is never told `required`. |
| `too-long` | Longer than the column allows. |
| `too-short`, `too-small`, `too-large` | Outside the column's bounds. Named on a create that goes the tree's way only: child rows, a dry run, a price check, a retry key, a person found by address, a row's own link or an agreement. |
| `refused-range` | A number the app refuses ([`validation.not`](/reference/manifest/#column-rules)). `params.words` holds what the app says of it, by language, always with `en-US`. |
| `format` | Not an address, phone number or web address the column asks for; a time of day that does not read as `HH:MM`; a retry key that is not 22 to 64 letters, digits, `-` or `_`. |
| `invalid-character` | Holds the character U+0000; or a number holds a space or a mark nobody sees, as one copied from a sheet can. |
| `unknown` | A typed code that finds no code. |
| `used-up` | A typed code whose uses are all taken. |
| `unchanged` | The row is already in the state the write names (a ticket already let in). |
| `closed` | A closure covers the day, or the venue is closed then. |
| `out-of-hours` | Outside the hours. |
| `out-of-range` | In the past, beyond the booking window, inside the notice, or no place the venue offers (a party of none, no time at all). |
| `not-offered` | The kind is not offered with that person, or the row is not one the entry [agrees](/reference/manifest/#a-create-with-its-child-rows) with (an option that is not the chosen dish's). |
| `paused` | The venue paused that slot. |
| `not-on-sale` | What the line asks for is not on sale now. |
| `too-many` | More than one order may take ("up to six per order"), or more than a list or a group allows. |
| `too-few` | Fewer than a list or a group needs. |

`unknown` and `used-up` also spend one of the visitor's guesses at a code.

### A refused query

`400` `PUBLIC_QUERY_REFUSED` answers a read the endpoint does not take:

- a filter or a sort on a column it does not allow, or on a [withheld
  column](/reference/manifest/#withheld-columns);
- a search on an endpoint with no searchable column;
- `?code=` on a list or on availability: a code travels in the `x-adminium-code` header, never in
  the address, which logs and proxies keep;
- an endpoint that answers one row, when more than one matched;
- an availability question with a parameter its limit does not take, or without one it needs:
  a slot limit takes the `party` and one `date`, or a `from` date and `days` (the original single
  slot rule takes one `date` only); a parent limit `under`, `date`, `qty`, `exclude`, `code`; a
  night limit `from`, `to` (31 nights at most), `guests`, `earliest`, `exclude`; a booking rule a
  `kind` and one `date`, or a `from` date and `days`;
- a malformed request: an unknown parameter, a value out of bounds, a cursor this list never gave;
- U+0000 in a path or query parameter, which `params.parameter` names.

When it is a list's own `where`, `order` or `q` that was refused, `params.parameter` names which,
and the message says what a page does instead: read with `limit`, `offset` or `cursor` and sort or
narrow the rows itself. The app decides what a list holds (`filters` in its public access), and a
person reaches their own row by a [claim](/guides/apps/manifest-by-task/#let-a-customer-find-their-own-row).

### Limits reached

`409` `PUBLIC_LIMIT_REACHED` carries no params, but for the first case below. The page offers the
phone instead. It is said when:

- a signed-in person made as many rows as the entry's `perPerson` allows: `params.per` is `hour` or
  `day`, so the page can say when to try again;
- a signed-in person already holds as many open rows as the entry's `maxOpen` allows (a hold
  the same write lets go does not count);
- a create nobody signed in for is over one of the entry's `anonymous` caps: `perValue` (so many
  a day for one phone number or address), `perKeyHour` (so many an hour through the key),
  `perIpHour` (so many an hour from one visitor), or the 60 an hour any one visitor may make
  through a key;
- a change is over the entry's `limits.perValue` (so many a day written to one address);
- a row's own link has been renewed 5 times today with "Make a new link".

A quote is never charged and never told a cap is spent. A create refused for the guest's own
value gives its charge back. See [limits on a guest's
change](/reference/manifest/#limits-on-a-guests-change).

### Switched off

`403` `PUBLIC_SWITCHED_OFF` means the app's settings row switches this off: online booking,
new patients online. Every write through that entry is refused. A create sent again with a retry
key that went through before the switch still answers that create.

### No email can go

`503` `PUBLIC_CODE_UNAVAILABLE` is said when email is not set up, or the message cannot be sent:
asking for a code, changing an address, asking for a sign-in link, and asking for a new link to a
row. A sign-in link is also refused so while the app has no public address it could open (Adminium
0.4.15). It is the same for every address, so it says nothing of whose it is. For a new link to a row it is said before anything changes, so the guest keeps the link they have.

### A typed code

A code a guest types (a discount, a gift card) is a guess. Each miss (`unknown`, `used-up`)
costs the visitor one of 5 a minute, and the key one of 60 a minute. Once they are spent, a
request with a code answers `429` `PUBLIC_RATE_LIMITED` with `Retry-After`, before anything is
looked up. A code that works costs nothing.

### Out of stock, and a refused card

A guest's save that reaches a [posting](/guides/apps/postings/) hears two refusals by name, both
`409`:

| Code | When | `params` |
|---|---|---|
| `PUBLIC_OUT_OF_STOCK` | a ledger of stock refused: there is not enough left | `child`?, `index`?, `path`? (which line of a create with child rows) and `left`? — how many are left, only when the add-on's owner chose to show it and fewer than that are left |
| `PUBLIC_CARD_REFUSED` | a ledger of value refused: a gift card or voucher cannot pay this | `reason: "not-valid"`, always, and nothing else: whether the code is unknown, used up, expired or somebody else's is never said. A code typed where a card's goes that names no card is answered with this same code, not with `PUBLIC_WRITE_REFUSED` |

A refused card counts as a wrong guess of a typed code, on a count of its own: a page that tries
codes is slowed down like any other. While the owner has discounts, cards and packs switched off for
the app, a guest who sends one hears `PUBLIC_WRITE_REFUSED` with `params: { "reason": "add-on-off" }`
and a sentence that says so, the same whatever was typed; a change to an order that has something of
them already hears `add-on-keeps`.

One more is said in words a page may show as they are: an order that would hand an add-on more than
one save from outside may (800 KB, far above any order a person fills in) is `400`
`PUBLIC_WRITE_REFUSED` with `reason: "too-much"` and the message "This is more than can be taken in
one go. Make it smaller, or send it in two parts." (Adminium 0.4.17). A save that waits for rows
before it (`rows-waiting`) is `PUBLIC_SLOT_BUSY`: the same save a moment later goes through.

A change of a row that an add-on has something on, while it cannot be asked, is
`PUBLIC_WRITE_REFUSED` with `params: { "reason": "add-on-holds" }` and the message "This cannot be
changed at the moment. Please try again later, or ask us." Which add-on it is stays with the staff
(Adminium 0.4.17).

Every other reason a ledger has (`one-at-a-time`,
`add-on-unavailable`, a fault of the add-on) reaches a guest as the plain
[refused write](#a-refused-write), with no reason. A dry run answers the same in
`postings[]`: `{ "ledger", "state": "refused", "reason": "out-of-stock" | "not-valid" | "too-much" }`.

## How a desk refusal reaches a guest

A guest's write runs the same checks as a staff write. The public API then answers with its own
code:

| Staff refusal | Public answer |
|---|---|
| `CAPACITY_FULL`, kind `slot` | `409` `PUBLIC_SLOT_FULL`, `{ column }` |
| `CAPACITY_FULL`, kind `parent` | `409` `PUBLIC_SOLD_OUT`, `{ column }` |
| `CAPACITY_FULL`, kind `night` | `409` `PUBLIC_NO_ROOM`, `{ column, night }` |
| `CAPACITY_FULL` for a code's uses | `400` `PUBLIC_WRITE_REFUSED`, `{ column, reason: "used-up" }` |
| `BOOKING_TAKEN` | `409` `PUBLIC_SLOT_FULL` |
| `CAPACITY_BUSY`, `BOOKING_BUSY`, `NUMBER_BUSY`, `WRITE_CONFLICT` | `409` `PUBLIC_SLOT_BUSY` |
| `CAPACITY_TOO_LATE`, `BOOKING_TOO_LATE` | `409` `PUBLIC_TOO_LATE` |
| `STATE_TOO_LATE` | `409` `PUBLIC_TOO_LATE`, `{ at }` |
| `STATE_DATE_PASSED` | `409` `PUBLIC_TOO_LATE`, no params |
| `PAYMENT_IN_FLIGHT` | `400` `PUBLIC_WRITE_REFUSED`, `{ column, reason: "payment-in-flight" }` |
| `WRITE_WINDOW_CLOSED`, or `STATE_MOVE_REFUSED` waiting for a time: before it opens | `409` `PUBLIC_TOO_EARLY`, `{ at, from }` |
| The same, after it closed | `409` `PUBLIC_TOO_LATE`, `{ at }` |
| The same, shut by a linked row or a moment with no value | `400` `PUBLIC_WRITE_REFUSED` |
| `STATE_UNCHANGED` | `400` `PUBLIC_WRITE_REFUSED`, `{ column, reason: "unchanged" }` |
| `BOOKING_CLOSED` | `400` `PUBLIC_WRITE_REFUSED`, `{ column, reason: "closed" }` |
| `DESK_RATING_REFUSED`: a rating of a desk request that is not Solved or Closed, or that has its answer | `400` `PUBLIC_WRITE_REFUSED`, `{ reason: "DESK_RATING_NOT_SOLVED" }` or `{ reason: "DESK_RATING_ANSWERED" }` |
| `VALIDATION_FAILED` with `details.reason` `BOOKING_OUT_OF_HOURS`, `BOOKING_OUT_OF_RANGE`, `BOOKING_NOT_OFFERED`, or a `CAPACITY_*` reason | `400` `PUBLIC_WRITE_REFUSED`, `{ column, reason }` |
| `VALIDATION_FAILED` on a column the entry writes, for a reason a guest is told | `400` `PUBLIC_WRITE_REFUSED`, `{ column, reason }` |
| A project hook's refusal | `400` `PUBLIC_WRITE_REJECTED` |
| Anything else: `STATE_MOVE_REFUSED`, `RECORD_LOCKED`, `DELETE_REFUSED`, `BALANCE_EXCEEDED`, `FOLLOW_TOO_MANY`, `NIGHTLY_RATE_UNREADABLE`, `ONE_ROW_TABLE`, `BINLOG_STATEMENT`, `UNIQUE_VIOLATION`, `FK_VIOLATION`, `CONFLICT` | `400` `PUBLIC_WRITE_REFUSED` |

On a create with child rows, each public answer about a child row adds `child`, `index` and
`path`.

## Staff and API-key write codes

A write through the data routes (`/api/v1/data/:connection/:table…`), a desk screen or a
role-bound key answers with the staff envelope:

| Code | Status | When | details |
|---|---|---|---|
| `VALIDATION_FAILED` | 422 | A value refused, or a request the route does not take. | See [below](#validation_failed) |
| `UNIQUE_VIOLATION` | 409 | A unique rule already holds that value. | `constraint`, `detail`, `columns` |
| `FK_VIOLATION` | 409 | A link to a row that is not there, or a delete of a row others still link to. | `constraint`, `detail` |
| `CAPACITY_FULL` | 409 | A limit has no room for the row. | See [below](#capacity_full) |
| `CAPACITY_BUSY` | 409 | Another write held the limit's lock longer than a write waits (10 seconds). Try again. | none |
| `CAPACITY_TOO_LATE` | 409 | A guest's cancellation inside a slot limit's `cancelHours`. | `column` |
| `NUMBER_BUSY` | 409 | Another write is taking the next number of the same series. Try again. | none |
| `BOOKING_TAKEN` | 409 | Another counted visit of that person overlaps it. | `column` |
| `BOOKING_CLOSED` | 409 | A closure covers the day. | `column` |
| `BOOKING_BUSY` | 409 | Another booking of that day is being written. Try again. | none |
| `BOOKING_TOO_LATE` | 409 | A guest's move or cancellation inside a booking rule's window. | `column` |
| `BALANCE_EXCEEDED` | 409 | A payment or a change that takes a balance kept at zero or above below zero. | `column`, `balance` (what it was) |
| `CONFLICT` | 409 | A write of many rows that must be made one at a time: `details.reason` is `CAPACITY_ONE_AT_A_TIME` (rows that take from a limit) or `BALANCE_ONE_AT_A_TIME` (rows that move a balance). | `reason` |
| `WRITE_CONFLICT` | 409 | Two writers at once, a row that moved between being found and being held, or the database giving this write up (a deadlock, a serialization failure, a lock another writer held longer than a writer waits, a busy SQLite file). Nothing was saved, and the same write a moment later goes through: `retry: true`. With `reason: "OUT_OF_TIME"` and no `retry`, the database cut the write off for running too long. Nothing was saved either, but do not send it again by itself: change fewer rows at once, or try later. An undo answered with this code can be sent again with the same token, while its minute lasts. | `retry: true` or `reason`, and `column` or `table` when known |
| `READ_BUSY` | 503 | A read met a table that is being changed at that moment, and waited as long as a read waits. Read again shortly. | `retry: true` |
| `STATE_MOVE_REFUSED` | 409 | A move the table's [states](/reference/manifest/#states) do not allow now. | See [below](#states) |
| `STATE_UNCHANGED` | 409 | The write names the state a strict row already holds. | `column`, `state`, `at`, `by`, the `show` columns |
| `STATE_TOO_LATE` | 409 | A [late move](/reference/manifest/#late-moves) in mode `refuse`, inside its window. | `column`, `at` |
| `STATE_DATE_PASSED` | 409 | A move made after [its last day](/reference/manifest/#a-moves-last-day): the date its row holds has passed, where the business is. | `column`, `from`, `to`, `date` (the date column), `until` (the day it held) |
| `PAYMENT_IN_FLIGHT` | 409 | A move refused while a payment for the row is [on its way](/reference/manifest/#no-payment-on-its-way): the service is processing it, or Adminium is writing it down. Wait for it to settle. | `column`, `from`, `to` |
| `WRITE_WINDOW_CLOSED` | 409 | A change outside the [window](/reference/manifest/#windows-on-a-moment) its entry opens. | `column`, `bound`, `at`, `rowAt`, `reason` |
| `EXCHANGE_STALE` | 409 | A move that [hands a value over](/reference/manifest/#a-move-that-hands-a-value-over): one of its rows no longer holds what this row says, is in another state or gone, or this row does not say between whom. Nothing was changed. Read the rows again. | `column`, `reason`: `holds`, `state`, `no-row`, `nobody-named`, `same-row`, `same-value` |
| `EXCHANGE_FORBIDDEN` | 403 | The same move, by somebody who may not change one of its rows. | `column`, `reason`: `no-update`, `not-reached` |
| `RECORD_LOCKED` | 409 | A column that can no longer change, or a child row whose parent is not in a state that lets it change. | See [below](#states) |
| `DELETE_REFUSED` | 409 | A row that is numbered, in a state that is never deleted, or locked. Void it instead. | `state`, `numbered` |
| `FOLLOW_TOO_MANY` | 409 | More than 50,000 rows [follow](/reference/manifest/#copies-that-follow) the changed row, or the row whose [total](/reference/manifest/#copies-that-follow-a-total) the change moved, or all rows of a bulk edit together, or more than 10,000 that each take a value of their own. Nothing was changed. Change fewer rows at once. | `table`, `count` or `max` |
| `PRICE_CHANGED` | 409 | The save came to another figure than the price the desk showed (`expect`). Nothing was kept. | `column`, `total` |
| `ROW_CHANGED` | 409 | A column the form loaded (`seen`) holds another value now. Nothing was kept; read the row again. | `column`, `expected`, `retry` |
| `DOCUMENT_IS_ORIGINAL` | 409 | The document is the one original of an issued record, and can't be voided in the register. Cancel the record in its app. | `documentId` |
| `DOCUMENT_NOT_FOR_ROW` | 409 | The app's document kind is only for some rows (its `where`), and this row is not one of them: money given back has no receipt. Nothing was drawn. | `kind` |
| `NIGHTLY_RATE_UNREADABLE` | 409 | A [price by the night](/reference/manifest/#prices-by-the-night) reads a rate rule that cannot be read. Correct the rule. | `table`, `key`, `column` |
| `ONE_ROW_TABLE` | 409 | A create in a table an app keeps to one row (its settings table, or a table its settings are read from) that already holds its row, or a batch of more than one row there. Nothing was kept: change the row that is there. | `table` |
| `BINLOG_STATEMENT` | 409 | A save the MySQL server refuses because it keeps its binary log by statement. Nothing was saved. Set `binlog_format` to `ROW` or `MIXED` on the server ([MySQL](/guides/connect/mysql/)). | `setting`, `value`, `needed` |
| `COLUMN_FORBIDDEN` | 403 | A column the caller's role does not read, reads masked, or may not change. | `table`, `column`, `reason` |
| `TABLE_FORBIDDEN` | 403 | The caller's role lacks the table permission the write needs, on the table or a child table. Also a write no role may make: rows only Adminium writes (`reason: adminium-writes`), a payment taken online, which only a refund changes (`online-payment`), and a column only a payment fills (`payment-column`, with `column`). | `permission`, `reason`, `column` |
| `PAYMENT_REFUND_NOT_ALLOWED` | 403 | A write that makes, or turns into, a row of an app's refund table that sends money back (its `refunds.when`), by someone who may not refund payments (the install's refund right, or the app's own). | `table` |
| `MEMBERSHIP_DOOR_ONLY` | 403 | A write of a member row or a period of an app's memberships that only memberships make: a create or a delete of either, or a change of a column the app's `memberships` word maps (the status, the plan, the days paid through, a period's amount or state). The app's other columns change as usual. | `table`, and `columns` for a change or `action` for a create or a delete |
| `QUIZ_DOOR_ONLY` | 403 | A write of a go at a quiz that only the quiz door makes: a create or a delete of one, or a change of a column the app's `quiz` word names (the score, the moments, the copy's hash, a state of the door's own). Staff move the state only into the word's `staffMoves` (void a go). | `table`, and `columns` for a change or `action` for a create or a delete |
| `QUIZ_HAS_ATTEMPTS` | 409 | A change of a quiz students have taken: its key, "Publish changes", a change of its kind, or a delete of the form. Close it, or make a copy. | `forms`, and `table` for a write of the form |
| `QUIZ_NOT_GRADABLE` | 409 | Points for a go that is not handed in (open, or void), or that was drawn no copy. | `state` |

A bulk edit or delete adds the row's `id` to a state refusal's details. The rest of this section
takes the codes with the most to say.

### A refused price

`409 ADJUST_REFUSED` — a save moved an order's price and something about it does not stand. From
Adminium 0.3.19. `details.reason` says what, `details.column` the field it is about:

| `reason` | Means | Also in `details` |
|---|---|---|
| `unknown`, `expired`, `inactive`, `void`, `not-yet`, `used-up`, `over-limit` | The typed code does not stand, and why. | — |
| `needs-minimum` | The code needs a larger order. | `amount` |
| `not-for-these-items` | The code is for nothing on the order. | — |
| `needs-customer` | The code is kept for one use each: name the customer first. | — |
| `over-ceiling` | A reduction by hand is more than its giver may take off. | `max` |
| `not-allowed` | Somebody else's reduction, or a refund that already stands, is not this writer's to change. | — |
| `frozen` | The order's price stands. | — |
| `refund-over` | More returned than was bought, or nothing left to give back. | `max` |

On the public API a typed code is refused as [`PUBLIC_WRITE_REFUSED`](#a-refused-write) on its
field, with one of four reasons — `unknown`, `needs-minimum` (with `amount`), `not-for-these-items`,
`needs-sign-in` — and only `unknown` counts as a wrong guess. Every other reason above leaves as
`unknown`: a reply never says a code ran out, ended, or exists for somebody else.

### A refused design

`409 CHECK_REFUSED` — an order line's design may not be ordered as it is: the add-on that keeps
designs refused it, or its features are not the ones the line pays for (see
[A design an add-on checks](/reference/manifest/#a-design-an-add-on-checks)). From Adminium
0.3.43. `details.column` is the line's design link, `details.reason` says what:

| `reason` | Means | Also in `details` |
|---|---|---|
| `too-long`, `required-empty`, `font-not-allowed`, `size-out-of-range`, `colour-not-allowed`, `choice-not-allowed`, `part-locked`, `file-missing`, `file-kind`, `design-unknown`, `format-unknown` | The add-on's reason the design does not stand. | `part`; `refusals` when it gave more than one |
| `feature-not-paid`, `feature-not-used`, `feature-paid-twice` | The design uses a priced feature the line does not pay for, the line pays for one the design does not use, or pays for one twice. | `feature` |
| `design-too-large` | The design's reads come to more than 400 rows. | — |
| `check-unavailable` | The add-on cannot be asked: switched off, being updated, or its code not loaded. | — |
| `check-failed` | The add-on's code threw, ran past its time, or did not answer the question. | — |

On the public API the line is refused as [`PUBLIC_WRITE_REFUSED`](#a-refused-write), with the row,
the column the guest typed the design's code into, and the same `reason`, `part` and `feature`.

### VALIDATION_FAILED

`details.fields` names each refused column with its `code`: `required`, `too-long`, `too-short`,
`too-small`, `too-large` (with `n`, the bound), `format`, `invalid`, `invalid-character`,
`out-of-range`, `refused-range` (with `words`, what the app says of it, by language), `not-allowed`, `unknown`, `used-up`, `plain-text` (a column held to
[plain text](/reference/manifest/#column-rules) was given an address or too many digits) and
`not-found` (a [link into an add-on's table](/reference/manifest/#column-rules) names no row there).

- **A time of day a moment reads.** A column a [moment](/reference/manifest/#moments) reads its
  time of day from (`time: { column }`) is held to `HH:MM`. Anything else is `format`, since it
  would otherwise read as no moment at all. A column of weekdays a price by the night reads
  (`fri,sat`) is held to its form the same way.
- **A price check and a retry key.** `fields.expect` is `not-allowed` when the table names no
  figure to check, the column holds no number, or the save cannot carry one (a repeat, a table a
  hook runs for, a change that sends link fields). `fields.clientKey` is `not-allowed` when the
  table keeps no retry key or the save cannot carry one, and `format` when the key is not 22 to 64 letters, digits, `-` or `_`.
- **A state the writer saw.** `fields.from` is `not-allowed` when the table keeps no states.
- **Dates that only move later.** `details.reason` `ONLY_LATER`, with `out-of-range` on the column.
- **A place the venue does not offer.** `details.reason` is `CAPACITY_OUT_OF_RANGE`,
  `CAPACITY_OUT_OF_HOURS`, `CAPACITY_CLOSED`, `CAPACITY_PAUSED`, `CAPACITY_NOT_ON_SALE` or
  `CAPACITY_TOO_MANY`, with the column in `fields` and the refused row in `row`. The original
  single slot rule gives no reason. A booking rule gives `BOOKING_OUT_OF_HOURS`,
  `BOOKING_OUT_OF_RANGE` or `BOOKING_NOT_OFFERED`
  (see [booking rules](/guides/apps/booking-rules/#what-a-writer-is-told)).
- **A create with child rows.** A refusal of a child row adds `relation`, `row`, and `under` for
  a row two levels down.

### UNIQUE_VIOLATION

`details.columns` lists the columns the broken unique rule keeps unique together, so a form can
mark each; it is left out when the rule is not the table's own. `constraint` is the database's
name for the rule, or `null`. On the data routes `detail` is always `null`: Postgres's own sentence
spells out the other row's values, masked and hidden columns included.

### CAPACITY_FULL

```json
{ "column": "room_type_id", "rule": 0, "kind": "night", "row": 0, "pool": { "key": "2", "at": "2026-12-24" }, "left": 0 }
```

| Key | What it says |
|---|---|
| `column` | The column the row takes by: the slot's time, the line's link, the stay's room type. |
| `rule` | Which of the table's [capacity](/reference/manifest/#capacity) rules, from 0. |
| `kind` | `slot`, `parent` or `night`. |
| `row` | The refused row's place among the rows the write handed the guard. |
| `pool` | `key`: the slot's instant, the parent row's key, or the night pool's key. `at`: the venue day or the night counted. |
| `left` | What the pool had left besides this write's rows, when it has a size. |
| `fields` | For a limit on a code's uses: `{ "<typed column>": { "code": "used-up" } }`. |

The original single slot rule answers `{ column }` alone.

### States

`STATE_MOVE_REFUSED` names the state column and the move, `{ column, from, to }`, and adds why:

| Also in details | Why |
|---|---|
| none | The table allows no move from `from` to `to`. |
| `roles` | Only those roles may make this move. |
| `named` | A stale `from`: the writer said the row was in `named`, and it has moved on to `from` since. Look again. |
| `undo: true` | A move marked `undo` is made only by a change that sends `from`, the state it takes the row back from. See [undo of a move](/reference/manifest/#undo-of-a-move). |
| `clears` | A move marked `undo` empties this column (`clears` on the move), and the change sent a value for it. Send it empty, or leave it out. |
| `requires`, `min` | The move needs at least `min` rows of the child table `requires`. |
| `requires` | The move [waits for](/reference/manifest/#conditions-a-move-waits-for) something: a column name (`requires: "paid"`), `linked` with `via` (and `column` for a condition on the linked row), `setting`, or `time` with `bound` (`after` or `before`) and `at`. A time with no value gives `reason: "no-moment"`; a link the database no longer has gives `unresolved: true`. |
| `create: true` | A new row: `from` is `null`, and `to` is the state it would start in. A new row that names another state than the first has `from: null` without `create`. See [conditions on a new row](/reference/manifest/#conditions-on-a-new-row). |
| `effect: "new"` | A change of a link whose [effect](/reference/manifest/#effects) moves the row it now points at, when that row is already in the state (`from` and `to` are that state, `column` is the link). |

Two shapes carry no `from`. A move whose effect would move a row of a table that cannot be moved
that way (it keeps a limit or a parent, its own move waits for another row, or a hook watches it)
gives `{ column, to, effect }`, `effect` naming that table, and `hooked: true` for a hook. A hook
that judged the row as it was, on a row that has moved on since, gives `{ expected, retry: true }`.

`RECORD_LOCKED` details:

| Details | Why |
|---|---|
| `{ column, state }` | The row is in a locked state and this column can no longer change. |
| `{ column, linkedFrom }` | A row of `linkedFrom` links to this one and keeps this column as it is. |
| `{ table, parent, state }` | The parent is in a locked state. |
| `{ table, parent, state, parentIn, on }` | The parent is not in one of `parentIn`. `on` is `create` for a row joining the parent, `change` for one staying with it or leaving. |
| `{ column, unresolved: true }`, with `table` on a new link | A link the table's rules follow is no longer in the database, so the row it points at cannot be kept or moved. |
| `{ column }` | The change moves another row too, and this kind of write cannot make that move. |

`STATE_UNCHANGED` repeats when and by whom the strict row got to its state (`at`, `by`, read from
its stamps) and the columns its `strict.show` names, so a scanner can say "already let in at 19:42
by Door 2".

### A ledger's refusal

`409 POSTING_REFUSED`: a save reached a [posting](/guides/apps/postings/) and the add-on's ledger,
or Adminium on its behalf, said no. Nothing was saved. `details.reason` says why:

| `reason` | Said by | Also in `details` |
|---|---|---|
| `out-of-stock`, `expired`, `needs-batch`, `blocked` (Adminium 0.4.25: set apart, not to be used), `number-known`, `number-unknown`, `not-ours` (Adminium 0.4.33: a piece's number that is in stock already or is not, goods of somebody else) | the add-on, on a ledger of stock | `ledger`, `posting`, `line`?, `path`?, `left`?, `item`? |
| `not-valid`, `inactive`, `void`, `empty`, `used-up`, `over-limit`, `needs-customer`, `refund-over`, `not-allowed` | the add-on, on a ledger of value | the same |
| `out-of-stock`, `over-limit` | the ledger's own cap or limit, when the add-on let the save through | `phase: "reverse"` when it was a give-back that would go below zero |
| `too-many-tries` | Adminium, before the add-on is asked: too many wrong proofs of who somebody is, for that person or by that user | `ledger`, `posting`, `retryAfterSeconds` |
| `mapped-changed` | a column the open round read was changed | `posting`, `column` |
| `receipt-open` | a row with an open round was deleted, or a rule rows hold under was changed or removed | `posting`, `rows`? |
| `one-at-a-time` | a bulk edit, an undo, a form's child rows, a batch or an effect would have posted | `posting`?, `effect`? |
| `add-on-unavailable` | the add-on cannot be asked now, or the rule names something it does not have | `ledger`?, `posting`? |
| `add-on-off` | the add-on lowers prices and its owner switched it off for the app: this would put something new of it on the row | `column`?, `ledger`?, `posting`?, `line`?, `path`? |
| `add-on-keeps` | the same, and the row has something of the add-on already that this change would need worked out again | `column`?, `posting`? |
| `add-on-holds` | the add-on cannot be asked now and has something of its own on this row, which the change would have to move ([more](/guides/apps/postings/#a-row-changed-meanwhile), Adminium 0.4.17) | `ledger`, `posting`, `addOn`, `name`: the add-on's name, `cause`: `off`, `away` or `unread` |
| `card-pays-card` | a line of the same order forbids it | `posting` |
| `rows-waiting` | a save that needs everything before it worked out first (a stock count, [`settledFirst`](/reference/manifest/#ledgers)) came while rows saved without the add-on's answer still wait. Try again in a moment; **Studio → Add-ons** shows what waits (Adminium 0.4.17) | `ledger`, `posting`, `waiting`: how many |
| `too-much` | a save by a guest, a customer or a public key would hand an add-on's code more than 800 KB (640 before Adminium 0.4.29): refused before the code runs (Adminium 0.4.17) | `ledger`?, `posting`? |
| `planner-failed`, `too-large`, `hooked`, `guarded` | a fault of the add-on's code or of the setup | `table`? — the cause is in the audit row `ledger.refused`, never in the reply |

`line` is the line's place among the lines handed over, and `path` its place in a create with
child rows. `left` (how much is left) and `item` (of what) are read from the add-on's own rows:
they are in the reply only for a caller who may read every table the action reads. A dry run
answers the same reasons in `postings[]` with `200`, and fails only for what is not a ledger's
refusal.

### What a read limit leaves out

A role that reads a table [only in part](/reference/manifest/#roles) gets the same codes, with
every value read from a column it may not read left out of `details`: a strict row's `at`, `by`
and `show` columns, a full pool's `pool`, `left` and `at`, the moment a window or a move waits
for, a parent's `state`, a `balance`. The code, the column's name and where it happened stay, so
a form still marks the right field. Naming such a column in a filter, a sort or a price check is
`403` `COLUMN_FORBIDDEN` with `reason: "read-limit"`; a masked column gives no reason; a column a
role may not change gives `reason: "update-limit"` and `writable`.

### Switched off by the server's operator

An instance run in [trial mode or the hosted profile](/self-hosting/for-other-people/#what-it-switches-off-and-why)
refuses what its operator switched off, on any route. The two `…_BY_OPERATOR` codes can also come
from an operator's variable on any server (`ADMINIUM_LOCAL_DATABASES=off`, `ADMINIUM_AI_OPERATOR_ONLY=on`):

| Code | Status | When | details |
|---|---|---|---|
| `OFF_BY_OPERATOR` | 403 | An action the profile switches off: a database host not on the operator's list, a storage destination, a webhook step, uploading an add-on or an app, the Designer's uploads and code of one's own, **Start with an app**, a pay page or payment webhook, a domain the operator did not list, a write after a trial's end, an insert into a database past its size cap… | `question` (what is off, such as `webhooks`, `packageUploads`, `payPages`, `mappedDomains` or `dataOverCap`), `reason` (`trial-mode`, `hosted-mode`, `trial-ended`, `size-cap`, `operator-ai-only`, `operator-ai-scope`, or `not-allowed` for an operator's variable outside the profiles); a refused domain list also names the `hosts` or `origins` it refused |
| `SET_BY_OPERATOR` | 409 | A change to a setting the operator decides: the address in email links, the mail server in a trial, telemetry, the update check, an AI address, **Allow databases on this server**. Sending the value it is held to is no change and passes. | `setting`, `reason` (as above, or `not-allowed` for an operator's variable outside the profiles) |

Every refusal an operator's switch causes is this one `OFF_BY_OPERATOR`: there is no other code
for it. The `question` names what was refused:

| `question` | What it refuses | `reason` |
|---|---|---|
| `sqliteSources` | A SQLite file as a source, and making one | `trial-mode`, `hosted-mode` |
| `unlistedDatabaseHosts` | A database host not on `ADMINIUM_DATABASE_HOSTS` | `trial-mode`, `hosted-mode` |
| `anyDatabaseLogin` | On one of the operator's hosts, a login other than `ADMINIUM_SOURCE_URL`'s user and database | `trial-mode`, `hosted-mode` |
| `extraSourceConnections` | A trial's fourth source connection | `size-cap` |
| `metaStoreRoutes` | Moving or adopting the meta store (`/meta/relocate`, `/setup/probe`, `/setup/adopt`) | `trial-mode`, `hosted-mode` |
| `storageDestinations` | Adding, testing or picking a storage destination other than local | `trial-mode`, `hosted-mode` |
| `storageOverCap` | Uploads, the Designer's writes and exports (never Export everything) past a trial's data folder limit | `size-cap` |
| `dataOverCap` | Inserts, updates and schema changes that add, on a database past a trial's size limit, or before it was first measured | `size-cap` |
| `writes` | Any write after a trial's end date | `trial-ended` |
| `webhooks` | Saving or running an automation's webhook step (and a Slack message, which is one) | `trial-mode` |
| `paymentProviders` | Connecting a payment service | `trial-mode` |
| `marketingCampaigns` | Sending a marketing campaign | `trial-mode` |
| `liftMailHold` | Taking today's bounce or spam report off the do-not-email list | `trial-mode` |
| `fileScanner` | Setting up or testing a malware scanner for the files people send | `trial-mode` |
| `aiBaseUrl` | An AI address of the person's own, typed, tested or saved | `trial-mode`, `operator-ai-only` |
| `customAiProviders` | The OpenAI-compatible and Ollama providers, and Adminium's managed AI | `trial-mode`, `operator-ai-only` |
| `customerScreensOnOperatorAi` | A customer side, Start with an app or pictures on an app with public screens, in a session on the AI that comes with the installation | `operator-ai-scope` |
| `packageUploads` | Uploading an add-on or an app (`/add-ons/upload`, `/apps/upload`, `/apps/upload-workspace`), unless the operator checks every upload (`ADMINIUM_PACKAGE_REVIEW=operator`) | `trial-mode`, `hosted-mode` |
| `designerUploads` | An HTML site zip, a style of one's own, a hand save from the Code tab | `trial-mode`, `hosted-mode` |
| `ownBuilds` | **Start with an app**, an app's own build command, the phone app's build | `trial-mode`, `hosted-mode` |
| `designerCode`, `requestPackage` | The Designer writing server code or tests, or adding an npm package: refused inside its turn with fixed words | `trial-mode`, `hosted-mode` |
| `payPages`, `paymentWebhooks` | A pay page, and a payment service's webhook, however the address is spelt | `trial-mode` |
| `mappedDomains` | A domain the operator did not list, mapped to an app's side or framing a form (`details.hosts` or `details.origins`) | `trial-mode`, `hosted-mode`, `not-allowed` |

The other questions the operator's profile answers are not refused with this code:
`localDatabases`, `updateCheck`, `telemetry`, `ownSmtp` and `publicOriginSetting` are settings
(`409` `SET_BY_OPERATOR`); `unlimitedConnectionTests` is the installation's connection-test
budget (`429` `RATE_LIMITED` with `details.scope: "instance"`, `limit` and `retryAfterSeconds`);
`anyHost` is the `421` a request for another host name gets; `publicPages` is the `404` every
public page answers once a trial has ended; `privateNetwork` is
[`ADMINIUM_NETWORK_POLICY=strict`](/self-hosting/env-vars/#adminium_network_policy);
`addOnHttp`, `geoServers`, `designerNetwork`, `userMail`, `searchIndexing` and `projectDotEnv`
switch a feature off without a request to refuse.

The dashboard shows each of these choices disabled with the operator's reason before anybody
tries.

### Uploads the operator checks

With [`ADMINIUM_PACKAGE_REVIEW=operator`](/self-hosting/env-vars/#adminium_package_review), a
package uploaded by hand is held until the server's operator has checked its bytes
([how it works](/self-hosting/for-other-people/#uploads-the-operator-checks)):

| Code | Status | When | details |
|---|---|---|---|
| `SERVER_CODE_NOT_ALLOWED` | 403 | Under trial mode or the hosted profile, an uploaded package with a part that would run on the server: a provider's server half, an event's server half, or code that decides inside a save. Refused once its manifest is read; nothing is kept | `question` (`serverCodeUploads`), `reason` (`trial-mode`, `hosted-mode`), `parts` (each `provider:<contract>`, `decides:<contract>` or `event:<name>`) |
| `UPLOAD_LIMIT_REACHED` | 429 | The installation's uploads of the last 24 hours are used (`ADMINIUM_PACKAGE_UPLOADS_PER_DAY`, 10 by default) | `limit`, `retryAfter` (seconds) |
| `PACKAGE_UNDER_REVIEW` | 409 | Installing or updating to a version the operator has not passed yet, or has refused. The version that is installed stays live | `kind` (`add-on`, `app`), `key`, `version`, `state` (`pending`, `refused`, `unreviewed`), `reason` (the operator's words on a refusal, or null) |

An upload of other bytes under a version that is installed is `409` `CONFLICT` with
`details.reason: "VERSION_INSTALLED"`: give the new package a new version, so the installed one
stays live while it is checked.

## Codes met outside a request

### An email that is not sent

An email is never sent without its list. When the table or link an [email that lists
rows](/reference/manifest/#emails-that-list-rows) reads is gone (after a rename, say), the outbox
row is marked `failed` with the sentence "Not sent: the email lists rows from a table or link that
is not there" in its error column. This is text on the row, not an HTTP code. An empty list still
sends. The other sentences are in [app emails](/guides/apps/emails/#sending).

### An app's install check

`POST /apps/plan` lists what stops an install in `problems`, each with a `code`, `table` and
`column`. An install that meets one is refused `422` `VALIDATION_FAILED` with
`details.reason: "PLAN_REFUSED"` and the same `problems`.

| Code | Meaning |
|---|---|
| `LINK_ORPHANS` | A foreign key the update adds to a column that was there as a plain value, which rows already in the table break: they name a row that does not exist. Point them at one that does, or empty them, then check again. |
| `TOTAL_ON_EMPTY` | A total the update brings goes by a column (`where`, `capUnless`) in which rows already there have no value, so they would drop out of it unseen. Give those rows a value, or let the app give the column a fixed default. |
| `UNIQUE_DUPLICATES` | A unique rule the install adds, which rows already in the table break. Make them differ, then check again. |
| `UNIQUE_KEY_TOO_LONG` | On MySQL, a unique column or set of columns wider than MySQL can index (3072 bytes together, 768 characters for one text column). Make the text columns shorter. |
| `SAVED_FROM_HERE` | The file was saved with Save as app from this very database. Its tables and pages are here already, and installing it would run every rule twice. Install it on another database. |
| `EXISTING_TABLE_UNUSABLE` | With "use the existing tables" (`existing: "use"`), a table that is here cannot be used as it is: using it would change it, or it is missing what the app needs. Nothing is ever renamed or changed. Rename the table here, or save the app again without it. |
| `ONE_VERSION_PER_APP` | Another database runs another version of this app. Every copy of an app runs one version: update the copies first, then install this one. |
| `PAGE_SLUG_TAKEN` | One of the app's page addresses belongs to another installed app's page on this database. Uninstall that app, or install on another database. |
| `PAGE_SLUG_UNANSWERED` | A page that is not an app's already has one of the app's addresses, and no choice was sent for it in `pages`. A self-made app's install waits for the choice; a released app's page is left out with a warning instead. |
| `PAGE_SLUG_ANSWER_INVALID` | The choice cannot be carried out: a page someone edited cannot be replaced, or the new address for the page here is not lower-case words joined by `-`, or another page has it. |
| `TABLE_NAME_REFUSED` | A table's real `name` or `schema` cannot be made here: a schema on MySQL or SQLite, the schema Adminium keeps its own tables in, or a name the database takes for another table's, because it does not tell upper and lower case apart. |
| `REQUIRED_APP_MISSING` | The app needs another app (`apps.requires`) installed on this database, and it is not. Install that app here first. |
| `REQUIRED_APP_PUBLISHER` | An app with the required key is here, but from another publisher, so it is not that app. |
| `REQUIRED_APP_VERSION` | The required app is here at a version outside the range the file asks for. Update it first. |
| `REQUIRED_APP_TABLE` | The file uses a table of the required app that the required app does not keep on this database. |

### An app's public access warnings

The same check lists, in `publicAccess.warnings`, what would stop the app's public access working
though the install goes ahead. Each has a `code` and an English `message`; Admin words them itself.

| Code | Meaning |
|---|---|
| `PUBLIC_API_OFF` | The public API is switched off, so the app's endpoints answer nothing until it is on. |
| `ORIGIN_SELF_MISSING` | The allowed origins do not include `self`, so the app's own pages on this server cannot call them. |
| `NO_TIME_ZONE` | The database has no time zone, which the public API needs for dates and times. |
| `NO_CURRENCY` | The database has no currency, so the app's money shows in US dollars. |
| `NO_EMAIL` | Email is not set up, so guests are not sent a confirmation. |
| `NO_EMAIL_SIGN_IN` | Email is not set up, so nobody can be sent a sign-in link. |
| `NO_PUBLIC_ADDRESS` | The app has no public address a sign-in link could point at. |
| `NO_EMAIL_CONFIRM` | A tick of the app waits for a click in an e-mail ([`consent.confirm`](/reference/manifest/#a-tick-confirmed-by-e-mail-double-opt-in)), and this server cannot send that e-mail yet: no mail server, or the page its link opens could not open (no public address, one that is not `https` or not reachable from the internet, network features off, the desktop app). `reason` says which (`no-mail-server`, `not-set`, `not-https`, `this-computer`, `private-network`, `dot-local`, `network-off`, `desktop`). Nobody is signed up until it can. |

### Uploading, installing and updating an app

The app routes (`/api/v1/apps/upload`, `/apps/plan`, `/apps/install`, `/apps/:key/update`) answer
these refusals with the staff envelope. A refusal said in `details.reason` comes with the code
`VALIDATION_FAILED`, `CONFLICT` or `FORBIDDEN` around it. Nothing is written.

| Status | Code | When |
|---|---|---|
| `422` | `VALIDATION_FAILED`, `details.reason: "VERSION_OLDER"` | The file is older than the version a database here runs. `details.installed` lists each database and its version. Upload the newer file, or nothing. |
| `422` | `VALIDATION_FAILED`, `details.reason: "LINEAGE_DIFFERS"` | A self-made app saved somewhere else under a key this server already has. The key names one app across the whole server, so this is refused for every database. `details.connectionName` says where the other one is. Save it again with another key. |
| `422` | `VALIDATION_FAILED`, `details.reason: "IS_WORKSPACE_FILE"` | The file sent to `/apps/upload` is a workspace file. Send it to `/apps/upload-workspace`. |
| `422` | `VALIDATION_FAILED`, `details.reason: "PAGE_SLUG_UNANSWERED"` | An install sent no choice for a page whose address is taken (see above). `details.page` names it. |
| `409` | `CONFLICT`, `details.reason: "ONE_VERSION_PER_APP"` | Another database runs another version of the app (see above). `details.installed` and `details.connectionId` say which. |
| `409` | `CONFLICT`, `details.reason: "BARE_ADDRESS_TAKEN"` | The install asked for the app's plain addresses (`bareAddress: true`), and another copy of the app has them. Install this one under its own addresses. |
| `409` | `APP_UPDATE_INCOMPLETE` | An update stopped after its version moved. `details.stage` says where it stopped, with `from`, `to` and `cause`. Nothing was undone and the earlier pages are still there: send the same update again to finish it. `GET /apps` shows it on the copy as `unfinishedUpdate`. |
| `409` | `SCHEMA_DRIFT` | The install's check no longer matches: a table, or an add-on the app works with, changed since it was made. `details.changed` is `"database"` or `"add-ons"` (from 0.3.52), with `expected` and `actual`. Check again, then install from the new check. |
| `422` | `VALIDATION_FAILED`, `details.reason: "ROLE_GRANTS_ADDED"` | An update whose roles are given what the running version's were not: finding and erasing people's data (`privacy:@:people`), or an add-on's settings. `details.privacyGrants` and `details.addOnGrants` list them. Check the update and send it again with `"roleGrants": true`, or keep the running version. From 0.3.47. |
| `422` | `VALIDATION_FAILED`, `details.reason: "PUBLIC_WIDER"` | An update (of an app, of an add-on, or an app's install or update that brings an add-on along) that would let visitors see or do more through a public endpoint a key already uses. `details.publicWider` lists each endpoint with the columns and methods it adds, the columns visitors could newly fill (`writes`, from 0.4.17), whether a filter or a limit was loosened (`rows`), and everything else that would be wider, a change at a time (`changes`, from 0.4.17): its `kind`, the `word` of the entry that changed, and the `columns` and `values` it is about. A word this server has no rule for is listed as `other`. Check the update and send it again with `"publicWider": true`, or keep the running version. Only someone who may manage API keys may allow it (otherwise `403`). |
| `422` | `VALIDATION_FAILED`, `details.reason: "ROLE_TABLES_WIDER"` | An update whose roles may do more with an add-on's tables than the running version's could. `details.roleTables` lists each role, table and what is new. Check the update and send it again with `"roleTables": true`, or keep the running version. |
| `422` | `VALIDATION_FAILED`, `details.reason: "TABLES_CLOSED"` | An update of an add-on (or an app's install or update that brings one along) that keeps a table from roles in use that reach it today, or opens one to them (`opens`); or that does so with the history of its rows (the one action `history`). `details.tablesClosed` lists each table with the roles, what each loses or gains, and how many people and API keys hold it. Look at the list and send the update again with its `details.tablesClosedMark` as `tablesClosed`, or keep the running version. A mark is good for the list it came with: another version, or a role given to somebody since, is asked about anew. From 0.4.17. |
| `409` | `APP_REQUIRED_BY` | An uninstall of an app another app on the same database needs (`apps.requires`). `details.apps` names them. Uninstall those first. |
| `403` | `FORBIDDEN`, `details.reason: "INSTANCE_PERMISSION"` | `instance: true` was sent to apply the file's look and words by someone who may not manage server settings. Send it without, or ask someone who can. |
| `403` | `FORBIDDEN`, `details.reason: "SAVED_PART_PERMISSION"` | The file brings report documents, invoice layouts, scheduled reports or payments, and the installer lacks the right to make them here. `details.permission` names it. |

### An app on several databases

| Status | Code | When |
|---|---|---|
| `409` | `APP_INSTALL_AMBIGUOUS` | The app is installed on more than one database and the request did not say which copy. `details.installs` lists each copy you can open: its `installId`, `connectionId`, `connectionName` and `slug`; `details.installedOn` counts every copy, yours or not, and the message says how many of them are yours. Send `X-Adminium-Install`, `?connectionId=`, or the `key~slug` address. The public API never answers this. |
| `410` | `APP_ADDRESS_RETIRED` | The app's plain address belonged to a copy that was uninstalled. Signed in, `details.installs` lists the copies you can open; a browser gets a page with a link to each. Signed out, or with no copy you can open, it names none: "This address moved; sign in to see where." |
| `409` | `CONNECTION_HAS_INSTALLS` | A database connection cannot be deleted while an app is installed on it: "Remove Invoices & Receipts from kiln first." Uninstall the app from it first. |
| `409` | `MEMBERSHIPS_LIVE` | An app cannot be uninstalled while any of its memberships lives: end them first. `details.live` says how many. |
| `409` | `CONFLICT`, `details.reason: "INSTALL_OWNS_DATABASE"` | The app's own staff screens, or a later copy's, were given the database another copy of the app is installed on. That copy reads it already. In `PUT /surfaces/instances` the same refusal is a `422` issue with code `INSTALL_OWNS_DATABASE`. |
| `409` | `CONFLICT`, `details.reason: "INSTANCE_IS_AN_INSTALL"` | An extra instance asked to be adopted as a copy (`/apps/:key/instances/:slug/adopt`) is one already. |

### Customer surfaces

`PUT /surfaces/{appKey}/customer-surfaces` saves an install's customer surfaces whole and answers
`422` `VALIDATION_FAILED` with `details.issues`, each with one of these codes:

| Issue code | When |
|---|---|
| `main_surface_required` | The list leaves out surface one (`main`). It is always there. |
| `SURFACE_IN_USE` | A surface left out still has a domain. Move or remove its domains first. |
| `invalid_surface_id` | An id that is not a letter, then lower-case letters, digits and single hyphens (at most 32). |
| `duplicate_surface` | The same id twice. |
| `surface_name_required` | A surface other than `main` with no name. |
| `unknown_skin` | A skin package that is not attached to this install. |
| `too_many_surfaces` | More than eight surfaces on one install. |
| `soon_and_closed` | A surface sent both closed (`open: false`) and coming soon (`soon`). It is one or the other. |
| `soon_message_too_long` | A coming-soon message longer than 280 characters. |
| `soon_day_invalid` | A coming-soon opening day that is not a day written `YYYY-MM-DD`. |

`PUT /surfaces/domains` adds three issue codes for a domain's surface: `unknown_customer_surface`
(the install has no such surface), `surface_on_staff` (a staff side has no surfaces and no
primary) and `two_primaries` (two hosts marked primary for one surface).

| Status | Code | When |
|---|---|---|
| `404` | `NOT_FOUND` | The app is not installed under that address, or has no such surface, or the member is not on that surface's list. |
| `503` | `SURFACE_INVITES_UNAVAILABLE` | This server cannot key an invited address (no secret configured for it). |
| `403` | `FORBIDDEN`, `details.reason: "NO_STAFF_ACCESS"` | `POST /surfaces/{appKey}/customer-surfaces/{surface}/preview` by someone not signed in here, or who does not hold the app's staff access (`app:<address>:staff`). |
| `409` | `SURFACE_NOT_COMING_SOON` | A preview asked of a surface that is live or closed: open it as any visitor would. |
| `409` | `SURFACE_HAS_NO_ADDRESS` | A preview asked of a surface other than `main` that has no domain yet. |

An invite answers `200` with `mail`: `sent`; `held` (three invitations to that address in fifteen
minutes, or ten in a day: it is on the list, no e-mail went); `no-key` (the app's public access is
not allowed); `no-sign-in` (the app does not sign customers in by e-mail); `no-address` (the
surface has no domain, and for surface one no public address is set); or `no-mail` (e-mail is not
set up).

### The app's page

| Status | Code | When |
|---|---|---|
| `409` | `AFTER_INSTALL_NOT_DONE` | **Hide** on the After you install list while something on it is still to do. `details.open` counts them. |
| `403` | `FORBIDDEN`, `details.reason: "AFTER_INSTALL_RIGHT"` | Ticking an after-install item by someone without the right the item needs (managing automations, settings, reports, roles or payments). `details.right` names it. |

### Saving an app

`POST /api/v1/apps/save` (and the CLI's `adminium app save`) refuses a save before any file is made.
`POST /apps/save/plan` reports the same things without refusing.

| Status | Code | When |
|---|---|---|
| `409` | `CONFLICT`, `details.reason: "SNAPSHOT_MISSING"` | The database has not been read yet. Refresh its schema, then save. |
| `409` | `CONFLICT`, `details.reason: "APP_KEY_SAVED_ELSEWHERE"` | The key was saved from another database on this server. Give this app another key. |
| `409` | `CONFLICT`, `details.reason: "APP_VERSION_SAVED"` | That version of the app was saved before. A saved version is never saved again. |
| `409` | `CONFLICT`, `details.reason: "APP_VERSION_OLDER"` | The version is not above the last one saved. |
| `409` | `CONFLICT`, `details.reason: "SAVE_ROWS_NOT_YOURS"` | Rows of a table were asked for by someone who may not read and export it, or who reads only part of it. |
| `409` | `CONFLICT`, `details.reason: "SAVE_INSTANCE_NOT_YOURS"` | The server's look and words were asked for by someone who may not manage settings. |
| `409` | `CONFLICT`, `details.reason: "SAVE_FILES_NOT_YOURS"` | The app carries files of the Files library, and the saver may not manage everyone's files. |
| `409` | `CONFLICT`, `details.reason: "SAVE_NEEDS_ANSWERS"` | Items in Check still need an answer. Answer them in `answers`, then save. |
| `409` | `CONFLICT`, `details.reason: "SAVE_REFUSED"` | The file would not pass its own checks (a secret, an id of this server, a file that would not install). The message lists each problem. |

### Packing a project app, and making one editable

`POST /api/v1/project/apps/:key/pack` (Download) and `POST /api/v1/apps/:key/editable` (Make it
editable here) answer with `details.reason`:

| Status | `details.reason` | When |
|---|---|---|
| `404` (pack), `422` (editable) | `NO_PROJECT` | This server runs no project folder. |
| `404` | `NOT_A_PROJECT_APP` | There is no `apps/<key>/` folder for that key. |
| `404` | `NOT_PACKED` | That version was not packed here: download it first. |
| `422` | `CATALOG_SIDES` | The folder's app is published by someone else: only an app made here is packed. |
| `422` | `VERSION_BELOW` | The version asked for is lower than the folder's manifest. `details.manifestVersion` says it. |
| `422` | `PACK_CHECK_FAILED` | The app does not pass `adminium app check`. `details.problems` lists why. |
| `422` | `PACK_BUILD_FAILED` | Its screens could not be built (for example, the project has no `esbuild`). |
| `422` | `PACK_TOO_LARGE` | The package would be over 32 MB. `details.bytes` and `details.limit` say by how much. |
| `422` | `NO_SOURCE` | The installed file carries no source, so there is nothing to make editable. |
| `422` | `FOLDER_EXISTS` | `apps/<key>/` already exists. Rename or remove that folder first. |
| `422` | `SEVERAL_INSTALLS` | The app is installed on several databases, and a folder app runs once per server. Remove the other copies first. |
| `422` | `FROM_FOLDER` | The app already comes from the project folder. |

Once an app is editable here, an upload of its key is refused with `details.reason: "KEY_IN_PROJECT"`.

### Your own copy of an app

`POST /api/v1/apps/:key/fork` and `POST /api/v1/apps/:key/fork/customer-build` (from 0.3.83, see
[Your own copy of an app](/guides/your-own-copy/)) refuse before anything is written. `GET /apps/:key/fork`
says the same reasons in `offer.app.reason` and `offer.customer.reason`.

| Status | Code | When |
|---|---|---|
| `403` | `OFF_BY_OPERATOR`, `details.question: "ownBuilds"` | Trial mode, the hosted profile, or an operator who switched own builds off. The build upload also asks `packageUploads`. |
| `403` | `FORBIDDEN`, `details.reason: "FORK_SUPER_ADMIN"` | Only a Super Admin makes an own copy or uploads its build. |
| `409` | `CONFLICT`, `details.reason: "FORK_SEVERAL_INSTALLS"` | The app is installed on more than one database (`details.installs`). An own copy runs on one: remove the others first. |
| `422` | `VALIDATION_FAILED`, `details.reason: "FORK_OWN_APP"` | The app is yours already: it runs from the project folder, or you made it. |
| `422` | `VALIDATION_FAILED`, `details.reason: "FORK_NO_CUSTOMER_SIDE"` | A copy of the customer screens of an app that has none. |
| `409` | `CONFLICT`, `details.reason: "FORK_UNFINISHED"` | The install, or an update of it, stopped part way. Finish it first. |
| `409` | `CONFLICT`, `details.reason: "ALREADY_FORKED"` | That kind of copy (`details.kind`) is made already. |
| `422` | `VALIDATION_FAILED`, `details.reason: "FORK_NAME_MISMATCH"` | `confirm` is not the app's name. |
| `409` | `CONFLICT`, `details.reason: "FORK_NOT_MADE"` | A build was uploaded before the customer screens were made your own. |
| `422` | `VALIDATION_FAILED`, `details.reason: "FORK_BUILD_REFUSED"` | The build was not taken. `details.problem` says why, with `details.path` for a file: `OUTSIDE_SIDE` (not under `customer/`), `HIDDEN_FILE`, `DEPENDENCIES` (`node_modules`), `FILE_TYPE` (not a file a browser loads), `NO_INDEX` (no `customer/index.html`), `NOT_A_BUILD` (no `customer/` at all, or an empty body), or one of the package reader's own (`NOT_GZIP`, `COMPRESSED_TOO_LARGE`, `UNCOMPRESSED_TOO_LARGE`, `PATH_TRAVERSAL`, `FORBIDDEN_ENTRY_TYPE`…). |

Once the whole app is your own copy, the app routes refuse what would put the publisher's app back:

| Status | Code | When |
|---|---|---|
| `422` | `VALIDATION_FAILED`, `details.reason: "PUBLISHER_CHANGED"` | An upload, install or update of the publisher's file over your copy. Your own file (publisher `local`) goes over it. The publisher's file of exactly the version you run is taken only to put back files the server lost. |
| `409` | `CONFLICT`, `details.reason: "FORKED"` | A download from the catalogue (`/apps/download`), or an install of the app on another database (with either kind of copy). |

### Workspace files

Saving (`POST /api/v1/workspaces/:id/save`), uploading (`POST /apps/upload-workspace`) and
installing (`POST /apps/workspace/:id/install`) a [workspace file](/guides/workspaces/files/)
answer with `details.reason`. A refusal of the whole file stages nothing.

| Status | `details.reason` | When |
|---|---|---|
| `422` | `WORKSPACE_SAVE_EMPTY` | No database was chosen to save. |
| `422` | `WORKSPACE_SAVE_TOO_MANY` | More than eight databases: a workspace file holds at most eight apps. |
| `422` | `WORKSPACE_SAVE_NOT_MEMBER` | A database named is not in this workspace. |
| `422` | `WORKSPACE_SAVE_DUPLICATE`, `WORKSPACE_SAVE_DUPLICATE_KEY` | A database named twice, or two apps given the same key. |
| `422` | `WORKSPACE_SAVE_INSTANCE_FROM` | The server settings were said to come from a database that is not saved. |
| `409` | `WORKSPACE_APP_TOO_LARGE` | One app would be over 32 MB. Leave out its sample rows. No version is used up. |
| `409` | `WORKSPACE_FILE_TOO_LARGE` | The whole file would be over 128 MB. Leave out a database or its sample rows. No version is used up. |
| `409` | `WORKSPACE_FILE_CHANGED` | Download again could not make the same bytes as the file that was saved. Save the workspace again. |
| `422` | `WORKSPACE_FILE_MISSING` | The upload carries no `workspace.json`: it is not a workspace file. |
| `422` | `WORKSPACE_FILE_INVALID` | Its `workspace.json` cannot be read or is not valid, or it has no `manifest.json` beside it. `details.issues` lists why. |
| `422` | `WORKSPACE_FILE_EXTRA` | It carries files its `workspace.json` does not name. |
| `422` | `WORKSPACE_FILE_MEMBER_MISSING` | It names an app file it does not carry. |
| `422` | `WORKSPACE_FILE_INTEGRITY` | An app inside is not the file that was saved: its fingerprint does not match the list. |
| `422` | `WORKSPACE_FILE_APP_MISMATCH` | An app inside holds another key or version than the list says. |
| `422` | `WORKSPACE_FILE_NESTED` | An app inside is itself a workspace file. |
| `422` | `WORKSPACE_FILE_TWO_INSTANCES` | Two apps inside carry the server settings. |
| `403` | `WORKSPACE_CHOICE_NOT_YOURS` | Creating or adding to a workspace, by someone who may not manage connections. Install with `"workspace": { "mode": "none" }`. |
| `409` | `WORKSPACE_NAME_TAKEN` (code `UNIQUE_VIOLATION`) | A workspace already has the name the file would create. Add to it instead. |
| `422` | `WORKSPACE_APP_UNKNOWN` | The install names an app the file does not hold. |
| `422` | `WORKSPACE_TARGET_UNKNOWN` | An app was sent to a database that is not connected here. Connect it first. |
| `409` | `WORKSPACE_INSTALL_RUNNING` | This file is being installed already. Wait for that run to finish. |
| `409` | `WORKSPACE_INSTALL_FINISHED` | The file was installed, or discarded. Upload it again. |

A refusal of one app inside (an older version, another app with the key) is not an error of the
request: it is recorded on that app's row, the other apps go on, and the run's reply says so. An app
whose staged file went away reads `WORKSPACE_APP_NOT_STAGED`: upload the file again. A file that
needs a newer Adminium is refused with `REQUIRES_NEWER_ADMINIUM`, as an app file is.

### Workspaces and their senders

| Status | Code | When |
|---|---|---|
| `409` | `UNIQUE_VIOLATION` | A workspace already has that name. |
| `404` | `NOT_FOUND` | The workspace is not there, or the caller cannot see it. A list's `?workspaceId=` answers the same, so it never tells a hidden workspace from a missing one. |
| `422` | `VALIDATION_FAILED` | A list was sent both `workspaceId` and `connectionId`; name one. |
| `422` | `VALIDATION_FAILED`, `details.code: "not-a-sending-domain"` | A workspace sender's From address is not one this server's mail settings can send for. `details.domains` and `details.addresses` list where it can. |
| `422` | `VALIDATION_FAILED`, `details.code: "no-mail"` | The server has no mail set up yet, so no workspace can have a sender. |
| `422` | `VALIDATION_FAILED`, `details.code: "not-an-address"` | The sender's reply-to is not one plain address. |

### Installing, updating and removing an add-on

The routes under `/add-ons` that install, update or remove an add-on which keeps tables of its
own answer these codes. `details` names the add-on and, where it helps, what to do next.

| Status | Code | Meaning |
|---|---|---|
| `409` | `ADD_ON_SCHEMA_CONNECTION` | Its tables go in one database and several are connected. `details.connections` lists them: send the request again with `connectionId`. |
| `409` | `SCHEMA_DRIFT` | The database changed since the check that was read (`planChecksum`). Check again, then repeat. |
| `422` | `VALIDATION_FAILED`, `details.code: "ADD_ON_PAGE_REF_TAKEN"` | One of its pages has a name another installed add-on has, or one under that add-on's key. A page's name opens it, so the two cannot be installed together. |
| `409` | `ADD_ON_INSTALL_INCOMPLETE` | The install stopped part way. `details.stage` says where (`tables`, `writers`, `seeds`, `finish`). Nothing was undone: the same request finishes it. |
| `409` | `ADD_ON_BARE_TABLES` | An update to a version that keeps its tables under its own prefix, of an add-on installed with plain table names before Adminium recorded its tables: the update would leave its rows behind. `details.tables` names them, `details.connections` the databases that hold them. Adminium never renames an add-on's tables or moves its rows: keep the version you have. From 0.3.43. |
| `409` | `ADD_ON_UPDATE_INCOMPLETE` | The same, for an update. Until it is finished the add-on does nothing. |
| `409` | `ADD_ON_IN_USE` | It cannot be removed: a rule of an app still hands rows to it, or an app uses it for a feature. `details` says which. |
| `403` | `FORBIDDEN` with `details.reason: "DROP_NEEDS_SUPER_ADMIN"` | Deleting its tables with it needs Super Admin. |
| `422` | `VALIDATION_FAILED` with `details.reason: "CONFIRM_KEY_MISMATCH"` | Deleting its tables needs its key typed, as `confirmKey`. |
| `403` | `FORBIDDEN` | `publicAccess: true` was sent by someone who may not manage API keys. Nothing was installed or changed. Send it without, or ask someone who can. |

A request that leaves `publicAccess` out, or sends it by someone who may not allow it on a route
that does not refuse (connecting an add-on to an app, switching it on), succeeds and opens
nothing: the reply's `publicAccess.skipped` lists each entry left off the app's key, with why.

### Points to check

What installing an app or an add-on answers when its [points](/reference/manifest/#points-to-check) lead nowhere, and
what the routes under `/points` answer.

| Status | Code | Meaning |
|---|---|---|
| `422` | `VALIDATION_FAILED` with `details.reason: "POINT_PLACE_MISSING"` | A point names a word (`words:<part>:<key>`) the package does not have. `details.issues` lists each. Nothing was installed or changed. |
| `409` | `POINT_CHANGED` | The point has another revision than the one that was read, or is gone. `details.rev` is the one now (`null` when gone). Nothing was marked: read it again. |
| `403` | `FORBIDDEN` | The install is not one this person looks after, or is not there: the two are not told apart. |

### Saving an endpoint in Admin

An endpoint Admin cannot compile is refused `422` `VALIDATION_FAILED`, with
`details.issues` listing each problem's `code`, `message` and, where there is one, `column`. The
codes the endpoint features for app pages raise (child rows, quotes, retries, windows, codes):

| Code | Meaning |
|---|---|
| `ENDPOINT_CHILDREN_NO_CREATE` | Child rows, or a dry run, on an endpoint that makes nothing, a batch, an identity or a child endpoint. |
| `ENDPOINT_CHILDREN_NEED_PROOF` | A create anyone may make with child rows must ask the human check. |
| `ENDPOINT_CHILD_UNKNOWN`, `ENDPOINT_CHILD_TWICE`, `ENDPOINT_CHILD_VIA_NOT_PARENT` | A child list names a table that is not there, a table already in the write, or a link that does not point at its parent. |
| `ENDPOINT_CHILD_ROWS`, `ENDPOINT_CHILD_DEPTH` | A list's least is above its most, or lists go more than two levels down. |
| `ENDPOINT_CHILD_SELECT_UNKNOWN`, `SCOPE_CHILD_UNKNOWN_COLUMN` | A child list names a column its table does not have. |
| `ENDPOINT_CHILD_WRITABLE_DECIDED`, `ENDPOINT_WRITABLE_DECIDED` | A column Adminium decides (a total, a stamp) cannot be writable. |
| `ENDPOINT_CHILD_COUNTS`, `ENDPOINT_CHILD_AGREES_PATH` | A count by group or an agreement that does not follow foreign keys to what it compares. |
| `ENDPOINT_CLIENT_KEY` | A retry key must be a text column the caller writes and nothing shows, filters or orders by. |
| `ENDPOINT_EXPECT_COLUMN` | A price check must name a number column Adminium works out, which the endpoint shows. |
| `ENDPOINT_AVAILABILITY_SHAPE`, `ENDPOINT_AVAILABILITY_ONE_ROW` | `show_left` or `under` on a limit that cannot answer them, or availability of a night limit whose pool is a single row (one room). |
| `ENDPOINT_VISIBLE_WITH_GUARDED` | A child endpoint on a table with a booking limit is created one row at a time, never in a batch. |
| `SCOPE_WRITABLE_WHEN_MOMENT_INVALID` | A window on a moment that cannot be read: its ends mix linked and own columns, a column that is not a date or time, or, on an endpoint that only creates, a window not keyed by the link to its parent. |
| `ENDPOINT_UNLOCK_NOT_A_CODE` | The column an unlock looks codes up in must be unique (alone, or with its scope) and stored as a code (`normalize: "code"`). |
| `ENDPOINT_UNLOCK_SHARE_CODE` | The column opens rows by a shared link, so it is never looked up. |
| `ENDPOINT_UNLOCK_ALONE`, `ENDPOINT_UNLOCK_READ_ONLY`, `ENDPOINT_UNLOCK_UNKNOWN_COLUMN`, `SCOPE_UNLOCK_SHAPE` | An unlock is its own read-only endpoint, with no claim, identity, parent or availability, over columns that exist. |
| `ENDPOINT_SHARE_LINK_NOT_A_CODE` | A row's own link must be a code of 16 characters Adminium makes, never shown, on a single create. |
| `ENDPOINT_NEW_LINK_SHAPE` | "Make a new link" renews a row's own link code on a signed-in person's rows. |
| `ENDPOINT_OWN_ADDRESS_SHAPE` | A link is emailed to its row's own address only for the row's own link, from a text column holding an address, each named once. |
| `ENDPOINT_FIND_OR_CREATE_SHAPE`, `SCOPE_FIND_OR_CREATE_READS_PERSON` | A person found by address: on a create alone (or a change through the row's own link), never batched, and never showing columns of the person a stranger could have typed the address of. |
| `ENDPOINT_LIMITS_SHAPE` | `limits` count a guest's changes one at a time: a PATCH, never a batch. |
| `ENDPOINT_WITHHOLD_SHAPE`, `SCOPE_WITHHOLD_SHAPE` | Withheld columns: only on a signed-in person's rows read through a parent (or on a row's own link), shown by the endpoint, never filtered, searched or ordered by, and decided by columns that are not writable. |
| `ENDPOINT_SESSION_ONLY_READS`, `SCOPE_SESSION_ONLY_WRITES` | A read for a session's holder alone is an authenticated GET with no claim of its own, and only reads. |
| `SCOPE_FORGET_COLUMN` | "Delete my details" is declared on the identity, empties columns that can be emptied (never a key), stamps a time column, and stops own links that exist. |
| `ENDPOINT_PICTURES_READ_ONLY`, `ENDPOINT_PICTURES_CLAIMED`, `ENDPOINT_PICTURES_UNKNOWN_COLUMN`, `ENDPOINT_PICTURES_NOT_SELECTED`, `ENDPOINT_PICTURES_WRITABLE` | Pictures are shown to every visitor through a read-only endpoint, from columns it shows and no caller writes. |
| `ENDPOINT_COLUMN_UNKNOWN`, `SCOPE_COLUMN_UNKNOWN` | A column named by one of these settings is not in the table. |

### Saving an invoice made on the Invoices page

An invoice made on the Invoices add-on's own page (`PUT /api/v1/invoices/:id`) can be paid only
in a currency the page offers, and keeps the currency its payments are in:

| Code | Status | When | details |
|---|---|---|---|
| `CURRENCY_HAS_PAYMENTS` | 422 | The save changes the currency of an invoice that has a live payment, or one on its way. Nothing was kept. | `field` (`currencyCode`), `currency` (the one it keeps) |
| `VALIDATION_FAILED` | 422 | `details.reason` `CURRENCY_NOT_OFFERED`: a currency the page does not offer, or one with three decimals (BHD, JOD, KWD, OMR, TND). Templates take any code. | `field`, `reason`, `currency` |

While nothing is paid on an invoice in Adminium, its status is the person's, Paid included. Once a
payment stands, Paid is set and cleared by the balance: a save that asks for Paid then keeps the
status already stored. It is not refused.
