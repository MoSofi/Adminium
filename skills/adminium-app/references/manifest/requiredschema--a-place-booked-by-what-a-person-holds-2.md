<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — A place booked by what a person holds; do not edit -->

# Manifest spec: requiredSchema — A place booked by what a person holds

**By itself**, within a minute, Adminium closes every booking of a class called off, also those
cancelled late or missed; cancels what is booked past the end or into the pause of a membership, or
with a pack given back (past its free moment too, everything comes back); writes `refilled`, the person's `until`, the sale's `used` and the class's `usable`.

**The waiting list** (`list`) is a table of its own, one row a class and person:

```json
"list": {
  "table": "waiting_list", "session": "session_id", "person": "person_id", "by": "added_by_id",
  "booking": "booking_id", "spot": "spot_id", "priority": "priority", "joined": "joined_at",
  "state": { "column": "state", "waiting": "waiting", "offered": "offered", "booked": "booked",
             "left": "left", "closed": "closed" },
  "offered": "offered_at", "until": "offer_until", "lapsed": "lapsed_at",
  "passed": { "at": "passed_at", "why": "why" },
  "on": "list_on", "cutoff": "list_until",
  "minutes": 30, "most": 3, "lapse": { "most": 2, "days": 30, "back": 14 },
  "quiet": { "from": "22:00", "to": "07:00" },
  "promoted": { "column": "promoted", "minutes": 60 }
}
```

- When a place frees, the first in line whose membership or pack pays is booked, their row settled in
  the same save. `priority` (the business's to set, the higher the sooner) goes before `joined`.
- Somebody with nothing that pays is **offered** the place to buy for `minutes`, where the class has a
  price and the app takes payments online. An offer is made once a class, however it ends. One paid
  for at the last moment has five minutes more. `lapse.most` offers let go by in `lapse.days` days put
  somebody last on every list for `lapse.back` days.
- Somebody who cannot be booked is **passed over**: `passed` says when and why, once. They go on
  waiting and are asked again when a place next frees, a spot back in order included.
- A **test** membership books here as at the door: for whoever joined the list while they rehearsed
  the checkout, however long ago, with the row and the booking entered as sample rows. For nobody else.
- The list closes at `cutoff` (a moment of the class; absent: its start) and with a class called off.
  `on` is a yes/no of the class. `most` is how many classes ahead one person waits for.
- Somebody booked from the list gives the place back for nothing until `promoted.minutes` before the
  class, or the class's own `cancelUntil` if that is later. The booking says `promoted`.
- In the `quiet` hours nothing is offered, and somebody is booked only if there is time, once they are
  told in the morning, to say no. Else the place is open to everybody. Each end is a time or
  `{ "table", "column" }` of the settings.
- Every number may be a settings column. Adminium writes all of the table but `priority`: a create or
  a change from anywhere else answers `403 BOOK_DOOR_ONLY`. The table's `states` allow `waiting` to
  every other state, `offered` to `booked`, `waiting`, `left` and `closed`, and `booked` and `left`
  back to `waiting`.

**An offer for newcomers** (`newcomer`) names the lines of a sale that are sold to somebody new:

```json
"newcomer": {
  "table": "order_lines", "for": "for_person_id",
  "order": { "column": "order_id", "table": "orders", "buyer": "person_id" },
  "when": { "column": "intro", "in": [true] }, "column": "product_id",
  "counts": { "column": "state", "in": ["open", "paid"] },
  "before": [{ "table": "bookings", "person": "person_id",
               "where": [{ "column": "state", "in": ["booked", "attended"] }] }],
  "reason": "intro_reason"
}
```

Somebody is new with no line in an order that `counts` (`lines?` narrows which) and no row of
`before`. It is judged as the sale is saved, for the line's own person or else the buyer, and two
sales at once cannot both be the first. A refusal is told on `column`: `newcomers-only`, or
`needs-sign-in` when nobody is known to buy. Staff sell it all the same with `reason` filled; no
public entry may write that column. Such a line is saved with its order, never alone, and no line
becomes one later (`sold-with-order`).

**The person's door** is `book` on a public entry: their own read of the table (`claimedBy` the
person, level `verified`, `GET`), with `"guardian": true` for a child's too.

Where the site shows some classes to families alone (`family` on an entry of the classes' table),
such a class is no class here for somebody in no family.

| Route | What it does |
|---|---|
| `GET /api/v1/public/book/<ref>/<class key>` | What the person holds for the class, the best first, what a cancel costs, the spots taken. |
| `POST /api/v1/public/book/<ref>/<class key>` | Books: `{ "key", "way"?, "id"?, "spot"?, "total"? }`. `201` made, `200` for the same key again or a late cancel taken back. A price answers with `payUrl`. |
| `POST /api/v1/public/book/<ref>/<class key>/cancel` | `{ "accept": "free" \| "late", "reasonToShow"?: true }`. `free` never costs anything: past the moment it is refused as `late`, with what would be lost. |
| `GET /api/v1/public/book/<ref>/mine` | The coming bookings, and what pays for each. |
| `POST`, `DELETE /api/v1/public/book/<ref>/<class key>/wait` | Joins a full class's list, or leaves it; an offer is given up the same way. |
| `GET /api/v1/public/book/<ref>/waiting` | What they wait for: their position, what would pay, an offer and until when, and `until`, the last moment a freed place books the next in line. |
| `GET /api/v1/public/book/<ref>/me` | Whether they may buy for themself (`buys`) and whether an offer for newcomers is for them (`newcomer`). |

A guardian names the child in `x-adminium-public-for`. A refusal is `409 PUBLIC_BOOK_REFUSED` with
`params.reason`: `closed`, `started`, `person`, `booked`, `rules`, `blocked`, `owes`, `age`,
`age-unknown`, `overlap`, `opens`, `nothing`, `no-membership`, `starts`, `ends`, `cover`, `week`,
`month`, `no-pack`, `pack-cover`, `pack-from`, `pack-ends`, `used-up`, `pack`, `not-sold`, `minor`,
`pays-off`, `held`, `not-free`, `ask`, `full`, `spot-needed`, `spot`, `spot-taken`, `total`, `late`,
`key`, `not-booked`, `paying`, or of the list `list-off`, `list-over`, `list-most`, `not-full` and
`not-waiting`. A holding that is not theirs is answered as one that does not exist,
and somebody else's debt as `ask`. In the public client: `book.sheet`, `book.place`, `book.cancel`,
`book.mine`, `book.wait`, `book.leave`, `book.waiting`, `book.me`.

**The desk's door** is `GET` and `POST /api/v1/data/<connection>/<table>/book`, `…/book/cancel` and
`…/book/spot`, for a role that may create bookings, on a class it reaches; the person by key when it
reaches them, or by their exact address. It has every place, waits for no opening, and books until
the class is over. `GET …/book/list?session=` reads who waits, in line, with what each would be booked
by; `POST …/book/wait` and `…/book/leave` put somebody on the list and take them off. A refusal is
`409 BOOK_REFUSED` with the same reasons.
