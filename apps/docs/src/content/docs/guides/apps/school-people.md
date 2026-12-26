---
title: People of a school — guardians, seats, codes, feeds and mail
description: How a school app lets a guardian follow a student while a proved link says so, a company hand out the seats it bought, a student mark themself present with a session's code, everyone subscribe to their own timetable, one change reach every member of a class, and an office bring in its students and invite them.
---

A school keeps one table of people who sign in: students, guardians, the buyers of a company's
seats. What each may see comes from rows that link them: an enrolment, a guardian link, a seat.
This page covers the words an app uses for those links, beside the course gates of
[Courses held by enrolments, credits and classes](/guides/apps/course-gates/).

Everything here needs Adminium 0.4.0-rc.17.

## Guardians

A guardian follows a student, read-only, while a link between them says so. The key's sign-in
entry names the link table:

```json
{
  "table": "people",
  "methods": ["GET"],
  "claim": { "verify": "email-link", "email": "email" },
  "guardians": {
    "table": "guardian_links",
    "guardian": "guardian_id",
    "student": "student_id",
    "state": { "column": "state", "active": "active", "ended": "ended" },
    "proofs": { "guardian": "guardian_proved_at", "student": "student_accepted_at", "office": "office_confirmed_at" },
    "ended": "ended_at",
    "endedBy": "ended_by",
    "minor": "minor",
    "expires": "expires_at"
  }
}
```

A link reaches the student only while all of this holds, read on every request:

- it is in the `active` state and not ended;
- the guardian proved their mailbox;
- the adult student accepted it in their own account, or, for a minor, the office confirmed it
  after a check made outside the app (a code on a letter, a meeting).

Paying, being named on a form, a file brought in or a staff edit never makes a link active:

- **The guardian's and the student's proofs are Adminium's to write.** The dashboard, a bulk
  edit, an undo, a person's file, a rule and the public door are all refused them (`403`,
  `reason: GUARDIAN_LINK_PROOF`).
- **The office's proof is written by hand on the staff side**: the dashboard, a bulk edit, an
  undo or a state action. A rule or a file cannot write it.
- **A move to the active state is refused by every writer** until both proofs are there.
- **A link joins the pair that proved it.** Once it carries a proof or is active, no writer moves
  its guardian or its student to another person (`403`, `reason: GUARDIAN_LINK_PROOF`): end it and
  invite the new pair. A change that also empties every proof and leaves the active state is a
  new invite, and goes through.
- **No public entry writes the link table.** The install refuses one.

An app's own sample rows bring their links as they are.

**An invitation can end** (`expires`, from Adminium 0.4.0-rc.19): a moment of the link the app fills
(a stamp two weeks after it is made). Past it, a link not yet active is proved, accepted and
confirmed by nobody (`409 PUBLIC_GUARDIAN_INVITATION_ENDED` at the doors, `403` with
`reason: GUARDIAN_INVITATION_ENDED` on the staff side); the office invites again with a new end.
Ending it stays open to either side, and a link already active keeps reaching. The doors' answers
carry `invitationEndsAt` and `invitationEnded`, so the invitation page says until when.

**A proof is of an address** (from Adminium 0.4.0-rc.19). When the sign-in address of a person on a
link changes, by any writer (the dashboard, a bulk edit, a person's file, an undo, a rule):

- the **guardian's** address: every proof of the link goes. The new mailbox may prove itself, but
  nobody has said yes to whoever holds it: the adult student accepts again, or the office checks
  again outside the app;
- the **student's** address: the student's accept goes. The office's check stays;
- a link that was active and is no longer proved goes back to the state an invitation waits in,
  named as `state.invited`. Without it, the link ends and the office invites again.

A change of case or of spaces around the address is no change. An ended link stays as it ended, and
an app's own sample rows are not asked.

### The doors

Each door takes a verified session of the key's sign-in identity (the emailed link, or the
emailed code). A move needs the mailbox proved within the last ten minutes
(`PUBLIC_CODE_STEP_UP` otherwise).

| Door | Who | What |
|---|---|---|
| `GET /api/v1/public/guardians` | either side | `{ following, followedBy }`: each link with the other person's key and name, its state, which proofs it has, `reaches` and `ended`. Never an address. |
| `POST /api/v1/public/guardians/:id/prove` | the guardian | Stamps the guardian's proof. With the other proof there, the link becomes active. |
| `POST /api/v1/public/guardians/:id/accept` | an adult student | Stamps the student's accept. A minor is refused: the office confirms. |
| `POST /api/v1/public/guardians/:id/end` | either side | Ends the link now, stamping `ended` and `endedBy`. A minor asks the office. |

A link that is not the caller's answers `404`. An ended link answers `409` to a proof.

An invitation page sends the guardian the sign-in link to the address the office typed (or the
code), then calls `prove`.

### Reading and writing for a student

