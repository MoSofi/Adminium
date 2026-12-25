<!-- produced from apps/docs/src/content/docs/guides/apps/postings.md § Asking who somebody is; do not edit -->

# Rows that post into an add-on's ledger: Asking who somebody is

An action may ask for a [`proof`](https://docs.adminium.dev/reference/manifest/): the last digits of a guest's mobile, their address. Adminium
counts what is typed, so nobody finds it out by trying. Three things are your code's:

- **Say what you found.** For each line whose proof you looked at, put `{ "line", "right": true | false }` into the
  answer's `proofs`. Only `right: true` takes the try off the count, and it does so whatever you refuse afterwards: a
  guest with too few points has not guessed. Say nothing for a line that asks for no proof (undoing a reward): its try
  stays counted, so such a call is no way to try again for free.
- **Ask nothing of whoever knows.** A line with `known: true` is saved by somebody who reads this person's details
  anyway: the tables your `proof.of` inputs find the person in, whole, with their personal columns. Take it without a
  proof. Nothing is counted for them, so a stranger who used up a person's tries never keeps such a colleague from serving them.
- **Refuse a wrong proof with `not-allowed`.** Any other refusal beside a proof that was not right is told as
  `not-allowed` too, without what is left; a customer is told no more than that even when the proof was right.

Whoever reads a person's details can let the others try again:
`POST /api/v1/ledgers/{addOn}/{ledger}/proofs/lift` with `{ "connectionId", "action", "person": { "member": 7 } }`, where
`person` names them by the inputs in `proof.of`. Named by their row, they are lifted by the address in it as well. The
activity log says who did it. Put it behind a button on the person's page in your add-on. The count of one user, 20 an
hour, is not lifted: it ends by itself.
