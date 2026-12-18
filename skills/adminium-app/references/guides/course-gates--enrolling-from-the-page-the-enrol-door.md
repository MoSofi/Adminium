<!-- produced from apps/docs/src/content/docs/guides/apps/course-gates.md § Enrolling from the page: the enrol door; do not edit -->

# Courses held by enrolments, credits and classes: Enrolling from the page: the enrol door

A learner enrols themself on a free course, or spends a credit of their membership, through
Adminium's door, never by writing the enrolment (0.4.0-rc.19). The door sits on the person's own
read of their enrolments:

```json
{ "table": "enrolments", "methods": ["GET"], "select": ["id", "course_id", "state", "way"],
  "claimedBy": { "table": "customers", "column": "person_id" }, "level": "verified",
  "enrol": {
    "target": { "column": "course_id", "where": [{ "column": "state", "in": ["published"] }] },
    "values": { "state": "active" },
    "at": "starts_at",
    "free": { "where": [{ "column": "free_signup", "in": [true] }], "values": { "way": "free" } },
    "credit": {
      "where": [{ "column": "credit_able", "in": [true] }],
      "membership": { "table": "memberships" },
      "plan": { "table": "membership_plans", "credits": "credits", "where": [{ "column": "covers", "in": ["credits"] }] },
      "unlocks": { "table": "course_unlocks", "by": "person_id", "target": "course_id", "membership": "membership_id",
                   "period": "period", "where": [{ "column": "recalled_at", "empty": true }] },
      "values": { "way": "credit" }
    }
  } }
```

`POST /api/v1/public/enrol/<ref>/<course>` with `{ "way": "free" }` or `{ "way": "credit",
"membership"?: "<member row key>" }` (`enrol(ref, id, input)` in the public client):

- **free**: the course holds `target.where` and `free.where`; the enrolment is written with
  `values`, the way's `values`, the person, the course and `at` stamped now.
- **credit**: the course holds `credit.where`; a membership of the person's own (Adminium's record,
  live, or test while they rehearse) is current, its plan holds `plan.where` (and, with `cover`, its
  link table names the course), and it has spent fewer of this month's credits (`unlocks` of it
  with this `period`, `YYYY-MM` on the venue's clock, holding `unlocks.where`) than the plan's
  `credits`. A credit row is written, then the enrolment if there is none. A credit of a current
  membership already opening the course spends nothing. Two asks racing for the last credit keep
  one: the later row is taken back and refused.
- `person`: conditions on the person's own row (`[{ "column": "minor", "in": [false] }]`): unmet,
  nothing is written.
- An enrolment already there is answered (`200`, `created: false`); one whose `values` no longer
  hold (an enrolment the school ended) is refused (`exists`).

Refusals are `409 PUBLIC_ENROL_REFUSED` with `params.reason` `way`, `person`, `membership`, `plan`,
`credits` or `exists`; a course the door's `target.where` leaves out answers `404`. The person and
the course must be `unique` together on the enrolments table. The rows go through the write
service: formulas, totals, stamps, rules and emails run as for any row.

A credit enrolment opens the course through its credit row, which stops counting when the
membership lapses. An enrolments source in the gate that opens on the credit's enrolment by
itself would keep the course open for good, so the install refuses it: leave the credit's
enrolments out of that source (`{ "column": "way", "in": ["paid", "free", "office"] }`). A credit
asked for a course the learner holds another way spends nothing (`200`, `created: false`); one
asked for a course whose enrolment the school ended is refused (`exists`); one whose earlier credit
lapsed is spent again, and the enrolment kept. The entry's `requireSetting` and `requirePayments`
hold for the door as for a create (`403 PUBLIC_SWITCHED_OFF`).