An entry of the student's own rows says a guardian may read it:

```json
{ "table": "grades", "methods": ["GET"], "claimedBy": { "table": "people", "column": "person_id" }, "level": "verified", "guardian": true }
```

The guardian's page names the student in a header:

```bash
curl https://school.example/api/v1/public/records/grades_verified \
  -H "Authorization: Bearer $KEY" -H "x-adminium-public-session: $GUARDIAN_SESSION" \
  -H "x-adminium-public-for: 42"
```

- The reply is the student's rows as their own session reads them, with the personal columns
  empty (`null`): what Adminium takes for personal, such as a phone number or a birth date,
  is the student's alone. Filtering, searching or sorting by such a column is refused.
- A student no active link reaches is `403 PUBLIC_NOT_GUARDIAN`. That covers a link that is not
  there, one still invited, one proved on one side only, an ended one, and a key that is not a
  key.
- An entry without `guardian`, a change through a read-only entry, and a row's own link are
  `404`.
- **A guardian never reads through an entry opened by holding**, so a lesson stays closed: a
  guardian's session holds no course. The install refuses `guardian` beside `holds`, `heldBy`,
  consent, `identity`, `children`, `uploads` and the other words that would make the guardian the
  student somewhere.

A write for the student (an absence note, an approval) names the methods and the column the
guardian's own key goes in:

```json
"guardian": { "writes": ["POST"], "stamp": "sent_by_guardian_id" }
```

The row is the student's, and Adminium fills both the student's column and the stamp. A browser
that sends the stamp column is refused.

A write that is the guardian's alone (a minor's purchase waits for a guardian's yes) says `only`
(from Adminium 0.4.0-rc.19):

```json
"guardian": { "writes": ["PATCH"], "stamp": "guardian_id", "only": true }
```

