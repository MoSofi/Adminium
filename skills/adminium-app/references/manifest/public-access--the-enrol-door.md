<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Public access — The enrol door; do not edit -->

# Manifest spec: Public access — The enrol door

### The enrol door

`enrol` on a person's own read of their enrolments (`claimedBy`, level `verified`, `GET`) opens
`POST /api/v1/public/enrol/<ref>/<target key>` with `{ "way": "free" }`, `{ "way": "credit",
"membership"?: "<member row key>" }` or `{ "way": "membership", "membership"?: "<member row key>" }`
(`enrol(ref, id, input)` in the public client). Adminium
writes the rows a course's gate reads, with its own values; a browser names the course and the way
and nothing else.

| Field | Rule |
|---|---|
| `target` | `{ "column", "where"? }`: this table's link to what is enrolled into, and what that row must hold for any way (a draft course is not there: `404`). |
| `person` | Conditions on the person's own row, each met, or nothing is written (`reason: "person"`). |
| `values` | Values every enrolment the door writes holds (`{ "state": "active" }`). An enrolment already there that no longer holds them (ended by the school) is refused (`exists`). |
| `at` | A moment or date column of the enrolment stamped now. |
| `free` | `{ "where", "values"? }`: the target row's conditions for a free enrolment, and its values. |
| `credit` | `{ "where", "membership": { "table" }, "plan": { "table", "credits", "where"? }, "unlocks": { "table", "by", "target", "membership", "period", "where"? }, "cover"?: { "table", "plan", "column" }, "values"? }`. A credit of a membership of the person's own, current and live (a test one while they rehearse), of the app's member table, whose plan holds `plan.where` and (with `cover`) names the target, with fewer of this month's `unlocks` (`period` `YYYY-MM` on the venue's clock, holding `unlocks.where`) than the plan's `credits`. The credit row is written, then the enrolment if there is none; a credit already opening the target spends nothing; of two racing for the last credit, the later is taken back. |
| `membership` | `{ "where"?, "membership": { "table", "column" }, "plan": { "table", "where"? }, "cover"?: { "table", "plan", "column" }, "everything"?: { "column", "in" }, "values"? }`, with `cover`, `everything` or both. A membership of the person's own, current and live (a test one while they rehearse), of the app's member table, whose plan holds `plan.where` and opens the target: every target when the plan row's `everything.column` holds one of `everything.in` (`"covers": "all"`), or the targets the plans' link table `cover` names for it (a collection). The enrolment is written with `values` and names that membership's member row in `membership.column` (a link to the member table, which no value fills). One already held by an ended membership is tied to the current one; one held another way is answered as it is. A plan that opens nothing this way (one that gives credits, left out by `plan.where`) is `plan`; no current membership of the person's own (a key of somebody else's is none) is `membership`. Needs Adminium 0.4.2 (the word `publicAccess.enrol.membership`). |

Conditions are `{ "column", "in": [...] }` or `{ "column", "empty": true/false }`. The person and
the target are `unique` together on the table. A gate source on the table that would open on the
credit way's enrolment by itself (with no membership behind it) is refused at install: the credit
row opens the course, and only while its membership is current. A gate source that would open on
the membership way's enrolment by its values alone is refused too: it opens on one only through a
`member` condition on the column that names the membership (`{ "column": "membership_id", "member":
{ "table": "memberships" } }`), so a member who stops paying loses the course at once, the enrolment
and their progress kept. The entry's `requireSetting` and
`requirePayments` hold for the door (`403 PUBLIC_SWITCHED_OFF`). An enrolment already there is answered (`200`,
`created: false`). A refusal is `409 PUBLIC_ENROL_REFUSED` with `params.reason` `way`, `person`,
`membership`, `plan`, `credits` or `exists`. See [Course gates](https://docs.adminium.dev/guides/apps/course-gates/#enrolling-from-the-page-the-enrol-door).
Needs Adminium 0.4.0-rc.19 (the word `publicAccess.enrol`).
