<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Public access — Delete my details; do not edit -->

# Manifest spec: Public access — Delete my details

### Delete my details

`forget` on an identity entry that signs people in by email lets a person delete their details
(`DELETE /api/v1/public/account`, with a code confirmed or a link pressed in the last ten minutes,
else `403` `PUBLIC_CODE_STEP_UP`).

```json
"forget": { "columns": ["name", "email", "phone"], "stamp": "forgotten_at", "links": true }
```

`columns` lists 1–16 nullable columns of the person's row that are emptied, the address they sign
in with among them; never the key, nor a column Adminium decides. `stamp` is a nullable
`timestamptz` written with the time they were forgotten. With `"links": true`, every own link of the
rows the person holds is renewed first and the sessions those links opened are ended (a device
learns it by the `x-adminium-session-ended: forgotten` header, once); if that cannot be done,
nothing is forgotten. A message about a forgotten person is not sent, even one queued before they
asked. Every session the person holds can also be ended without forgetting anything:
`POST /api/v1/public/session/revoke-all`.

With `"copies": true` (Adminium 0.3.71 or later), the same delete also empties the person's copies
that [`people[].copies`](https://docs.adminium.dev/reference/manifest/#people) declares with a `via` link to them, in the transaction that empties
their own row. A row is found by that link alone, so a row that merely holds the same typed address
stays as it is. A table with `keep` stays whole. The rows are written directly: no state moves, no
booking is judged again, and no mail or rule runs. The manifest is refused when no copy of the person
has a `via`.

`choices` (Adminium 0.4.14 or later) lets the person say what becomes of what they made: 2–4 answers
by name (`a–z`, digits, `-`, `_`), each a list of 1–12 tables. The delete takes `{ "choice": "<name>" }`
and is refused without one (`400` `PUBLIC_FORGET_CHOICE`). See
[what becomes of what they made](https://docs.adminium.dev/guides/apps/identity-and-own-links/#what-becomes-of-what-they-made).

| Key | Meaning |
|---|---|
| `table` | A table of the app. Every choice names the same ones. Never one the law keeps, nor one whose rows count somewhere else (`booking`, `capacity`, a payable, `memberships`, the outbox). |
| `by` | The link that says whose a row is: an `fk` to the identity's table. |
| `self` | `true` in place of `by`: the person's own row. |
| `empty` | 1–16 columns to empty: nullable ones, texts, `json`. A file column's files are deleted. Never a key, a link, the state or a column Adminium decides. |
| `set` | 1–8 columns to set: a value of an `enum` (the state too), or `true`/`false` for a `bool`. No move is judged. |
| `unlink` | `true` to empty the link as well; it must be nullable. |
