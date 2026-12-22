<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Sample data — Sample members; do not edit -->

# Manifest spec: Sample data — Sample members

### Sample members

An app that sells [memberships](https://docs.adminium.dev/guides/memberships/) may give its demo members whose staff
actions work: with `"memberships": true` in `sampleData`, each member row the sample adds (of a
member table the app's `memberships` maps) is recorded as Adminium's own **test** membership, as
the row reads — its customer, plan, status (by the word's status map), paid-through day, renewal
and trial — and each period row the sample adds that names it becomes one of its periods (its kind,
days, amount and state, by the word's state map). A sample membership is paid by link: a sample has
no card. Credits a period gives are the sample's own rows (a credit unlock naming the member row by
its `@ref`).

```json
"sampleData": { "file": "seeds/school.sample.json", "memberships": true }
```

Each is made on the day its row says the person joined (Adminium 0.4.11): the moment the terms were
accepted (`legal.acceptedAt`), else its start, else the first day of its first period. The 14 days
to withdraw and a minimum term count from there. A sign-up still `pending`, or a row that names no
such day, is made when the sample is added.

A test membership is never renewed, charged or mailed by the daily run, and opens a members-only
entry only to a person rehearsing. A row that does not read (no plan, a status the map does not
name, a customer who holds one there already) is left as a row and said in the server's log.
"Remove sample data" ends each with its member row. Needs a `memberships` entry, and Adminium
0.4.0-rc.17 (the word `sampleData.memberships`).
