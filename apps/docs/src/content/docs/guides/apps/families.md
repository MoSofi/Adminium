---
title: Families, ages, and who may buy
description: How an app tells a minor by their date of birth and lets no minor buy, asks for that date once, lets a guardian add a child and give them a sign-in of their own, asks again when the child comes of age, and shows some rows to families alone.
---

A parent books for a seven-year-old. A sixteen-year-old signs in, sees their classes, and must not
be able to buy a membership. On their eighteenth birthday the parent stops deciding for them. An app
says how with the [`guardians`](/guides/apps/school-people/#guardians) word on its sign-in entry;
Adminium keeps it.

Everything on this page needs Adminium 0.4.9.

```json
"guardians": {
  "table": "guardian_links", "guardian": "guardian_id", "student": "child_id",
  "state": { "column": "state", "active": "active", "ended": "ended", "invited": "invited" },
  "proofs": {
    "guardian": "guardian_proved_at", "student": "child_accepted_at",
    "office": "desk_confirmed_at", "made": "added_by_guardian_at"
  },
  "ended": "ended_at", "endedBy": "ended_by", "expires": "invite_ends_at",
  "minor": { "born": "born_on", "age": 18, "once": true },
  "adds": {
    "name": "name",
    "person": { "made_by": "guardian" },
    "link": { "started_by": "guardian" },
    "most": 8,
    "login": { "age": 16, "setting": { "table": "settings", "column": "consent_age" } },
    "invites": { "person": { "made_by": "guardian" } }
  },
  "comesOfAge": { "asked": "of_age_asked_at", "days": 14, "endedBy": "age" }
}
```

## A minor, by date of birth

`minor` may still name a yes/no column, and then means what it always did: a minor neither accepts
nor ends a link. Naming a date of birth instead says more:

- Adminium works the age out each time it is asked, on the business's own calendar, so a birthday
  counts from the morning of the day. Somebody born on 29 February has theirs on 1 March in other
  years.
- `age` is the age from which a person decides and buys for themself. `setting` names a whole-number
  column of the app's settings row that says it instead; outside 13 to 25, `age` holds.
- **Somebody whose date is not kept is neither a minor nor of age.** They are asked for it before
  anything else.

**A minor buys nothing.** Each of these is refused `403 PUBLIC_BUYER_REFUSED`, with `params.reason`
`minor` or `age-unknown`:

- a create through an entry on a table the app takes payments for, one an add-on prices, or a line
  of either;
- `POST /api/v1/public/payments/start`;
- joining a membership, and every action on one that agrees to pay something (`pay`, `join`,
  `change`, `pause`, `accept-price`). Cancelling and withdrawing stay open.

A guardian acting for a child is judged by their own age. The check is for people who are signed in:
an entry that takes an order from a stranger cannot know their age, so an app that must not sell to
minors lets only signed-in people order.

### Asked once

With `once`, a person gives their date of birth themself, while none is kept:

| Door | What |
|---|---|
| `GET /api/v1/public/age` | `{ age: "minor" \| "of-age" \| "unknown", asks }`. `asks` is true when the date may be given here. `?for=<key>` asks about a child. |
| `POST /api/v1/public/age` | `{ "born": "1984-05-06", "for"? }`. Kept once: a second one is `409` with `reason: kept`. |

- For a child, an active guardian gives it (`for`).
- Somebody the business knows as a child on a link does not give their own (`403`, `reason: guardian`).
- Staff change it afterwards, on the person's record.
- The install refuses an entry that lets a browser change the column.

It is what the person says. Adminium does not check an identity document.

## A guardian adds a child

`POST /api/v1/public/guardians/children` with `{ "name", "born" }`, from an adult's verified session:

- makes a person with that name and date, the values of `person`, and **no address**. Nobody can
  sign in as them;
- makes the link, active at once. Its proof is `proofs.made`, a moment this door alone writes: no
  staff form, import or automation can;
- answers the child's `key`, which works as `for` right away;
- refuses somebody who is of age, a name that is not plain text, and more than `most` children.

The same name and date sent again answers the same child, two presses at once as well. `most` counts
every child they ever added: ending a link frees no place.

This door, and the two below, ask for a mailbox proved in the last ten minutes. On
`PUBLIC_CODE_STEP_UP`, send a code and call them again. A session left open on a shared computer gives
no child away.

The office can still add a child as before. That link waits until the guardian proves their mailbox:
the app's page calls `POST /api/v1/public/guardians/:id/prove`, and with the office's check already
there the link reaches at once.

### A sign-in of their own

From `login.age` (or its setting), the guardian may give the child a sign-in:
`POST /api/v1/public/guardians/children/:key/login` with `{ "email" }`.

- Adminium mails that address a link, good once, for seven days.
- The address becomes the child's **when the link is opened and Continue is pressed**, not before.
  The page's own sign-in page does it (`peekLink` greets them).
- Another address takes the first link back.
- An address somebody signs in with already is sent nothing, and the answer is the same. That may be the
  child's own, typed on the sign-in page before you asked. The guardians' mail says so for every address:
  if no email comes, get in touch. Say the same beside `loginAsked`, and never that it is so.
- **Typed on the sign-in page instead**: while the invitation waits, a public create or change with
  [`identity`](/reference/manifest/) makes nobody for its address (the row is written with its link
  empty), and `POST /public/claim/link` sends the invitation again after answering. The answers are
  the ones every address gets. When several wait, one mail carries them all, each with who asks, the
  child it is for, and the asker's address half hidden: anybody may invite an address and take a name. An address is sent three of these mails in a quarter of an hour and
  ten a day, the first one included; after that nothing is sent. Sending again never makes the
  invitation last longer.
- Each of these mails also offers **an account of the reader's own**, good for a day, which ends every
  invitation that waits for the address. So nobody keeps an address from its owner by inviting it.
  `loginAsked` stays until its day all the same, so whoever asked doesn't learn of the account.
- Inviting an address (`POST /public/guardians/invites`) that a child's sign-in waits for ends nothing.
  Nobody is made with it: that invitation is kept on a person with no address, and is mailed to nobody.
- **Every guardian of the child is mailed** that a sign-in was asked for, with the address half hidden.
  Until it is used, any of them takes it back: `DELETE` on the same address (`takeBackLogin`). The link
  in `GET /public/guardians` carries `loginAsked` while one waits, so the page can show it with a
  button. After it is used the answer is `has-login`, and the office puts it right.

### Somebody who has an account

`POST /api/v1/public/guardians/invites`:

- `{ "as": "guardian", "for": "<child>", "email" }` asks a second guardian;
- `{ "as": "child", "email" }` asks to follow a child who signs in already.

The link waits in `state.invited` and reaches nothing. The guardian proves their mailbox, and either
the child says yes, if they are of age, or the office checks. The answer is the same for every
address, and a list of links names nobody who has not acted, so typing an address tells nothing about
whose it is. Two guardians of one child never read each other's address. The app sends the mail about
it: a producer on the link's creation.

One person has at most **5 sign-ins and invitations a day** sent to others, and 20 in thirty days,
together. A person is their mailbox here: `me+1@` and `me+2@` share one count. Ending or taking back frees none. After that the answer is `PUBLIC_LIMIT_REACHED`.

## Coming of age

With `comesOfAge`, once an hour:

1. On the day a child is of age, Adminium stamps `asked` on every active link that reaches them. The
   app writes to them from that (a producer on the column).
2. Their own `accept` from then on keeps the link.
3. Without it, the link ends `days` later, with `endedBy` in the column that says who ended it.

A link they accepted, or the office checked, after that day is not asked about. While it waits, the
doors answer `endsUnlessAgreed`. The link is all that ends: what a guardian bought for them stays
theirs to use.

## A child's data, for the owner

A child with no address cannot be searched for. Studio → Privacy → **A person's data** therefore lists
them under their guardian's address, with whether the link stands now. Each child is downloaded and
erased separately, confirmed by the child's name. Erasing the guardian leaves the children, and
erasing a child leaves the guardian.

Erasing a child empties their name and date of birth and whatever the app says to forget, takes their
health answers and files, and ends every link to them. A membership the guardian pays for is cancelled
at the end of the period that is paid, and stays the guardian's record. A child who has an address of
their own is found by it. The app needs its `people` block and a `state.ended` for this.

## Rows for families

```json
{ "table": "classes", "methods": ["GET"], "select": ["id", "title"], "level": "verified", "family": true,
  "filters": [{ "column": "kind", "op": "eq", "value": "kids" }] }
```

Read by a signed-in person whom a link joins to somebody now, as guardian or as child, and by nobody
else (`403 PUBLIC_NOT_GUARDIAN`). It may be read with `x-adminium-public-for` or without.

Every door asks the same: the places left in a children's class, and a row that names one, are told and
taken as if the class were not there for anybody else. Any adult becomes a family by adding a child, so
do not keep a secret behind `family`. Rows of another entry are never `visibleWith` one for families.
