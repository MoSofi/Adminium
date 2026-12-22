---
title: Passes at the door
description: Give each booking a code of its own, let people in with it at the desk or on a tablet, and show nobody the code.
---

A studio, a gym or a small theatre gives each booking a **pass**: a random code, drawn as a picture
on the person's phone. At the door it is read, and Adminium says whether they may come in now, or why
not. Needs Adminium 0.4.9.

## What you declare

```json
"lookUp": {
  "table": "bookings", "code": "pass_code",
  "person": { "column": "person_id", "name": "name", "email": "email" },
  "starts": "starts_at", "ends": "ends_at",
  "opens": { "minutes": 60, "setting": { "table": "settings", "column": "pass_minutes" } },
  "place": { "column": "location_id", "name": "name" },
  "state": { "column": "state", "good": ["booked"], "in": "attended", "at": "came_at" },
  "show": ["title", "spot"],
  "signed": { "table": "rule_signatures", "person": "person_id", "of": "rules_id",
              "where": [{ "column": "state", "in": ["current"] }] },
  "screen": { "key": "kiosk", "show": ["title", "spot"], "set": { "came_by": "kiosk" },
              "address": true, "signs": { "name": "typed_name", "set": { "where": "kiosk" } } }
}
```

The code is `{ "code": { "length": 16, "hiddenFromStaff": true }, "secret": true }`: Adminium makes
it, and no list, file or answer to staff carries it. Every field is in
[the manifest reference](/reference/manifest/#lookup).

## The person's pass

`client.passes.of(bookingId)` answers `{ code, from, until, place }` to the person signed in, for a row
of their own. A guardian names the child: `{ for: childKey }`. Draw `code` with
`@adminium/public-client/qr`, alone: never put it in an address. Once it is used, called off or over,
`code` is `null` and `why` says which.

## What the door says

| `why` | |
|---|---|
| `unknown` | No pass has this code. |
| `elsewhere` | It is good at another place: `place` names it. |
| `in` | Somebody came in on it already. A desk and a tablet read `at`, when that was. |
| `none` | The row holds no place: called off, or not paid. |
| `over`, `early` | Its time has passed, or it opens at `at`. |
| `rules` | Its person has not agreed to the text in force. |

A pass can be shown to a friend, or photographed: nothing in a picture tells. It lets in **once**,
and the second person is told `in`.

## At the desk

`POST /api/v1/apps/{key}/look-up` with `{ "value": code }`, as the signed-in staff member. The answer
holds the row's key, the person and the columns in `show`, as far as their role reads them. A pass of a
place they do not reach is told as `elsewhere`, with the place's name and nothing more. Typing the
person's address works too, for a role that reads it. An address finds only bookings within their reach:
anything else is `none`, and never says that somebody is booked at another place.

It lets nobody in. The desk then changes the row's state as it changes any row, with its own right to.

## On a tablet

The tablet is signed in as a staff member of its own, with a role that opens the app's screens and
nothing else, and works through its own key:

```json
"roles": [{ "key": "kiosk", "name": "Tablet", "screensOnly": true, "permissions": ["app:@:staff"] }],
"publicKeys": { "kiosk": { "requiresStaff": { "role": "kiosk" } } },
"publicAccess": [{ "table": "locations", "key": "kiosk", "methods": ["GET"], "select": ["id", "name"], "ofStaff": true }]
```

**Which place it stands at** is the table's own word: list the tablet's staff member at the place, in
the table `belongs` reads. It lets people in there and nowhere else, and `ofStaff` entries show it that
place's rows. A tablet listed nowhere lets nobody in, and one whose staff member lost the role or was
removed is refused at once.

`client.passes.enter(scanned)` reads the code and lets them in, in one step. There is no list on the
tablet and no key of a row to send, so trying numbers on it opens nothing. A good pass is greeted by a
first name. A refusal names nobody.

With `rules` and a `sign.text`, show that text and send the same code with the name typed under it:
`enter(scanned, { name, text })`. A child, or somebody whose age is not known, is sent
to the desk instead: `sign` is `null`.

With `address: true` a person may type their address. Anybody can type anybody's, so use it only where
somebody can see the tablet. Whatever is wrong, the answer is then `none`, and five misses in a minute
stop it for that minute.
