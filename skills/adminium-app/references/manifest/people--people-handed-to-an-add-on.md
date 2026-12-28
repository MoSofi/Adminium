<!-- produced from apps/docs/src/content/docs/reference/manifest.md § People — People handed to an add-on; do not edit -->

# Manifest spec: People — People handed to an add-on

### People handed to an add-on

A [posting](https://docs.adminium.dev/reference/manifest/#postings) may hand a person over: an order becomes a stop on a van's round, and the
add-on's row then holds the customer's name and address. Two lines say so, one on each side.

The app names the posting among the copies of the person:

```json
"people": [{ "table": "customers", "kind": "people", "email": "email", "name": "name",
  "copies": [
    { "table": "orders", "column": "email", "holds": "email", "via": "customer_id" },
    { "posting": "van" }
  ] }]
```

The add-on says, on the [action](https://docs.adminium.dev/reference/manifest/#ledgers), which of its rows hold them:

```json
"holdsPeople": {
  "stops": ["name", "email", "phone", "line1", "postcode", "town", "note"],
  "handovers": ["to_name", "left_where"],
  "tries": [],
  "proofs": "delete"
}
```

- The posting's table is this entry's table, one of its copy tables, or a table that links (`fk`) to
  one of those. `"table"` is added only when two tables have a posting of that id.
- Adminium finds the add-on's rows by the receipts of the person's own rows, of every round, and
  from there by the add-on's own links. Among the rows this posting made, it also finds those that
  hold the person's address, or name the person's row (`"<name>_table"`, `"<name>_row"`), so a copy is
  found when the order behind it was deleted. A stop typed in by hand is not found this way: whoever
  keeps the add-on's rows empties that one.
- Somebody else may be on the row: Ben's order with Lea's address on it. Then only what came from
  her columns, or holds her address, is Lea's. Ben's name, door and photos stay, and Lea's download
  holds none of them. Where the order is gone and the name on the row is not hers, an erasure empties
  the row, and a download holds only what is surely hers.
- An add-on may put a second customer's order into a row it already has. The row is found for both,
  and let go of with the last of its orders. While the other order is there, an erasure takes only the
  person's own name, address and number off the row, and the door stays for the other delivery. What
  else the add-on wrote on it about them, in words of its own, stays until the last order goes, so a
  row for each is better.
- A search and a download hold those rows; an erasure empties the columns and leaves the rest of the
  row, or deletes the row where the table says `"delete"`. It does so while the add-on is switched
  off for the app too, and when the law keeps the app's own row.
- A listed table is one the action adds rows to, or links to a listed table that is reached. One
  with nothing of the person on it is listed with no column (`[]`) when another is reached through it.
- A column is one an erasure can empty: never a key, a link, the row's state or a worked-out value;
  a date is nullable. A column of a listed table that is marked `personal` has to be listed.
- A table that says `"delete"` is one nothing links to and nothing adds up.
- A table with [`holders`](https://docs.adminium.dev/guides/add-ons-with-tables/#rows-a-person-holds) says itself who is on its rows, and when they may lose them. It is
  listed here with no column, as the way to what links to it, or not at all: so each row is found once.
- When the app's row is gone, by its [record class](https://docs.adminium.dev/reference/manifest/#what-an-app-keeps-and-for-how-long) or because somebody deleted it,
  what the add-on lists goes by the period of a class of that table whose rows are deleted
  (`"then": "delete"` or `"bundle"`), counted from the day the row was last handed over. Nothing is
  announced beforehand: the audit log says how many went (`copiesAtAddOns`). While the app's row is
  there, the add-on's stays as it is, and so does a row that is linked to one that goes but was made
  of an order that is still there.
- While somebody is on hold, such a row goes only when it is certainly somebody else's. The person is
  looked for by the key of their row, by their address and their number, and by whom the deleted row
  had named, as the audit log and the removed-row history kept it. A row nobody can place stays until
  the hold is lifted: **Record keeping** says how many there are and in which tables, and never whose.

An app whose posting carries people is not installed, connected or updated together with an add-on
whose action says nothing of them (`PEOPLE_NOT_REACHED`): erasing somebody would leave their details
there. The add-on is updated first. One that is switched off doesn't hold up the app's update, since
nothing is handed to it; switching it on again is refused until it is updated.

Three limits. A copy left in an add-on from the time it said nothing of them is not found later: once
the add-on is updated, an erasure reaches the people removed from then on, and what stayed of somebody
removed before is emptied by hand. "Delete my details" on the app's own pages reaches the add-on's rows where the entry
says `"forget": { "copies": true }`, by the receipts of the rows linked to the person. Without it the app
keeps its copies and so does the add-on. And an add-on that was removed with its tables kept is not
reached until it is installed again.

The owner can switch campaigns off for a table, or name another column for the address or the
name, on the table's e-mail sheet. That is the owner's word and stays theirs across updates.
