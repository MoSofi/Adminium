<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Add-on manifests — PIN doors; do not edit -->

# Manifest spec: Add-on manifests — PIN doors

### PIN doors

`pinDoors` puts a shared tablet at the door: people touch their name, type a PIN and press a button,
signed in to nothing. Adminium serves the page (`/x/pin`), keeps the tablets and the PINs, and writes
the row. The guide [explains it with an example](https://docs.adminium.dev/guides/add-ons/shared-tablet/). A manifest that
declares it sets `compatibility.minAdminiumVersion` to `0.4.17` or later. An add-on declares 1 or 2.

Every table a door names is the add-on's own, and none is private, special or read-logged: a shared
tablet never reaches such a table. One with `access: 'named'` may be the table an act makes its row in,
as long as the door reads nothing of it: it is not the table of `people`, `places`, `keepers` or `next`.

| Field | Rule |
|---|---|
| `id` | Kebab-case, unique among the add-on's doors |
| `title` | What the page is called, by language |
| `people.table` | One row for each person and place. Somebody who works at two places has a row for each |
| `people.who` | Whose PIN it is: the same value in two rows is one person with one PIN |
| `people.name` | The short name everybody at the door may read |
| `people.place` | A link to `places.table` |
| `people.where` | Which rows stand on the list: 1–4 of `{ "column", "eq" }`, all of which hold |
| `people.number` | What a person types where the names are switched off |
| `people.here` | `{ "column", "in" }`: who is there now, shown by a green point |
| `people.user`, `people.email` | Their account (a staff column) and their address: a new start code is told there |
| `places` | `table`, `name` and `timeZone` (an IANA name): a day is counted by the clock of the place |
| `keepers` | `table`, `place`, `user` and an optional yes-or-no column `while`: who looks after the tablets, start codes and noted taps of a place, beside whoever may update `places.table`. Where it is `people.table`, a row counts only while `people.where` holds |
| `acts` | 1–6 buttons, see below |
| `sortedUntil` | A moment of the person's row after which no button is likelier than another: all stand large |
| `writes` | The columns Adminium fills in, see below |
| `next` | What is planned: `table`, `row` (a link to `people.table`), `starts`, `ends`, and optionally `while` (`{ "column", "in" }`), `says` (a text: the job), `label` ("Your shift {value}") and `none` (what is said when nothing is planned). It also puts whoever starts or ends within the hour first |
| `shows` | 1–4 values of the person's own row, read after the right PIN: `{ "column", "label", "as"?, "more"? }`. "{value}" in a label is where the value goes; `"as": "minutes"` says a whole number as hours and minutes; `more` is 1–4 further values that open by a touch |
| `settings` | Columns of `addOn.settingsTable` the owner turns the door with: `on` and `names` and `here` (yes or no), `digits` (4 or 6) |

A column in `shows`, `more` or `next.says` is never a secret, a code, a link, a member of staff or
personal data.

**An act** makes one row and changes none:

| Field | Rule |
|---|---|
| `id`, `label` | Its name, kebab-case, and the words on its button |
| `hint` | A smaller second line, for two buttons that do nearly the same |
| `icon` | `in`, `break`, `back` or `out` |
| `done` | What is said once it is written, with "{time}" where the time goes |
| `first` | `{ "column", "in" }`: when the button is the likely one. It then stands large. It is offered at any time |
| `only` | `{ "column", "past": true }`: offered only once this moment has passed. For a button beside the others; at least one act has no `only` |
| `create` | `{ "table", "set" }`: the row, with fixed values. `set` never names a column of `writes` |

**`writes`** names columns of every table an act creates in:

| Field | Column |
|---|---|
| `row` | The link to the person's row |
| `saidAt` | The moment of the press |
| `saidOn`, `dayBefore` | Its day at the place, and the day before it |
| `device` | The tablet's name: a text of 64 characters or more |
| `codeRound` | Which of the person's start codes the PIN goes back to: 1 for the first |
| `doubt` | Why the time may not be true: a nullable choice of `before-seen`, `ahead` and `clock` |
| `late` | Whether the tablet had no signal and sent it later |
| `channel` | `{ "column", "is" }`: how the row came |
| `key` | The press's own key: a unique text of 64 characters or more. Sent twice, it makes one row |

`row`, `saidAt`, `device`, `doubt` and `key` are required. A row made at a door passes the add-on's own
rules like any other. One that a rule refuses is noted for the lead, never lost.
