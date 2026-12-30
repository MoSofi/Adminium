<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — Tables; do not edit -->

# Manifest spec: requiredSchema — Tables

### Tables

| Field | Required | Rule |
|---|---|---|
| `ref` | yes | snake_case. The table's short name. |
| `columns` | yes | At least one. Column refs must be unique within the table. |
| `label` | no | A [label](https://docs.adminium.dev/reference/manifest/#conventions) for one row ("Category"): form titles, buttons, empty states, link fields. Without it Adminium names the table from its real name. |
| `labelPlural` | no | A label for the table ("Categories"). Needs `label`. |
| `keyField` | no | The column that names a row wherever another table links to it (a category's `name`, an order's `number`). Must be one of the table's columns. A key field that is no name a person reads (an e-mail address, a phone number, a personal or secret column, the last digits of a card, anything of four characters or fewer) names nothing: the link is named by the column Adminium would pick without it. |
| `shape` | no | `<name>@<version>`, such as `menu@1`. Two apps that declare the same shape on a table can use one table between them. See [Shared tables](https://docs.adminium.dev/reference/manifest/#shared-tables). |
| `builtOn` | no | `<add-on key>/<shape name>@<version>`, such as `invoices/invoice@1`: the table is built on a shape an add-on defines. Needs `part`. See [Tables built on an add-on's shape](https://docs.adminium.dev/reference/manifest/#tables-built-on-an-add-ons-shape). A table has `shape` or `builtOn`, not both. |
| `part` | with `builtOn` | snake_case: which part of the shape the table is (`document`, `lines`, `payments`). Only a table with `builtOn` has one. |
| `capacity` | no | A limit on how much of a pool the table's rows may take (a time slot, a ticket type, a room type's nights), or a list of up to three; see [Capacity](https://docs.adminium.dev/reference/manifest/#capacity). |
| `booking` | no | Rows that book a person's time, never overlapping; see [Booking](https://docs.adminium.dev/reference/manifest/#booking). A table has `capacity` or `booking`, not both. |
| `connectedAccounts` | no | Each row may connect its own outside account (a team member's calendar) through the add-ons it names: `{ "from", "address"?, "name"?, "active"? }`. `from` lists add-ons the app requires or suggests, `address` is the column a connect link is sent to, `name` the column naming the person, and `active` a bool whose row, switched off, has its connection ended. A role's `accounts:@:connect`, `send-link` and `disconnect` grants name who may act. Needs Adminium 0.3.71. |
| `occupies` | no | Rows that take a resource for a time (a room for an hour, a van for a day), never overlapping; see [A resource and a time](https://docs.adminium.dev/reference/manifest/#a-resource-and-a-time). A table has one of `capacity`, `booking` and `occupies`. Needs Adminium 0.3.28. |
| `timetable` | no | Dated rows Adminium makes from a weekly timetable and keeps in step with it (the classes of a studio); see [A weekly timetable](https://docs.adminium.dev/reference/manifest/#a-weekly-timetable). |
| `fromTemplate` | no | A new row made from a template gets the template's own rows (a trip its days, parts and rooms), one list or up to four; see [A row made from a template](https://docs.adminium.dev/reference/manifest/#a-row-made-from-a-template). An app's only. Needs Adminium 0.3.80; several lists need 0.4.29. |
| `book` | no | Places in a class (a course, a tour), booked by what a person holds: a membership, a pack, a price of its own, or nothing; see [A place booked by what a person holds](https://docs.adminium.dev/reference/manifest/#a-place-booked-by-what-a-person-holds). Needs Adminium 0.4.9. |
| `access` | no | `"named"`: only a role that names the table reaches it, never one that may use every table. See [Whose a row is](https://docs.adminium.dev/reference/manifest/#whose-a-row-is). On an add-on's table needs Adminium 0.4.17. |
| `states` | no | The states a row moves through, what is locked in each, and the child tables tied to them; see [States](https://docs.adminium.dev/reference/manifest/#states). |
| `unique` | no | 1–8 sets of 2–4 columns no two rows may hold the same values in together; see [Columns unique together](https://docs.adminium.dev/reference/manifest/#columns-unique-together). |
| `module` | no | The [part](https://docs.adminium.dev/reference/manifest/#parts) of the app the table belongs to. Needs Adminium 0.3.28. |
| `removal` | no | `{ "reason"?: true \| "required", "history"?: true }`: a removal of a row takes a reason, and the removed row stays readable through a row it linked to; see [Removed rows](https://docs.adminium.dev/reference/manifest/#removed-rows). Needs Adminium 0.3.35. |
| `history` | no | `"named"`: when, how and by whom a row was changed is told only to a role that holds `history` on the table; see [Who reads a row's history](https://docs.adminium.dev/reference/manifest/#who-reads-a-rows-history). Absent, whoever reads a row reads its history. Needs Adminium 0.4.17. |
| `keep` | no | `{ "law": "tax" \| "health" \| "contract" \| "safety" \| "working-time" }`: the law makes the business keep the table's rows; see [Kept by law](https://docs.adminium.dev/reference/manifest/#kept-by-law). Needs Adminium 0.3.38. |
| `holders` | no | An add-on's own table only: who holds a row that is worth something (a pack, a gift card), and when it stops being worth anything, so that "delete my details" and an erasure know what to keep and for how long. See [Rows a person holds](https://docs.adminium.dev/guides/add-ons-with-tables/#rows-a-person-holds). Needs Adminium 0.3.71. |
| `exclude` | no | `true`: the table is left out of Adminium. No list, form or link shows it, and no page may be bound to it. Installed as the table's exclude mark, which the operator may change. Needs Adminium 0.3.49. |
| `existingCustomers` | no | `true`, on a table listed in [`people`](https://docs.adminium.dev/reference/manifest/#people): the source let existing customers get marketing mail. An install never switches it on; it says so, for someone who sends campaigns to tick. Needs Adminium 0.3.49. |
| `switchedOff` | no | `{ "postings"?: [1–6 posting ids], "adjust"?: true }`: the table's [postings](https://docs.adminium.dev/reference/manifest/#postings) and its [price rule](https://docs.adminium.dev/reference/manifest/#a-price-an-add-on-lowers), installed but kept switched off. Each posting must be one of the table's own, and `adjust` needs the table's `adjust`. Needs Adminium 0.3.49. |
| `name` | no | A self-made app's only: the table's real name, when it is not the ref (`Order Lines`). See [A table's real name and schema](https://docs.adminium.dev/reference/manifest/#a-tables-real-name-and-schema). Needs Adminium 0.3.49. |
| `schema` | no | A self-made app's only: the Postgres schema the table is in (`sales`). Needs Adminium 0.3.49. |
| `retired` | no | An app's only: 1–8 columns the app no longer declares and the table still keeps, each `{ "column", "link"? }`. The update that retires one makes it optional and, with `link`, turns its values into links; see [Retired columns](https://docs.adminium.dev/reference/manifest/#retired-columns). |

`label`, `labelPlural`, `keyField` and every column `label` are installed as the operator's own
labels would be. The operator can rename anything; a name they changed is theirs, and a later
version of the app does not overwrite it.
