---
title: A shared tablet with a PIN
description: How an add-on lets people without an account clock in on a tablet at the door, how a tablet is connected, how somebody gets a PIN, what happens after a wrong one or without a signal, and what a lead does with the taps that were noted.
---

People in a kitchen, a shop or a workshop rarely have an account. An add-on can put a tablet at the
door for them: somebody touches their name, types four digits and presses *In*. Adminium draws the
page and serves it at `/x/pin`, keeps the tablets and the PINs, and writes the row. The add-on ships
no screen for it and never sees a PIN. It needs Adminium 0.4.17.

**The tablet is signed in as nobody.** It holds a token of its own that opens this one page. It reads
no list and no record. Before a PIN was right it shows short names, who is there, and who comes or
goes within the hour. Whoever takes the tablet home holds no more than that, until a lead ends it.

## What an add-on declares

```json title="manifest.json"
"pinDoors": [
  {
    "id": "clock",
    "title": { "en-US": "Clock in and out" },
    "people": {
      "table": "members", "who": "person_id", "name": "short_name", "place": "place_id",
      "where": [{ "column": "active", "eq": true }],
      "number": "staff_no", "user": "user_id", "email": "mail",
      "here": { "column": "clock_state", "in": ["in", "break"] }
    },
    "places": { "table": "places", "name": "name", "timeZone": "time_zone" },
    "keepers": { "table": "members", "place": "place_id", "user": "user_id", "while": "lead" },
    "acts": [
      { "id": "in", "icon": "in", "label": { "en-US": "In" }, "done": { "en-US": "In at {time}." },
        "first": { "column": "clock_state", "in": ["out"] },
        "create": { "table": "taps", "set": { "kind": "in" } } },
      { "id": "out", "icon": "out", "label": { "en-US": "Out" }, "done": { "en-US": "Out at {time}." },
        "first": { "column": "clock_state", "in": ["in"] },
        "create": { "table": "taps", "set": { "kind": "out" } } }
    ],
    "writes": {
      "row": "member_id", "saidAt": "said_at", "device": "device", "doubt": "doubt",
      "late": "late", "channel": { "column": "via", "is": "tablet" }, "key": "client_key"
    },
    "shows": [{ "column": "week_minutes", "label": { "en-US": "This week {value}" }, "as": "minutes" }]
  }
]
```

A press makes one row and changes none. Adminium fills in who it was, when, and on which tablet; the
add-on's own rules work out the rest from the row, as from any other. The button that fits the
person's row stands large, the others stand under "Something else", and none is ever missing: the
tablet may be wrong about somebody who forgot to clock out.

