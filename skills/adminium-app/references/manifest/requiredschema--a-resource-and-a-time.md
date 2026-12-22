<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — A resource and a time; do not edit -->

# Manifest spec: requiredSchema — A resource and a time

### A resource and a time

`occupies` is the plain rule beside [Booking](https://docs.adminium.dev/reference/manifest/#booking): a row takes a resource for a time, and no
two counted rows of one resource overlap. A showroom bay booked from two to three is not booked
again at half past two; a demo van is out once a day. It has no kinds of visit, nobody to pick, no
grid and no window. Use `booking` when people are booked for visits, and `occupies` for everything
else that can be taken twice by mistake. Needs Adminium 0.3.28.

```json
"occupies": {
  "resource": "space_id", "start": "starts_at", "minutes": "minutes",
  "countWhere": { "column": "state", "values": ["tentative", "confirmed"] },
  "hours": { "table": "space_days", "resource": "space_id", "weekday": "weekday",
             "opens": "opens", "closes": "closes" }
}
```

| Field | Required | Rule |
|---|---|---|
| `resource` | yes | What is taken: a column of the table, usually a foreign key. Or two of them, `["teacher_id", "room_id"]`, for a row that takes both at once (needs Adminium 0.4.9); see below. |
| `start` | one of `start`, `day` | A `timestamptz` column: when the row starts, read in the venue's time zone. Comes with `minutes` or `end`, one of the two. |
| `minutes` | with `start` | An `int` column: how long the row lasts. |
| `end` | with `start` | A `timestamptz` column: when the row ends. It must be after the start. |
| `day` | one of `start`, `day` | A `date` column: the row takes the whole day. Takes no `minutes` and no `end`. |
| `until` | no, with `day` | A `date` column, usually nullable: the last day the row takes, so the row is a span of whole days from `day` to `until`. Empty in a row means the span has no end. Takes no `hours` and no `shared`. |
| `countWhere` | no | `{ "column", "values" }`: only rows whose column holds one of these values take the resource (a cancelled booking takes nothing). Without it every row counts. |
| `hours` | no | The resource's week: `{ "table", "resource", "weekday", "opens"?, "closes"? }`, a table of the app with one row per weekday the resource works. `resource` names what the row's `resource` names; `weekday` is an enum of exactly `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun`, in that order. `opens` and `closes` are `text` columns holding `HH:MM`, both or neither. |
| `shared` | no | `true`: rows may share the resource's time, and only its `hours` are judged (a crew does several jobs on a day it works, and none on its day off). Needs `hours`. |

A row with no resource, or no time yet, takes nothing and is not judged: a visit can wait for its
day. A row that ends as another starts does not overlap it. A timed row may run past midnight and
lasts 30 days at most.

With `hours`, a weekday the resource has no row for is a day it does not work. A timed row must
also lie inside the weekday's `opens` and `closes`, when the rule names them. A resource with no
rows in the table at all keeps no week and is held to none, so a crew made a minute ago can be
booked before its days are written down.

With `until`, a row takes every day from its `day` to its `until`, and both ends count: a cover
that ends on the 14th and another of the same person that starts on the 14th overlap, and the
second is refused. Start it on the 15th instead. A row whose `until` is empty runs "until further
notice": it overlaps every later row of its resource, and a second open-ended row. An `until`
before its `day` is refused with `BOOKING_OUT_OF_RANGE`. A span can be as long as you like.

```json
"occupies": { "resource": "owner_id", "day": "starts_on", "until": "ends_on" }
```

A row can take two resources for the same time: a class takes its teacher and its room. Name both
columns. Each is judged on its own, under its own lock, so a row that names no room still takes its
teacher, and a change that only puts another teacher on the class asks for that teacher's time and
not again for the room's. Two resources are judged for overlap alone: `hours` and `shared` go with
one `resource`.

```json
"occupies": {
  "resource": ["teacher_id", "room_id"], "start": "starts_at", "end": "ends_at",
  "countWhere": { "column": "state", "values": ["planned", "taught"] }
}
```

The refusal of such a row says which of the two is taken: `details.resource` is `teacher_id` or
`room_id`.

The refusal names the column and nothing of the row in the way: not its key and not its days,
because the person writing may not be allowed to read that row.

A write that overlaps is refused with `BOOKING_TAKEN` (409), one on a day the resource does not
work with `BOOKING_CLOSED` (409), one outside the opening times with `BOOKING_OUT_OF_HOURS` and one
whose time cannot be read or is too long with `BOOKING_OUT_OF_RANGE` (both 422). The public API
answers as it does for a booking. Two writers of one resource take turns, so two requests for the
same hour cannot both win. As on a booking table, rows are written one at a time: a batch of
new rows, or a batch change that could move a row's time or resource, is refused. A create of
one row may carry a retry key (`clientKey`), on this table and on a booking table: it is placed
under the same lock and judged by the same rule, the same key again answers the row the first
made, and another key for a time that is taken is refused `BOOKING_TAKEN`. A create with rows
below it is still refused (`CAPACITY_ONE_AT_A_TIME`) when the row that takes the time is its root.

A row of this table (or of a booking table) may itself be a row **below** a staff create: a batch
with its machine booking and the stock it takes, sent as one write. The booking is placed as a
single create places it: the resource's lock (a booking's day) is named from the values it is sent
with, beside the write's other locks, and it is judged under that lock inside the write, against
the rows already there and the tree's own rows of that table. A time that is taken refuses the
whole write (`BOOKING_TAKEN`, with `details.relation` and `details.row` naming the row), and
nothing is written. The row must carry its resource and its time as sent: one that only a fill or
a copy gives them, a quote of such a write, and a guest's are refused `CAPACITY_ONE_AT_A_TIME`.
Needs Adminium 0.3.44.
