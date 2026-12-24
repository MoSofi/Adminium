<!-- produced from apps/docs/src/content/docs/guides/apps/postings.md § When the row is somebody's leave; do not edit -->

# Rows that post into an add-on's ledger: When the row is somebody's leave

A table with the `leave` word is saved like any other, so its rows can post: a request decided,
moved or withdrawn, a sick report made, extended or ended. The state and the days reach the add-on
as the leave rules decided them.

```json
{
  "id": "away",
  "into": { "addOn": "rota", "ledger": "days", "action": "away" },
  "post": { "on": { "to": ["approved", "reported", "recorded"] } },
  "reverse": { "on": { "to": ["withdrawn", "cancelled"] } },
  "onChange": "repost",
  "map": { "person": "employee_id", "first_day": "first_day", "last_day": "last_day" }
}
```

- Leave ends as `closed` with its days standing: a sickness that is over, leave cut short because
  the person left. Its new last day is posted again, and nothing is given back for good. So `closed`
  belongs in neither list.
- A leave run posts what it changes of a request, on each person's own line: an add-on that says no,
  or cannot answer, leaves that line with the reason and the rest goes on. A recount, which moves
  neither the days nor the state, posts nothing.
- Leave brought over by an opening run is history, like an import: nothing is posted for it.
- Hand over the person and the days, never the kind of leave or the state: whoever reads the plan
  would learn who was ill.

Needs Adminium 0.4.17.
