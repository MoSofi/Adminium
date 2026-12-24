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
  from there by the add-on's own links. Never by a name or an address, so a stop
  typed in by hand is not found this way: whoever keeps the add-on's rows empties that one.
- A search and a download hold those rows; an erasure empties the columns and leaves the rest of the
  row, or deletes the row where the table says `"delete"`. It does so while the add-on is switched
  off for the app too, and when the law keeps the app's own row.
- A listed table is one the action adds rows to, or links to a listed table that is reached. One
  with nothing of the person on it is listed with no column (`[]`) when another is reached through it.
- A column is one an erasure can empty: never a key, a link, the row's state or a worked-out value;
  a date is nullable. A column of a listed table that is marked `personal` has to be listed.
- A table that says `"delete"` is one nothing links to and nothing adds up.

An app whose posting carries people is not installed, connected or updated together with an add-on
whose action says nothing of them (`PEOPLE_NOT_REACHED`): erasing somebody would leave their details
there. The add-on is updated first.

Three limits. "Delete my details" on the app's own pages empties the app's rows and copies, and does
not reach the add-on's: an erasure in the dashboard does. When the app's row was deleted before the
person was erased, nothing leads from the person to what was made of it. And an add-on that was
removed with its tables kept is not reached until it is installed again.

The owner can switch campaigns off for a table, or name another column for the address or the
name, on the table's e-mail sheet. That is the owner's word and stays theirs across updates.
