<!-- produced from apps/docs/src/content/docs/guides/apps/postings.md § Hearing back; do not edit -->

# Rows that post into an add-on's ledger: Hearing back

A posting asks; what became of it is on the add-on's own row. A part set aside for a repair is
here, or on order until Friday, or used. `hears` brings that back to the row that asked:

```json
"postings": [
  {
    "id": "part",
    "into": { "addOn": "stock", "ledger": "stock", "action": "hold" },
    "reserve": { "on": { "to": ["wanted"] } },
    "map": { "item": "item_id", "quantity": "quantity" },
    "hears": { "part_state": "state", "part_got": "got", "part_due": "expected_on" }
  }
]
```

On the left a column of the app's table, on the right one the action **tells**. The add-on lists
those in its own manifest, and nothing else ever leaves it:

```json
"hold": {
  "tells": { "table": "reservations", "columns": ["state", "got", "expected_on"], "only": { "column": "part_of_id", "set": false } }
}
```

- **Whoever moves the add-on's row is heard**: its ledger, a person on its page, a move made when a
  moment passes, a figure it announces.
- **It is written a moment later**, as a save of its own, by a job that waits in the queue over a
  restart. It writes what the add-on's row says by then, and nothing when the row says so already.
- **It is an ordinary save**: formulas, states' own rules, automations, e-mails and open screens
  follow it, and it is on the record's history. Only locks do not stop it: a part is often used up
  when its job is closed.
- **Nobody else writes these columns.** What a form, an import or a rule sends for one is left out.
  Who may read them is said by the app's roles, as for any column; a role needs no access to the
  add-on's tables.
- When a row was posted, given back and posted again, the add-on's **newest** row counts. Lines
  (`via`) each hear their own.
- The two columns hold the same kind of value. A column with a list of values must take each one it
  may be told.

The columns are empty until the add-on answers, and stay so while it is not there: plan the page for
that. When the add-on is removed, the last answer stands. When it comes back, or an update tells
more than the last version did, Adminium looks through the rows and brings them up to date; it also
looks once a day. An add-on too old to tell a column stops nothing: the posting runs and that column
stays empty.

When the app's row refuses the answer (a limit on the column, a rule of its own), the save is tried
again twice. Then the add-on's row stands, the refusal is on the audit log as `ledger.refused` with
the reason `answer-refused`, and the owner is told once a day for each rule.

If hearing makes the row post again, and that moves the add-on's row, which is heard again, Adminium
stops after three rounds.
