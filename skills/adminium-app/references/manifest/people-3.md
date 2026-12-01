<!-- produced from apps/docs/src/content/docs/reference/manifest.md § People; do not edit -->

# Manifest spec: People

| Field | Required | Rule |
|---|---|---|
| `optOutMark` | no | A `timestamptz` column that is a strict [stamp](https://docs.adminium.dev/reference/manifest/#stamps) (`"strict": true`). Declaring it says the app's staff screens show the line "you can say no to our mail" where they take the address. Only a signed-in staff member's save on such a screen sets it (or a carry, below); never a public page, an import, a rule, an add-on, an API key or sample data. Only marked rows may be mailed as existing customers. The screen says it showed the line with `"optOut": { "shown": true }` beside the row's values (the [data API](https://docs.adminium.dev/reference/rest-api/)'s create or change): the mark is set to now on a create, or on a change of the address, when the row has an address. The stamp's own `on` is never fired; write `{ "set": "now", "on": { "columns": ["email"] }, "strict": true }`. `{ "column", "carryFrom": { "table", "column" } }` also names the mark of the row a person is made from (a claimed enquiry's, itself a strict stamp on another table): the save that makes them sends `"optOut": { "from": "<that row's key>" }`, and the mark comes with them when that row's address is theirs. |
| `carry` | no | Up to 4 things an app update carries over once: `{ "stopList": { "column" } }` puts the address of every row whose column holds a value on the do-not-email list (an old "unsubscribed" mark); `{ "consent": { "from", "via", "column", "latest" } }` writes each person's newest answer on a linked table (`via` links it to this table, `column` is its `bool`, `latest` a date, moment or number that orders the answers) into the `consent` column, as a yes with no record that the first send's review asks about (an answer with no `latest`, an order never confirmed, is none; a person the consent log already holds an answer from keeps it; a person with no address is left alone). It runs on the update that brings it. A carried column is declared in the same manifest: keep it one more release, and drop it in the next. A second update adds nothing. |

`consent`, `customer`, `optOutMark` and `carry` are read to mail the table's people, so an entry
with no `email` names none of them. The `consent` column is not the outbox's `recipient.optIn`:
that is a switch for service mail (a reminder), and the two may differ. A [part](https://docs.adminium.dev/reference/manifest/#parts) left out takes its tables' entries and the copies
kept on them with it. Needs Adminium 0.3.38.

The owner can switch campaigns off for a table, or name another column for the address or the
name, on the table's e-mail sheet. That is the owner's word and stays theirs across updates.