Every field is in the [reference](/reference/manifest/#pin-doors).

## Connect a tablet

A place's leads look after its tablets: the people the manifest names as `keepers`, and everybody
whose role may change the places. A lead sees the tablets, start codes and noted taps of their own
place only.

1. The lead makes six digits on the add-on's page. They work once, for ten minutes.
2. On the tablet, open `/x/pin` and type them.
3. The tablet belongs to that place, in the language chosen with it, until a lead ends it.

Leave the page open. For a tablet on a wall, switch off its lock screen and pin the browser to this
one page, as the maker of the tablet describes. Use https: without it, a PIN typed while there is no
signal can't be locked, and those taps are only noted.

## Give somebody a PIN

Nobody else knows a person's PIN, the lead included. The lead makes a **start code**: six digits,
shown once, good for 24 hours and for one use. The person types it on the tablet and chooses their own
four digits (six, where the owner asks for them). A PIN that is easy to guess is refused: four
times the same, a run like 1234, this year. Once it is chosen they are in and can tap at once: one tap,
as after typing the PIN.

A new start code ends the old PIN at once. The person is told who made it: in their notifications and
by mail when they have an account, by mail to the address on their row, or else on the tablet, which
says it after each right PIN for a week. Each row says which start code its PIN goes back to (`writes.codeRound`), so
a tap made with a code somebody else asked for can be found.

*I have a start code* stands beside the digits for everybody, whether they have a PIN or not. Where
people type a staff number instead of touching a name, the tablet tells nobody whether a number has a
PIN yet.

Somebody with an account can set their own PIN without a start code. Somebody who works at two
places has one PIN and stands on both lists.

## When a PIN is wrong

The tablet says "Noted. Your lead will check it." The tap is not thrown away, and it writes no row.
If the right PIN follows within two minutes, the wrong one settles itself.

- After five wrong PINs in a row, a person's PIN isn't looked at for 15 minutes, on any tablet. After
  15 in a day, not before they get a new start code. The tablet says the same as for a wrong PIN.
- After 30 wrong PINs within an hour on one tablet, the tablet goes on taking every tap and answers
  all of them alike, right or wrong. The leads are told at once. When a lead says it is fine again, the
  taps with the right PIN count by themselves, with their own time. The others wait for the lead.

So nobody can lock a colleague out by typing nonsense, and nobody can try all PINs.

## Without a signal

The tablet keeps each tap with its own time and says "Noted. It is checked when the line is back."
The typed PIN is locked for the server with a key the tablet can't open again. When the signal is back
the taps are sent, and the server says only that they arrived. It checks them afterwards, one after
another, and the row says it came later (`writes.late`).

These taps are under the same limits as a PIN typed with a signal: five wrong in a row lock the
person, 30 within an hour the tablet. One with a wrong PIN waits for the lead. The tablet never learns
which it was, so nobody can try PINs by sending taps "from before".

The server takes up to 100 such taps a day of one person from one tablet. The tablet keeps any more,
says so, and sends them later by itself. Everybody else goes on as usual, so made-up taps under one
name keep nobody else's out. As soon as a lead counts or closes one of that person's taps from that
tablet, or says the tablet is fine again, there is room for 100 more.

The same goes for a tap Adminium can't save just then: the add-on didn't answer in time or can't be
asked, the database was busy, or the server failed. The tablet keeps it, says "Noted. It is checked in
a moment.", and sends it again. The server then tries by itself, and what the same person tapped after
it waits its turn. After about an hour (a day, where the add-on can't be asked at all) it goes to the
lead. A rule of the add-on that refuses a tap is meant, and is not tried again.

While the add-on is being updated the tablet says "One moment." and keeps each tap the same way. After
ten minutes it says that it isn't working and to tell the lead, and still keeps every tap. While the
owner has the tablets switched off, or when a new version of the add-on has no tablet any more, it says
that it is switched off, and keeps what it still holds.

A time the server can't be sure of is written and marked, never refused (`writes.doubt`):

| Mark | Meaning |
|---|---|
| `before-seen` | The time is before the server last heard from the tablet. Its clock may have been turned back |
| `ahead` | The time was in the future when it arrived |
| `clock` | The tablet's clock was more than five minutes off while it had a signal, or a tap sent later said an impossible time; the server's time was taken |

A tap sent later that is older than 60 days or more than a day ahead says an impossible time. It goes to
the lead at once (`why` is `date`), with the time it arrived, and never counts by itself.

The page opens again without a signal too, after it was loaded anew or the tablet was started again. It
shows the names it read last, for up to 36 hours, and keeps every tap. The browser needs https for this,
and has to keep the site's data. The names go from the tablet as soon as it hears that it was ended or
switched off. Where the owner lets no page be kept on a device (`offline.pages`), the tablet keeps no names
and no page either.

## When a tablet is lost

A lead ends it. From that moment it opens nothing, whatever it still held. Taps it had handed in that
were not checked yet become noted taps for the lead to look at, and none of them counts by itself:
whoever had the tablet may have made them.

## What the lead settles

Taps with a wrong PIN, of somebody not on the list, of a tablet that was ended, or that a rule of the
add-on refused wait for the lead. The lead counts one, with its own time and by their own name, or closes it. Both are in the
audit log. Noted taps are kept for 14 days.

Somebody can be taken off the list while their name is open on the tablet. If they tap after it, the
tap writes no row. The lead finds it with the person's name and `why` is `inactive`: the PIN was right,
and they were no longer active.

Somebody who had a tablet for an evening may leave hundreds. **None of these count** closes what one
tablet handed in between two moments, also of a tablet that was ended:

```json title="POST /api/v1/pin-noted/close"
{ "addOn": "rota", "door": "clock", "tablet": "pind_…", "from": "2026-11-12T17:00:00Z", "to": "2026-11-12T23:30:00Z" }
```

The span is about when the server received them, never about the time a tap claims. A real tap may
stand among them, so each says whether it fits the person's planned time (`fits`): coming within an
hour of a beginning, going within an hour of an end, anything else in between. Those that fit stay
open, and the answer says how many (`left`); show them to the lead first. Only `"fitting": true` closes
them too. Without planned times in the manifest (`next`), `fits` is `null` and nothing is held back.

A PIN goes with its person: when their last row is deleted, or when they are erased, their PIN and
their noted taps are gone at once.

The add-on's page draws these screens from Adminium's API, as the signed-in person:

| Call | Does |
|---|---|
| `GET /api/v1/pin-devices` | The places the person looks after, and their tablets |
| `POST /api/v1/pin-devices` | Six digits for a new tablet |
| `DELETE /api/v1/pin-devices/:id` | Ends a tablet at once; what it held waits for the lead |
| `POST /api/v1/pin-devices/:id/fine` | "It is fine again" |
| `GET /api/v1/pin-codes` | Who has a PIN, who is locked until when, and who made their last start code |
| `POST /api/v1/pin-codes/:who/reset` | A start code, shown once |
| `GET`, `POST /api/v1/pin-codes/mine` | Whether I have a PIN; set my own |
| `GET /api/v1/pin-noted` | Taps that wait for a lead, 5,000 at most; `more` says whether there are others |
| `POST /api/v1/pin-noted/:id/settle` | Counts one, or closes it |
| `POST /api/v1/pin-noted/close` | "None of these count": closes what a tablet handed in between two moments |

An API key can't use them: a lead is a person. A place somebody doesn't look after answers `404`,
as if it weren't there.

## Before you start

- Tell people what the tablet records. Where there is a works council, talk to it first.
- The list of names can be switched off (`settings.names`). People then type their staff number, and
  the tablet tells nobody whether a number is one of theirs.
- Whether the list says who is there can be switched off too (`settings.here`). Then it says nobody's
  times either.