The student reads the row and never makes these writes themselves: their own `PATCH` answers `404`,
as a method the entry lacks, and the entry takes no other write. Without `only`, the student writes
through the entry too (an adult student's own absence note).

## Seats

A company buys a number of seats; its buyer hands them out by address. The holders are read
through the buyer's purchase:

```json
{
  "table": "seat_holders",
  "methods": ["GET", "POST"],
  "select": ["id", "seat_id", "email", "invited_at", "accepted_at", "removed_at"],
  "writable": ["seat_id", "email"],
  "visibleWith": { "table": "seats", "via": "seat_id" },
  "level": "verified",
  "seats": {
    "count": "count",
    "open": [{ "column": "state", "in": ["open"] }],
    "email": "email", "person": "person_id",
    "invited": "invited_at", "accepted": "accepted_at", "removed": "removed_at",
    "invitesPerDay": 20,
    "movesWithinDays": 30
  }
}
```

- **An invite** (a create here) needs all of these:
  - the purchase open;
  - fewer holders not removed than `count`;
  - fewer invites for the purchase today than `invitesPerDay`;
  - an address that holds none of its seats.

  Otherwise it is refused `409 PUBLIC_SEATS_REFUSED` with `params.reason` `closed`, `full`,
  `invites` or `taken`. Adminium stamps `invited`. Two invites that race past the count are taken
  back after they are made. An invite into a purchase that is not the buyer's is refused
  `400 PUBLIC_WRITE_REFUSED` first, so nothing is told of another company's seats.
- **The entry takes `GET` and `POST` alone.** The install refuses any other method: a change
  would move a holder into a full or closed purchase.
- **The buyer sees each holder's status only**: the address and the three moments. The install
  refuses any other column in `select`.
- **The holder takes the seat** with `POST /api/v1/public/seats/<ref>/<id>/take`, signed in with
  the address it went to. Adminium writes `person` and `accepted`. Anyone else gets `404`.
- **The buyer frees a seat** with `POST /api/v1/public/seats/<ref>/<id>/remove`. An invite
  nobody took is withdrawn freely. A taken seat is a move: in any `movesWithinDays` days a
  purchase frees at most `count` taken seats (`reason: moved`).
- **Seats open by the app.** A rule on the invoice's paid state moves the purchase to `open`
 . The holder's course opens through a `holds` source over the holders, two hops through
  the purchase.

## A session code

A student marks themself present with the code the teacher shows. The session's code column is
one Adminium makes, renewed when the teacher opens it:

```json
{ "ref": "code", "type": "text", "nullable": true, "rules": { "code": { "length": 6, "renew": { "on": { "column": "code_opened_at", "changed": true } } } } }
```

The attendance entry takes the code:

```json
"sessionCode": { "table": "sessions", "link": "session_id", "column": "code", "opened": "code_opened_at", "minutes": 15 }
```

- The code travels in the `x-adminium-code` header. It must be the code of the session the row
  names, now. A code of another session, or one renewed since, is `403 PUBLIC_CODE_WRONG`.
- The code is open for `minutes` from `opened`. Before and after that it is
  `410 PUBLIC_CODE_EXPIRED`.
- Every wrong code is a guess, held to the visitor's guess limits (`429` once spent).
- No public entry shows, filters, searches or orders by the code. The install refuses one.
- The code is checked on the entry's plain create, one row at a time. So the entry takes `GET`,
  `POST` and `DELETE` alone, with no `clientKey`, `dryRun`, `expect`, `agrees`, `identity`,
  `children`, `shareLink` or `pay`, and no other public entry writes its session column. The
  install refuses each; the server refuses any change, batch or row of a tree that names it.
- A state action `set: { "code_opened_at": { "now": true } }` is the teacher's "Show the code"
  button.

## A person's own calendar

The sign-in entry may name the person's own feed: the rows a hop path from their key reaches,
with a title, the times and a place.

```json
"calendar": {
  "table": "sessions",
  "through": [
    { "table": "class_members", "from": "person_id", "to": "class_id", "where": [{ "column": "left_on", "empty": true }] },
    { "table": "sessions", "from": "class_id", "to": "id" }
  ],
  "title": "title", "starts": "starts_at", "ends": "ends_at", "location": "room",
  "name": { "table": "settings", "column": "school_name" }
}
```

| Door | What |
|---|---|
| `GET /api/v1/public/calendar-feed` | `{ link }`: the person's link, made the first time it is asked for. |
| `POST /api/v1/public/calendar-feed/renew` | A new link; the old one stops now. |
| `DELETE /api/v1/public/calendar-feed` | No link; the old one stops now. |

- **The feed** is served at `/x/cal/<token>.ics`, beside the staff feeds. It holds the rows from
  30 days back to 60 ahead, read on every fetch, so a student who leaves a class loses its
  sessions at once.
- **It shows no more than the app does.** From 0.4.10, where a list of the same table is open only to
  holders (`holds`), a row is in the feed only while one of that table's lists would show it to this
  person. A membership that ended or a fee that is overdue empties the calendar as it closes the list.
  A list read through a parent (`visibleWith`), by a family or with a code opens nothing in the feed.
- **What an entry carries**: the title, the times and the place. Never another column: a
  calendar entry is copied and forwarded with every field. The install refuses a title or place
  marked personal, so no other student's name reaches a feed. Never name a meeting link there.
- **The link is a bearer key.** A renewed or stopped link, a row that came to hold another
  address, and a made-up link all answer `404` alike. Say so beside the link.

## One message to each member

A producer of a create or a change may write one message to each person the links reach:

```json
{
  "kind": "class-change",
  "link": "change_id",
  "onCreate": { "table": "timetable_changes" },
  "each": {
    "from": "class_id",
    "through": [
      { "table": "class_members", "from": "class_id", "to": "person_id", "where": [{ "column": "left_on", "empty": true }] },
      { "table": "guardian_links", "from": "student_id", "to": "guardian_id", "where": [{ "column": "state", "in": ["active"] }] }
    ]
  }
}
```

- The last hop gives keys of the recipient's table. Each person gets their own message, once:
  a guardian of two members of the class gets one.
- A year's message hops through the year's classes first.
- Each hop keeps only the rows that meet its conditions now.
- Past 2000 people nobody is told, and the server log says why.

## Invitations, bounces and the office's files

- **`{{inviteLink}}`** in an app's email is the sign-in link `{{signInLink}}` is, for the
  person the message is to, lasting seven days. A producer on people made in the `invited` state
  sends each one; a file of new people sends as many (an import tells the outbox of each row it makes, from Adminium 0.4.4).
- **`recipient.bounced`** names a moment column of the person's row. Adminium stamps it when a
  message to the address the row holds is not delivered, so the office sees whose invitation
  never arrived. Whoever fixes the address empties it.
- **A file of what each student owns** names its linked rows by a column no two rows share, not
  by a key. Each such column in the import's mapping says `by`:

  ```json
  { "columns": [
    { "from": "student", "to": "person_id", "by": "email" },
    { "from": "course", "to": "course_id", "by": "code" },
    { "from": "state", "to": "state" }
  ] }
  ```

  - A cell that names no row refuses its line, with what it named.
  - A `by` column two rows could share refuses the import.
  - Naming a row by another column is a look in the linked table, so it is for an importer who
    reads that table, reads the column unmasked, and reaches every row of it. Anyone else is
    refused the import (`403`): a line's "no such row" would tell them whether an address is a
    customer's.
  - An enrolment brought in this way is still held to the enrol right
    (`holds:@:enrol`).

## Staff from an application

An application to teach is a row of the app's own. Accepting it makes a row of the app's staff
table, by a state action or a rule. The app's [`staffAccounts`](/reference/manifest/#staff-accounts)
lets its HR role invite that person with the role `invitedByApp` names, and no other.
