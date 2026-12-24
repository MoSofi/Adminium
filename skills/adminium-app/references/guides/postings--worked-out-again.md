<!-- produced from apps/docs/src/content/docs/guides/apps/postings.md § Worked out again; do not edit -->

# Rows that post into an add-on's ledger: Worked out again

The add-on's code may answer with no row at all: it had nothing to go by, or it caught a fault of its
own so that the save would not be lost (somebody clocks in at the door, and the hours can wait). The
row is saved, and nothing stands behind it.

An action can let such a row be asked for again. It says whose right that takes, by a table of the
add-on where rows are put right by hand:

```json
"tap": { "phases": ["post"], "again": { "table": "corrections", "may": "update" }, … }
```

The add-on's page then asks with
[`useWorkOutAgain`](https://docs.adminium.dev/guides/add-ons-with-tables/#the-data-kit), or anything with a session or an API
key asks with `POST /api/v1/ledgers/{addOn}/{ledger}/again` and
`{ "connectionId", "table", "row", "posting" }`.

- **Only what produced nothing.** A row whose posting wrote something is left alone, so asking twice,
  or two people asking at once, writes once. A row let through while the add-on could not be asked is
  worked out by the same call.
- **Only where the rule takes.** The row must stand at the rule's `post` point now, and not at its
  `reverse` point. A draft is never posted this way.
- **Only with the right, and only rows the person can see.** The person needs the right the action
  names, and reads the row under their own role's limits. Someone who may correct only some rows, but
  reads all of the rows asked about, is refused: which of them are theirs to correct cannot be told.
- **As things are now.** The code is handed the row, its reads and the clock of this moment. A row
  from before the rule was there can be asked for too, and is then taken as the rule takes it.
- An action without `again` is worked out again for nobody.
