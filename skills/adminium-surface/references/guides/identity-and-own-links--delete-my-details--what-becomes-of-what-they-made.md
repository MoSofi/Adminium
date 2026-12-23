<!-- produced from apps/docs/src/content/docs/guides/apps/identity-and-own-links.md § Delete my details — What becomes of what they made; do not edit -->

# Guests, their details and their own links: Delete my details — What becomes of what they made

### What becomes of what they made

Posts, comments and pictures are not a copy of the person: they stay as they are, unless the app asks.
With `forget.choices` (from Adminium 0.4.14) it asks the person who leaves:

```json
"forget": { "columns": ["name", "email"], "stamp": "forgotten_at",
  "choices": {
    "remove": [
      { "table": "posts", "by": "author_id", "empty": ["title", "body", "pictures"], "set": { "state": "taken_back" } },
      { "table": "comments", "by": "author_id", "empty": ["body"], "set": { "state": "taken_back" } },
      { "table": "applications", "by": "person_id", "set": { "state": "left" } } ],
    "keep": [
      { "table": "posts", "by": "author_id", "empty": ["pictures"], "unlink": true },
      { "table": "comments", "by": "author_id" },
      { "table": "applications", "by": "person_id", "set": { "state": "left" } } ] } }
```

The names are the app's. The config lists them as `claim.forgetChoices`, the page asks in its own
words, and the delete carries the answer:

```ts
await client.forgetMe({ choice: 'keep' });
```

- **Adminium never answers for them.** A delete with no answer, or an unknown one, is refused `400`
  `PUBLIC_FORGET_CHOICE` with the names in `params.choices`, and nothing is changed. Show every
  choice, with none picked.
- **Every choice names the same tables**, so none can quietly do less than the page says. A table
  whose rows stay as they are is named with nothing to do.
- **`empty`** empties columns; a file column lets go of its files, which are deleted, and their links
  stop at once. **`set`** sets an enum or a yes/no. **`unlink`** empties the link too. Without it the
  rows of one person who left still share a number: they are nameless, but told apart.
- **`"self": true`** in place of `by` is about the person's own row (a card's text, "show me in the
  list"), beside what `columns` always empties.
- **In one transaction** with their own row: all of it happens or none does. Somebody with more than
  2,000 such rows has the first ones written before it, 500 at a time; if that takes longer than 20
  seconds the answer is `409` `PUBLIC_SLOT_BUSY`, and sending the same choice again goes on from there.
- **No move is judged, no lock holds, no mail or rule runs.** What the rows feed is worked out again
  at once: a post's number of comments, a copy that follows a state.
- **Not for every table.** Rows that count somewhere else (bookings, places, payments, memberships,
  a ledger, the outbox) and tables the law keeps (`keep`) are refused when the app is installed.
- Words the person wrote about themselves in a text that is kept stay in it. Say so on the page.

Give the link an index of its own: only MySQL makes one by itself, and without it each delete reads
the whole table.
