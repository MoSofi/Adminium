<!-- produced from apps/docs/src/content/docs/guides/apps/postings.md § Put it back first; do not edit -->

# Rows that post into an add-on's ledger: Put it back first

While a round is open for a row — something is held or taken and not given back — the row is
kept as the add-on read it:

- A column the rule maps, multiplies by or filters on cannot be changed:
  `409 POSTING_REFUSED {reason: "mapped-changed", column}`.
- The row cannot be deleted: `409 POSTING_REFUSED {reason: "receipt-open"}`.

The way through is the rule's own `reverse`: cancel the order (or void the line), change it, and
send it again. That is "put it back first". A line with no open round changes freely.

### Posted again on a change

A rule can say instead that a change of what it read moves the posting with it:
`"onChange": "repost"`. While its round stands, a save that changes a column the rule maps,
multiplies by or filters on (`only`, `unlessSet`) is not refused. In the same save:

1. The round is given back, planned on the row **as it was posted**: the add-on is told the old
   values, so it takes back what it gave for them.
2. The rule posts again, in the next round, on the row **as it is now**, when the row still stands
   where the rule posts (at its `post` point; for a rule that posts at the create, anywhere short
   of its `reverse` point).

A member kept in an Offers group while their membership counts is the case it was made for: the
group is a copy of their plan's, and a move to a plan with another group takes them out of the
old group and puts them in the new one.

```json
{
  "id": "member-price",
  "into": { "addOn": "offers", "ledger": "value", "action": "group-member" },
  "only": { "column": "offers_group", "set": true },
  "post": { "on": { "column": "counts", "in": [1] } },
  "reverse": { "on": { "column": "counts", "in": [0], "from": [1] } },
  "map": { "group": "offers_group", "email": "email" },
  "onChange": "repost"
}
```

- A change that leaves the row out (`only` no longer met) gives the round back and posts nothing;
  one that lets it in while the row stands posts at once, whether or not a round was open before.
- A save that changes what the rule read and crosses its `reverse` point gives the round back once,
  on the row as it was, and posts nothing.
- A change while the row does not stand where the rule posts gives back a round still open, and
  posts nothing.
- While the add-on is switched off or cannot answer, such a change is refused only where the add-on
  has something of its own on that very row: `409 POSTING_REFUSED {reason: "add-on-holds"}`, with the
  add-on's name and what to do ([below](https://docs.adminium.dev/guides/apps/postings/#a-row-changed-meanwhile)). A rule switched off by the owner
  only gives back.
- A write of many rows is refused `one-at-a-time` when it would post again, as any write that
  posts is.

Only a row's own rule says it: not a rule of lines (`via`), not one that holds first (`reserve`),
and not one into an action that decides an amount. It needs a `post` and a `reverse`.

A many-row change is held to the same thing and to one more: it cannot move a row into a state
its rules take things for good in while a payment of that row is still kept until a time. Only a
save of that one row tells the payment it now stands.

The same holds for the rule itself. An owner's rule that rows still hold something under keeps
where it goes, when it fires and what it hands over, and cannot be removed, until those rows are
put back: `409 POSTING_REFUSED {reason: "receipt-open", rows}`.
