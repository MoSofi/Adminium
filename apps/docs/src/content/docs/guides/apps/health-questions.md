---
title: Health questions and other special data
description: How an app keeps what the law protects most apart from everything else, asks health questions under a consent of their own, takes a proof for one request, decides which staff read an answer and for how long, and what still holds a copy.
---

A studio lets its members say "I have a slipped disc", so that the instructor of tomorrow's class
knows. That is health data, which the law protects more than a name or an address, and so does
Adminium: the answers sit in a table of their own, leave it by one door, and are gone on the day
they were said to go.

Everything on this page needs Adminium 0.4.9.

## A special table

A table marked [`special`](/reference/manifest/#special-data) is read-logged and closed to
everything that is made from rows. It is in no export, search, widget, board, summary, rule, mail,
bell, document, report, saved app, sample, live update, hook or API key's read, and neither the
assistant nor a Studio preset is given a value of it. No file of it is sent to another service, and no
address that opens without signing in is made for one. What is left:

| Who | What they may do |
|---|---|
| The owner (Super Admin) | Open one row at a time, and remove it. |
| A member of staff whose role reaches the row as their **own** | Open it, while they do. A role given every row of the table reaches none. |
| The person it is about | Read, change and take back their own, on the app's page. |
| Adminium's own doors | Make the rows. Nobody writes one by hand, the owner included. |

Every open is written to the read log first: who, whose, when. Never what it said. If the log cannot
be written, the row does not open.

Deleted is deleted. There is no undo, no removed-row history and no bin: a file's bytes are taken out
of the store, then the row.

Films and files stay on your server too, where the server uses a [video service](/reference/manifest/#media) or a bucket:

| Asked for | Answer |
|---|---|
| A film, or its title, sent to the video service for a special row | `403` `TABLE_FORBIDDEN`, `reason: "special"` |
| A file of a special row, sent to the video service for another table's row | The same, also to whoever uploaded it |
| The link the video service fetches a file by, given to it before the table was marked | `404` |
| An address to play a film at, on the service or in a bucket | None is made. A link to a file made before the mark plays no further; one to a film on the service plays to its own end, at most the film's length and half an hour |

**Films that were on the service before the table was marked stay there**, though they no longer play. Take them out of their rows before you install the update
that marks the table, or remove those rows after it: the daily files sweep then takes each film off the service, about a day after it first finds it
in no row. For one that has to go at once, delete it at the service.

An app whose manifest would lead a special row anywhere else is refused when it is checked, by name:
a copied value, a total, a rule, a public entry, a page, a document, a link from another table.

## Asking health questions

The questions are a form of kind **Health** in a forms add-on that keeps such answers apart. The
form says which app it is for and carries its own consent. The app says the rest in one word,
[`health`](/reference/manifest/#health-questions).

The ordinary form page never serves such a form. It is answered only by somebody signed in to the
app with a proved mailbox:

| Age | Who answers | When the staff may read it |
|---|---|---|
| Under the age of consent (16 in Germany, 13 in the United Kingdom; the app's setting) | A guardian, through a link that is active now | At once |
| From there to 18 | Both the person and a guardian, in either order | Once the second has agreed. Until then nobody on the staff reads them, and after 30 days they are deleted. |
| From 18 | The person alone. A guardian no longer sees them. | At once |
| No date of birth kept | Nobody, until there is one | |

```ts
const { form, kept, may } = await client.health.mine();
await client.health.answer({ language: 'de-DE', values, consent: true, version: form.consent.version });
await client.health.withdraw();
```

A guardian names the child: `client.health.mine({ for: childKey })`.

While the app asks nothing (no form is published, or Forms is not added), `form` and `kept` are both
null and `may.why` is `not-asked`: draw nothing. Before Adminium 0.4.11 the same call was refused with
`404` `PUBLIC_REF_NOT_FOUND`, which an app that supports older versions still reads as "nothing asked".

A second yes, and "Still right", are said of the answers as they were read. Send back `kept.seen` with them. Answers given
again in between refuse it with `409` `PUBLIC_HEALTH_REFUSED` and the reason `changed`: read them again, and ask again.

```ts
if (kept?.yours) await client.health.agree({ consent: true, version: kept.consentVersion, seen: kept.seen });
```

**The consent is its own.** Draw its box unticked, alone, under the questions, and send the version
that was shown. Without a yes nothing is kept (`consent`); a yes to words that changed since is
refused (`version`), so the page shows them again.

**It is never a condition.** No booking, purchase or sign-up can ask whether somebody answered: no
other door of Adminium reads these tables, and a manifest that would is refused. Say so beside the
box, and let a person go on without it.

## Who on the staff reads them

The app keeps one row a person in its own special table of consents, made and removed together with the
answers. A role reaches that row, and the answers through it:

```json
"belongs": [{ "through": {
  "table": "bookings", "link": "person_id", "on": "person_id",
  "user": "instructor_id", "person": "user_id",
  "near": { "column": "starts_at", "daysBefore": 1, "daysAfter": 0 },
  "while": { "column": "state", "in": ["booked"] } } }]
```

An instructor reads the answers of the people booked into their own classes, from the day before the
class to the end of its day, on the business's calendar. A substitute reads them as soon as the class
is theirs, and the instructor they stand in for no longer does. A booking that is cancelled, attended or missed, or
whose class is called off, opens nothing.

Whoever reads by a booking may not open one to themself. A role that reads through the listing and may set its state back to `booked` is
refused at install: keep the column out of its `writable`, or give it only the values it needs (`"writableValues": { "state": ["attended",
"no_show"] }`). The check does not refuse a role that may **add** a booking, or move the time of one: by adding somebody to their own class of
tomorrow, an instructor opens that person's answers. Leave both to the desk where that matters. Every open is in the read log.

A manager or a front desk is given no grant on either table, and then sees neither. Somebody who runs a
location and teaches there reads the answers of their own classes, no more.

## When they go

- **At once**, when the person or the child's guardian withdraws the consent.
- **30 days** after the last membership, pack or other thing the app names in `kept.by` ended.
- **12 months** after they were last confirmed. The page offers "Still right" (`client.health.confirm`).
- **With the person**, when they are erased: found by their own row, so a child's go with the child.
- **With the add-on or the app**, when it is taken off, even where its tables are kept.

The pass runs every hour, and once when the server starts, before it answers anybody.

### The reminder

Thirty days before the 12 months are over, Adminium asks once, by e-mail, whether what the person said is still
right. The mail goes to the person. For a child it goes to each guardian whose link is active, and from the age of
consent to 18 to both, since both have to agree. It says when it is deleted and leads to the page the app names in
`health.page`, where they sign in. Neither its subject nor its words say that it is about health, or who it is about.

It is a built-in mail, in the language the answers were given in. Reword it in **Email → Templates** ("Details to
confirm") or in Translations. It is sent with three values and no more: your business's name, the day and the page.
Your wording can say more than ours does, so keep health out of it: a subject is read on a locked phone.

No mail goes when something else ends the answers sooner, when the person has no address, when e-mail is not set up, or when the app has no
public address to lead to. The answers are deleted on their day all the same. The audit log says that a reminder went (`health.reminded`), never to
which address.

## A proof for one request

Somebody ends a contract for a serious reason and is asked for a letter. A special table with
[`proof`](/reference/manifest/#a-proof-for-one-row) takes one file for one row of the app's, from the
person that row names, while the row is open. A new one takes the place of the earlier one; of several sent at once, one is kept and the others are deleted:

```ts
await client.proofs.give('requests', requestId, file);
```

The app mails a sign-in link to the address it holds; the link alone opens nothing. The file is kept
under a plain name, never the one it had. Only the owner opens it. The moment the request is decided
its bytes are deleted.

## What a person's download and "Export everything" hold

Neither holds a special row. A download made for a person says how many records are kept apart and that
they read them in their own account. The [zip of everything](/self-hosting/export-everything/) has the
tables, empty.

## What Adminium cannot close

:::caution[Whoever runs the server can read it]
Special rows are kept in your database as plain values, like every other row. **Anybody who can open
the database itself, or a backup of it, can read them**: whoever hosts the server, whoever holds the
database password, whoever finds a backup file. The read log says nothing of them. Choose who that is as
carefully as you choose who opens a filing cabinet, keep the disk and the backups encrypted, and have a
processing agreement with a company that hosts for you.
:::

- **A backup keeps what was withdrawn after it was made**, for as long as you keep the backup. Keep
  backups no longer than you may keep the answers. Restoring one brings those answers back: what is past
  its time goes when the server starts, but a consent withdrawn after the backup was made has to be
  withdrawn again. Write down who withdrew between a backup and its restore: the audit log of the server you
  are replacing has them (`health.withdrawn`).
- **The database tidies up in its own time.** PostgreSQL and MySQL free the space of a deleted row
  later, by themselves. On SQLite Adminium overwrites it.
- **A bucket with versions** (S3 and the like) keeps a deleted file until its own rules remove it. Switch
  versions off for the bucket that holds uploads, or let them end after a few days.
- **Code of your own** that opens the database with its own password goes round Adminium.
- **What people write elsewhere.** "Bad back" in a note, a mail or a class's title is an ordinary text.
  Put "no health details here" beside such a box.

## See also

- [Whose a row is](/guides/apps/whose-a-row-is/)
- [What the law asks of a site](/guides/privacy/legal-notes/)
