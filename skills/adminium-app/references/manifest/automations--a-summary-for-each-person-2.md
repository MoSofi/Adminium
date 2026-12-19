<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Automations — A summary for each person; do not edit -->

# Manifest spec: Automations — A summary for each person

A signed-in person asks for their own summary with `POST /api/v1/me/summaries/{ruleId}/send`
(`GET /api/v1/me/summaries` lists the rules that make them one). It takes no body: the rule's own
sections, read as that person at that moment, sent to their own address, also when nothing is in
any section and also while the rule is switched off. Three an hour for each person and rule. A
rule that is not there and a rule that writes to roles the person does not hold answer the same
`404`.

#### What a summary does not do

- It never reads "all rows", and it has no section without an `owner` column: whose a row is in a
  summary is that one staff column, not every way of the table's `belongs`. A rep who covers for a
  colleague, or helps on a colleague's deal, reads those deals on the screen and does not get them
  in their summary.
- "The people they lead" is read when the summary is sent, not when the rule ran: somebody moved
  out of a team, and a manager who stopped leading it, are out of the next summary.
- It reads no private table, no column through a link, and no count of related rows.
- It adds no two sections together and divides no sum by another: one sum, one target. A figure
  made of two conditions (booked plus weighted) is a column of the table, or two figures.
- A line a person has only people with a row in the section or a target; it sorts by name.
- It keeps no copy: the job that makes it holds the rule's sections and the person's id, and the
  mail's own job holds the mail sealed. A summary job cannot be queued by hand.
- "This week" is still counted from when the rule ran, whatever hour the person reads it.
