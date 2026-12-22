<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — A place booked by what a person holds; do not edit -->

# Manifest spec: requiredSchema — A place booked by what a person holds

### A place booked by what a person holds

`book` is written on the table of bookings: a person's place in a class. It says which column is
what and what may pay for a place, and Adminium keeps the rest: who may book, whose membership or
pack pays, how many places there are, what a cancel gives back. A place is booked in one save with
what pays for it, or not at all. Needs Adminium 0.4.9 (the words `table.book` and
`publicAccess.book`).

```json
"capacity": { "kind": "parent", "via": "session_id", "size": { "column": "places" },
              "countWhere": { "column": "state", "values": ["held", "booked", "attended", "no_show"] },
              "lockBy": "session_id" },
"unique": [["session_id", "person_id", "stands"]],
"book": {
  "session": { "column": "session_id", "starts": "starts_at", "ends": "ends_at",
    "where": [{ "column": "state", "in": ["planned"] }], "closed": { "column": "state", "in": ["cancelled"] },
    "opens": "opens_at", "online": "online_places", "cancelUntil": "cancel_until" },
  "person": { "column": "person_id" }, "by": "booked_by_id", "payer": "payer_id",
  "stands": "stands", "returned": { "column": "gives_back", "in": [1] },
  "key": "client_key", "fills": "fills", "refilled": "refilled",
  "state": { "column": "state", "held": "held", "booked": "booked", "came": "attended",
    "cancelled": "cancelled", "late": "late_cancelled", "closed": "class_cancelled", "lapsed": "lapsed" },
  "way": { "column": "way", "values": { "membership": "membership", "pack": "pack", "single": "single", "free": "free" } },
  "channel": { "column": "channel", "online": "online", "desk": "desk", "list": "list" },
  "membership": { "column": "membership_id",
    "plan": { "table": "plans", "name": "name", "perWeek": "per_week", "perMonth": "per_month" },
    "covers": [{ "everything": { "column": "covers", "in": ["all"] },
                 "table": "plan_kinds", "plan": "plan_id", "column": "kind_id", "session": "kind_id" }] },
  "pack": { "sold": { "table": "order_lines", "for": "for_person_id",
    "order": { "column": "order_id", "table": "orders", "buyer": "person_id",
               "gone": { "column": "state", "in": ["withdrawn", "refunded"] }, "used": "classes_used" } } },
  "single": { "where": [{ "column": "price", "empty": false }], "price": "price", "total": "total" },
  "free": { "where": [{ "column": "free", "in": [true] }] }
}
```

| Field | Rule |
|---|---|
| `session` | The class: `column` (this table's link to it, the one its `parent` [limit](https://docs.adminium.dev/reference/manifest/#capacity) counts by), `starts`, `ends`, `where` (it can be booked at all), `public?` (online too), `closed?` (called off), `opens?` and `membersOpen?` (from when it is booked online; for members, if earlier), `online?` (how many places are booked online), `cancelUntil?` (free to cancel until), `ages?` (`{ "from", "to" }`, whole years on the class's day), `fee?` (`{ "on", "amount" }`, a membership's flat fee for a late cancel: told before the cancel, asked for by the app). |
| `person`, `by`, `payer` | Whose place it is, who booked it (they or a guardian) and whose membership or pack pays: three links to the people. `person` may have `where` (who may book, for themself or for a child of theirs), `born` and `name`. |
| `stands` | A whole number a formula works out: 1 while the booking keeps anything it took, empty after. `unique` with the class and the person, so a person has one standing booking a class. |
| `returned` | A formula column and its values: the booking gave everything back. |
| `key` | A unique text of at least 64 characters: the retry key, kept hashed. |
| `fills`, `refilled` | The late cancel a booking takes the place of (a link to this table), and the yes on that one once it is certain. |
| `freeUntil`, `excused` | Free to cancel until, for this booking alone, where that is later than the class's own `cancelUntil`; `{ "column", "asked" }`: excused by staff, and when the person said they have a reason they can show. Both optional. |
| `state` | The table's `states` column with its states. `held`, `booked` and `came` take a place and are counted by the limit; the others take none. |
| `way`, `channel` | The choices that say what paid, and where it was booked. A way is offered only when it has a value and its own block. |
| `membership` | `column` links the member row of an app's [`memberships`](https://docs.adminium.dev/guides/memberships/). `plan` names the plan's `perWeek`, `perMonth` and `aheadDays` columns (empty: no limit, 0: none). Weeks run Monday to Sunday, months from the day the membership began. Every one of `covers` must hold. |
| `pack` | Packs of the add-on the table's [`adjust`](https://docs.adminium.dev/reference/manifest/#a-price-an-add-on-lowers) names, typed as a code and spent by its `uses` posting; `adjust.order.customer.link` is `payer`. `sold` reads for whom alone a pack was bought. `gone`: what was booked ahead with it is cancelled. `used`: Adminium writes how many classes it was used for: those that have begun, and those the person was let in to before. While somebody withdraws from the sale, its packs are out of use: what is booked ahead with them is cancelled, then what is used is counted, and only then is the refund read. |
| `single` | `where`, `price` (the class's), `total` (the booking's), `toGiveBack?`. Online, the place is held until it is paid; at the desk it is booked with something to pay. Never chosen for a person: they press it. |
| `free` | `where`: the class is said to be free. An empty price never is. |
| `spot` | `{ "column", "table", "room", "number", "where"?, "session", "asked": { "table", "column" }, "out"?: { "table", "spot", "from", "until" } }`: a spot of the class's room, where the room asks for one. |
| `signed`, `owes` | A text everybody signs once, and what somebody owes: online booking waits for both. |
| `marks` | `{ "table", "person", "booking", "at", "where", "most", "days", "block", "until" }`: so many marks in so many days stop booking for so many days. Adminium keeps `until`, a column of the person. |
| `desk` | `{ "reason", "may" }`: what staff may set aside (`block`, `owes`, `age`, `free`), and the column the reason is kept in. |
| `list` | The waiting list of a full class, below. Needs `freeUntil`. |
| `newcomer` | An offer sold once, to somebody new, below. |

With the rule, nothing else puts a booking in a place: a create, or a change of who, which class or
what pays, answers `403 BOOK_DOOR_ONLY` from a form, a bulk edit, a file, a rule, a key or a hook.
Moves out of a place, and between came and missed, go on as the table's `states` say. A write that
would make a booking stand again after it gave everything back is refused too: book them again.

**Cancelling.** In time, everything comes back, and booking again is a new row. Late, what paid is
kept and the booking stands; the person may take it back on the same row, for nothing, and it stays
late. When
somebody else takes that place for good (paid, and past their own free moment), it is given back.

**By itself**, within a minute, Adminium closes every booking of a class called off, also those
cancelled late or missed; cancels what is booked past the end or into the pause of a membership, or
with a pack given back (past its free moment too, everything comes back); writes `refilled`, the person's `until` and the sale's `used`.

**The waiting list** (`list`) is a table of its own, one row a class and person:
