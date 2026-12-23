<!-- produced from apps/docs/src/content/docs/guides/apps/status-pages.md § Ask for an answer; do not edit -->

# A status page by private link: Ask for an answer

An estimate goes out, and its customer says yes or no to each line, on the same page and with the
same link. `answers` says what was sent, where its lines are, and where the answer is kept:

```json
"answers": {
  "table": "estimates", "via": "job_id",
  "title": { "en-US": "Your estimate", "de-DE": "Ihr Kostenvoranschlag" },
  "state": { "column": "state", "open": ["sent"], "to": "answered" },
  "version": "version",
  "seal": "seal",
  "validUntil": "valid_until",
  "while": { "column": "state", "in": ["waiting", "working"] },
  "lines": {
    "table": "estimate_lines", "via": "estimate_id", "orderBy": "position",
    "title": "title", "note": "reason", "marks": ["urgency"], "pictures": "pictures",
    "net": "net", "tax": "tax", "gross": "gross",
    "choose": { "unless": { "column": "kind", "in": ["note"] } }
  },
  "before": "agreed",
  "button": "orderWork",
  "say": ["call", "question"],
  "upTo": { "table": "settings", "column": "online_limit" },
  "terms": { "table": "settings", "column": "terms_url" },
  "record": {
    "table": "answers", "row": "job_id", "of": "estimate_id",
    "lines": { "table": "answer_lines", "via": "answer_id", "of": "line_id" }
  }
},
"pay": { "table": "invoices", "via": "job_id" }
```

**What the reader does.** Nothing is chosen beforehand, and the button waits until every line has a
yes or a no. The page adds up the yeses, and shows the tax in them, what was agreed to before
(`before`) and the last day. The button carries the words a contract needs where it costs something
("Place the order: I agree to pay"), and plain ones where it does not. "Decline everything" takes two
presses. `via` may lead to the page's row or to one of its `lines`: a visit with three bikes shows
each bike's estimate as a card with a button of its own.

**What makes the answer count.** The page sends which card it showed, a yes or no for each line, and
no amount that is believed. Adminium locks the row, and refuses the answer when anything the reader
saw is different now: another version, a changed word at the same total, a day that has passed, a job
that moved on. The reader is told which, and sees what stands now. So an estimate has to hold still
once it is sent. Its table names the sent, the answered and the replaced states in
`states.lock.when`, locks its lines with it (`states.children`), and has a `seal`: a
[stamp](https://docs.adminium.dev/reference/manifest/#stamps) of `hashOf` over all the page shows of it, made as it is sent. A
newer estimate that replaces the older one (`states.supersedes`) leaves one to answer.

**What is kept.** Adminium writes a record and one line for each choice, into two tables of the app
with [columns of fixed names](https://docs.adminium.dev/reference/manifest/#answers): what was said, when, how it came in, the
version and its seal, the amounts, the very words on the button, the address the link was last sent
to (most of it hidden), and which member of staff copied the link before. Nobody else writes these
tables or makes that move to the answered state, by any door: no role, no import, no rule, not the
owner.

**What follows.** Hang it from the record: an [`issues`](https://docs.adminium.dev/reference/manifest/#a-row-issued-when-another-moves) entry that
orders a part for each line with a yes, a mail to thank the customer, a rule for the next step.
Adminium does this after the answer is saved, in its own name. The page waits a moment for it, up to
three seconds, so the reader sees the next step and the new sums with the "Thank you"; where it takes
longer, the page reads again by itself. Whoever answers from a page that was open since before is told
what was answered already.

**When there is no answer yet.** With `say`, the reader asks to be called or asks a question of up to
500 characters. Each is a record of its own `kind`, and what was sent goes on waiting. Five a day are taken from one link. `upTo` names a setting with the most a link may agree to under one row, all
its answers together: over it the page asks for a call. So it does when somebody takes a deduction (a
line below zero) and declines a part of the rest. Staff may note either.

**What is due.** `pay` names one of the app's [payable](https://docs.adminium.dev/reference/manifest/#payments) tables. Once an
invoice for the row is open, the page shows what is due, with a button to Adminium's own pay page
where the shop takes payments online.

**An answer given in person.** Staff with the app's grant `answers:@:note` note what a customer said at
the counter, on the phone or in a message, from the app's own screen:
`GET /api/v1/status-answers` gives the cards as the customer sees them, and `POST` notes the answer to
one, up to seven days after it was said: what was said on the last day still counts. It makes the same
record, which says who noted it. `unshown` in the reply counts what waits for an answer and cannot be
shown, because a line has no price, the amounts are in several currencies or there are more than 60
lines. An add-on's role cannot
hold the grant: on an add-on's page, only the owner notes an answer.

The connection needs a currency, or a card with an amount is not shown. The record keeps the currency
it was agreed in.
