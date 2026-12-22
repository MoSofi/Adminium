<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — A weekly timetable; do not edit -->

# Manifest spec: requiredSchema — A weekly timetable

### A weekly timetable

`timetable` sits on a table of dated rows (the classes of a studio) and makes them from a table of
weekly slots: one row a slot a week, so many weeks ahead, on the venue's clock. It keeps the rows to
come in step with their slot, leaves alone what somebody changed by hand, and writes down each row it
could not make. Needs Adminium 0.4.9. An app's word only, never an add-on's.

```json
"timetable": {
  "slots": { "table": "weekly_classes", "link": "slot_id", "day": "slot_on",
             "weekday": "weekday", "starts": "starts", "minutes": "minutes",
             "from": "from_on", "until": "until_on", "active": "active", "place": "location_id" },
  "time": { "start": "starts_at", "end": "ends_at", "byHand": "time_by_hand" },
  "carries": [
    { "byHand": "room_by_hand", "columns": [{ "column": "room_id", "from": "room_id" }] },
    { "byHand": "places_by_hand", "columns": [{ "column": "places", "from": "places" }] },
    { "byHand": "kind_by_hand", "columns": [{ "column": "class_type_id", "from": "class_type_id" }], "kept": true }
  ],
  "person": { "column": "teacher_id", "from": "teacher_id", "usual": "usual_teacher_id" },
  "ahead": { "table": "settings", "column": "weeks_ahead" },
  "state": { "column": "state", "open": "planned", "cancelled": "cancelled" },
  "held": ["booked", "waiting"],
  "place": "location_id",
  "closures": { "table": "closures", "from": "from_on", "to": "to_on", "active": "active", "place": "location_id" },
  "refusals": { "table": "classes_not_made", "link": "slot_id", "day": "slot_on", "reason": "reason",
                "reasons": [{ "resource": "teacher_id", "value": "teacher" }, { "resource": "room_id", "value": "room" }],
                "other": "other", "detail": "detail", "seen": "seen" },
  "refresh": ["teacher_id"],
  "rules": [
    { "column": "cancel_until", "neverEarlier": true,
      "hoursBefore": [{ "via": "class_type_id", "column": "cancel_hours" },
                      { "via": "location_id", "column": "cancel_hours" },
                      { "table": "settings", "column": "cancel_hours" }] }
  ]
}
```

| Field | Required | Rule |
|---|---|---|
| `slots` | yes | The table of weekly slots, and in it: `weekday` (an enum of exactly `mon` to `sun`, in that order), `starts` (a `text` column holding `HH:MM`), `minutes`, and if the app has them `from` and `until` (dates, an empty one is no bound), `active`, `since` (a change of the slot holds from this day; rows of earlier days are left as they are) and `place`. `link` and `day` are columns of this table: the slot a row came from, and the day of the slot it stands for. Both are nullable and unique together. |
| `time` | yes | The row's `start` and `end` (`timestamptz`), and the yes or no that says somebody changed its time (`byHand`). |
| `carries` | no | What else a slot gives its rows, in groups of columns, each with its own `byHand` mark. `kept: true` also leaves a group alone while somebody is in the row. |
| `person` | no | Who is there (`column`, taken from the slot's `from`), and who usually is (`usual`, nullable). |
| `ahead` | yes | How many weeks ahead rows are made: 1 to 52, or a setting. |
| `state` | yes | The row's state column, the state it is made and changed in (`open`), and `cancelled`. |
| `held` | yes | One to four `int` columns that count people in the row (booked, waiting). Somebody is in it while one is above none. |
| `closures` | no | Days with no rows: `from` and `to`, both counted, and if the app has them `active` and `place`. A closure with no place closes every place. With `place`, name the row's `place` and `slots.place` too. |
| `refusals` | yes | Where a row that could not be made or moved is written down, once a slot and day (unique together): the `reason` for each resource the rows take ([`occupies`](https://docs.adminium.dev/reference/manifest/#a-resource-and-a-time)), or `other`; in `detail` the name and time of what is in the way, when it is at the same place. |
| `refresh` | no | Links whose copies (`copy` with `mode: "always"`) are read again on every row to come, with the copies through what those fill: a teacher's pay rule, and its figures. |
| `rules` | no | Columns worked out on every row; see below. |

**A run compares, it does not remember.** On a new day, and whenever something the word reads is
written, one job per connection compares the slots with the rows and writes what differs, one row a
write, through the same rules as any save: the teacher and the room under their locks, places,
states, the rows that follow. The audit log says "Timetable". A run that finds nothing to do writes
nothing.

**What it does with a slot that changes.**

- Another time: every row to come moves, with or without people in it. One whose time was changed by
  hand stays.
- Another weekday: an empty row moves to the new day of its week. One somebody is in stays on its day.
- Switched off, ended, or a day that is closed: an empty row is deleted, or cancelled while other rows
  still name it. One somebody is in stays until a person cancels it, or the last person takes their booking back. If the slot or the day opens again,
  the empty ones are made again.
- A slot has one row a week. A week that has one already, a cancelled one too, gets no second: a
  cancelled class never comes back.
- A row that has started is never touched, and none is made or moved into the past.
- A stand-in (`column` differs from `usual`) stays when the slot gets another person; only `usual` changes.

**What was changed by hand.** Anybody's change of a column a slot carries sets the mark of its group, in
the same save. Clear the mark, and the slot has the group back. The mark guards the columns, not the
row: an empty row of an ended slot goes all the same.

**What cannot be made** (the teacher or the room is taken) is written down and tried again at every run;
a row that could not move stays where it was. The note goes once the row is made.

**A clock change** leaves a class at six in the evening at six. A time the clocks skip is the hour after,
one they pass twice is the first. The length is counted in real minutes.

`rules` are worked out in every save of a row, one made by hand too, and again on the rows to come when a
rule changes. Nobody else writes these columns. Each reads *levels*, most specific first, and takes the
first that is filled in: `{ "via", "column" }` is a column of the row a link names, `{ "table", "column" }`
a setting.

| Rule | What it works out |
|---|---|
| `{ "column", "hoursBefore": [levels], "of"?, "neverEarlier"? }` | A moment so many hours before the start, or before another worked-out moment (`of`, listed earlier). With `neverEarlier` it does not move earlier on a row somebody is in, unless the row itself moves; a moved row that would then be past it keeps the start instead. |
| `{ "column", "opens": { "days": [levels], "weekly"? } }` | When booking opens: so many days ahead at the row's own time of day. With `weekly` (`when` a setting that `is` a value, `weekday`, `time`) a whole week opens at that moment of the week before it, unless a linked row has days of its own. |
| `{ "column", "takes": [levels] }` | The value itself. |
| `{ "column", "less": [levels], "of" }` | A number of the row less so many, never under none: places bookable online. A number somebody typed, or the slot gives, stands. |
