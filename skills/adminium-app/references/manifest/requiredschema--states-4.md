<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — States; do not edit -->

# Manifest spec: requiredSchema — States

```json
"effects": [
  { "on": { "to": "in_house" }, "via": "room_id", "set": { "status": "occupied" } },
  { "on": { "to": "departed" }, "via": "room_id", "set": { "status": "cleaning" } },
  { "on": { "change": "room_id", "in": ["in_house"] },
    "old": { "set": { "status": "cleaning" } }, "new": { "set": { "status": "occupied" } } }
]
```

There are two kinds that move a row, up to 8 effects a table (and two that hand a value over to
it, [below](https://docs.adminium.dev/reference/manifest/#a-move-that-hands-a-value-over)):

- **On a move** (`on.to`): when this row moves to the state, the row `via` points at moves to the
  state `set` names. At most one such effect per state and link.
- **On a changed link** (`on.change`, a foreign key): when the link really changes while the row
  is in one of `on.in` (before and after the write; absent: any state), the row it pointed at
  moves by `old` and the row it now points at by `new`; either may be left out. A link first set
  or emptied moves only the side there is. One such effect per link. Without `in`, a booked
  guest's room assignment would flip rooms too; a hotel says `in: ["in_house"]`.

`set` names one column, the linked table's state column, and a state one of its listed moves goes
to. The linked row is moved by that declared move and judged as it: its conditions, the limits and
totals it moves, its own states. A row already in the state an effect's `old` side names is left as
it is; a new row already in the state `new` names refuses the whole write (`409`
`STATE_MOVE_REFUSED` with `details.effect: "new"`: the new room is not ready). Any refusal refuses
the whole write.

The linked row is moved by its own table's declared move, with that move's conditions, its lock
and its totals, and not by what the person who made the first move may do to it: whoever may
make the move that sets an effect off thereby moves the linked row too, whatever their role
writes of that table and whichever of its rows they reach. Give an effect only a link whose
row belongs with the row that moves. A link that points at the moving row itself moves nothing.

An effect moves one row, one link away, never a chain. The linked table may not be one whose rows
are lines of another table's states, one that books people by the day, or the app's outbox; the
state it sets may not be one the linked table's own effects start from (a table with effects may
be moved to any other state, its own rows included: a quote that is sent withdraws the quote it
replaces); and the move it makes may not wait for another row, be an
undo, or be judged late by another row's time. A table a project hook watches is refused at run
time. History (an import, sample data) sets off no effect. A move that set off an effect offers no
Undo.

#### A move that hands a value over

Two people swap their shifts, somebody takes a free one, somebody lets one go: a request is
approved, and in the same save the shifts change their people (Adminium 0.4.17).

```json
"effects": [
  { "on": { "to": "approved" }, "where": [{ "column": "kind", "eq": "swap" }],
    "exchange": { "column": "member_id", "while": ["assigned"],
      "between": [{ "via": "shift_id", "holds": "from_member" },
                  { "via": "other_shift_id", "holds": "to_member" }] } },
  { "on": { "to": "approved" }, "where": [{ "column": "kind", "eq": "take" }],
    "hand": { "via": "shift_id", "column": "member_id", "holds": null, "gives": "from_member",
      "while": ["open"], "set": { "state": "assigned" } } },
  { "on": { "to": "approved" }, "where": [{ "column": "kind", "eq": "drop" }],
    "hand": { "via": "shift_id", "column": "member_id", "holds": "from_member", "gives": null,
      "while": ["assigned"], "set": { "state": "open" } } }
]
```

| Field | Rule |
|---|---|
| `on.to` | The state this row moves to. |
| `where` | 1–4 conditions on this row, as the save leaves it. The effect is made only while all hold. Two effects over one link and one state each need a `where`. |
| `exchange` | Two rows of one other table change what they hold in `column`. `between` names each by a link of this row (`via`) and says what it holds (`holds`, a column of this row). |
| `hand` | One row gets a value in `column`: what this row holds in `gives`, or nothing (`gives: null`). `holds` is the column of this row that says what the other row holds now, or `null`: it holds nothing. |
| `column` | A column both rows have: not the key, not the state, not one another rule writes, and for an `exchange` not part of a unique key. `holds` and `gives` hold the same kind of value: a link to the same table, or the same type. |
| `while` | The states the other rows may be in. |
| `set` | `hand` only: a listed move the row makes with it, as an effect's `set`. |

- **What the rows hold is read again.** Every row is held, and compared with what this row says it
  holds. One that holds something else by now, that is in another state, or that is gone refuses the
  whole save: `409` `EXCHANGE_STALE`, and neither the request nor a row changes. So an approval on an
  old screen moves nobody, and of two approvals for one free shift one goes through. A request that
  names nobody, or one row twice, is refused in the same way (`details.reason`).
- **Whoever makes the move needs the change of every row it makes**, unlike an effect that only moves
  a row to a state: the update of that table, the rows their role reaches, and the columns and values
  it writes. A lead of one place cannot approve a swap into another. The refusal is `403`
  `EXCHANGE_FORBIDDEN`, or `COLUMN_FORBIDDEN` for a column their role does not write. Through the
  public API it is always refused. A move Adminium makes by itself (a timed one, a rule's) asks nobody.
- **Each row is a save of its own**: its rules, its totals, its history, and the emails and rules that
  run on it. A limit, and [a resource taken for a time](https://docs.adminium.dev/reference/manifest/#a-resource-and-a-time), are judged for
  all rows of the effect together, so two people who swap the same day are not in each other's way,
  while one who works that day elsewhere refuses it (`409` `BOOKING_TAKEN`). Where the rows' table
  keeps either, many requests cannot be approved in one bulk edit.
- **Who may ask, agree and approve** is not said here. Say it with the column's own
  [`changes`](https://docs.adminium.dev/reference/manifest/#who-may-change-a-column): an approval not by one of the two, an agreement only
  by the other person.

The other table may not be this one, nor one whose rows are changed through a page of their own
(leave requests, tickets, booked places) or that books people, and it may not set off effects of its
own from what it is given. A value an add-on's [`check`](https://docs.adminium.dev/reference/manifest/#a-design-an-add-on-checks) stands on is not handed over
either: the add-on could not be asked.

#### A new child moves its parent

A child row may move the row it belongs to, in the same write: the crew's sign-off, made on a
phone by somebody who reads no job, signs the job off, and the office's counts and the rules that
run on a job signed off follow. Say it on the child, under the parent's `children`, with
`moveOnCreate` (Adminium 0.3.30):

```json
"states": {
  "column": "state", "initial": "open",
  "moves": {
    "open": ["installed"],
    "installed": [{ "to": "signed-off",
                    "requires": { "children": { "sign_offs": 1 }, "where": [{ "column": "blocking_snags", "eq": 0 }] } }]
  },
  "children": {
    "sign_offs": { "via": "job_id", "createIn": ["open", "installed", "signed-off"], "moveOnCreate": "signed-off" }
  }
}
```
