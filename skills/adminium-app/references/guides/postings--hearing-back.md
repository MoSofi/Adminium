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
    "hears": { "part_state": "state", "part_got": "got", "part_due": "expected_on" },
    "receipt": "part_receipt"
  }
]
```

On the left a column of the app's table, on the right one the action **tells**. `receipt` names one
more column of the table, a whole number that may be empty: Adminium keeps there which posting the
row waits on, and gives an answer only to the row that holds it. A new row that comes to an old
one's key (after a delete, or an app removed and installed again) holds none and is told nothing.

The add-on lists what it tells in its own manifest, and nothing else ever leaves it. A secret or
personal data (marked so, or known by its name, as `email` is) is never told: link the person from
the app's own table.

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
- **Nobody else writes these columns**, the receipt among them. What a form, an import or a rule sends for one is left out.
  Who may read them is said by the app's roles, as for any column; a role needs no access to the
  add-on's tables.
- When a row was posted, given back and posted again, only the **newest** round counts. Lines
  (`via`) each hear their own.
- **What is erased stays erased.** When a person's details are deleted and one of these columns held
  some, the row lets go of its receipt too, and hears nothing more.
- The two columns hold the same kind of value. A column with a list of values must take each one it
  may be told, and a text column must be long enough for it.
- A column that hears starts empty (no `default`), and the posting reads neither it nor a formula
  over it.

The columns are empty until the add-on answers, and stay so while it is not there: plan the page for
that. When the add-on is removed, the last answer stands. When it comes back, or an update tells
more than the last version did, Adminium looks through the rows and brings them up to date; it also
looks once a day. An add-on too old to tell a column stops nothing: the posting runs and that column
stays empty. A row posted before the app's version that hears has no receipt: it hears once it is
posted again.

When the app's row refuses the answer (a limit on the column, a rule of its own), the save is tried
again twice. Then the add-on's row stands, the refusal is on the audit log as `ledger.refused` with
the reason `answer-refused`, and the owner is told once a day for each rule.

If hearing makes the row post again, and that moves the add-on's row, which is heard again, Adminium
stops after three rounds.
