<!-- produced from apps/docs/src/content/docs/reference/manifest.md § A self-made app — `lookUp`; do not edit -->

# Manifest spec: A self-made app — `lookUp`

### `lookUp`

A pass read at the door: a code on each row (a booking, a ticket) that says whether whoever holds
it may come in now. Not the add-on's `addOn.lookUp`, which finds a card or a voucher. The doors and
the answers are in [Passes at the door](https://docs.adminium.dev/guides/apps/passes/). Needs Adminium 0.4.9.

| Field | Required | Rule |
|---|---|---|
| `table`, `code` | yes | The rows, and the column of the code: a text with `rules.code` of `length` 16 or more and `hiddenFromStaff`, and `rules.secret`. No public entry shows it, takes it, unlocks by it or signs anybody in by it. |
| `person` | yes | `{ "column", "name"?, "email"? }`: the link to the people who sign in, their name, and the address that may be typed instead of a code. |
| `starts`, `ends` | yes | Two moments of the row. |
| `opens` | yes | `{ "minutes", "setting"? }`: good from so many minutes before the start (0 to 1440), to the end. `setting` is a whole number of the settings row that says it instead. |
| `place` | no | `{ "column", "name" }`: a link of the row to where it is, and the column of that table that names it. |
| `state` | yes | `{ "column", "good", "in", "at"? }`: the states a pass is good in, the one letting somebody in moves to, and the moment that says when. |
| `show` | no | Up to 16 columns of the row the desk's answer shows. |
| `signed` | no | `{ "table", "person", "of", "where" }`: a text everybody agrees to once. The kept yeses, their links to the person and to the text, and which text is in force (`where`, 1 or 2 of `{ "column", "in" }`). |
| `screen` | no | The screen by the door: `key`, one of `publicKeys` with `requiresStaff`; `show`; `set`, values written on the row beside the move; `address: true` when an address may be typed; `signs`, `{ "name", "set"? }`, when the text may be agreed to there. The table needs `belongs`. |
