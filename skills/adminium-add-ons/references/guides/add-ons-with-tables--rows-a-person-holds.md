<!-- produced from apps/docs/src/content/docs/guides/add-ons-with-tables.md § Rows a person holds; do not edit -->

# Add-ons that keep tables of their own: Rows a person holds

A pack of visits, a gift card or a membership belongs to somebody. When that person asks to be
forgotten, the row keeps their name while it is still worth something, and loses it after. The table
says how to tell, with `holders`:

```json
{
  "ref": "passes",
  "holders": {
    "live": { "status": "status", "open": ["issued"], "left": "uses_left", "until": "expires_on" },
    "people": [{ "email": "holder_email", "name": "holder_name", "phone": "mobile", "key": "holder_key", "forgotten": "holder_forgotten" }]
  },
  "columns": [ ... ]
}
```

- **`live`**: the row is worth something while `status` is one of `open`, `left` is above zero and
  `until` has not passed. A status listed in `waiting` counts whatever `left` says.
- **`people`**, 1 to 3: each person a row can name. `email` and `name` are their columns; `key` is the
  column ruled `customerKey` of the address; `sale` (`{ "table", "row" }`) names the columns that say
  which row of an app sold it. `forgotten` is a yes/no column, set when the person asks. Two entries
  with the same `forgotten` are one person.
- **`phone`**: the column with their number. Name it when somebody can hold a row with a number and no
  address (they joined at the till): the search, the download and the erasure by phone then find them,
  by the exact number. On a row that has an address, only the number goes. Needs Adminium 0.4.17.

An entry needs a `key`, a `sale` or a `phone`, and every column that is emptied must be `nullable`. What
hangs off such a row (its visits, its money in and out) is in the person's download without being named
here: mark a column of yours `personal` or `plainText` when it may say something of somebody else.
