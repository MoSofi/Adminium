<!-- produced from apps/docs/src/content/docs/reference/errors.md § Public API codes — Out of stock, and a refused card; do not edit -->

# Error codes: Public API codes — Out of stock, and a refused card

### Out of stock, and a refused card

A guest's save that reaches a [posting](https://docs.adminium.dev/guides/apps/postings/) hears two refusals by name, both
`409`:

| Code | When | `params` |
|---|---|---|
| `PUBLIC_OUT_OF_STOCK` | a ledger of stock refused: there is not enough left | `child`?, `index`?, `path`? (which line of a create with child rows) and `left`? — how many are left, only when the add-on's owner chose to show it and fewer than that are left |
| `PUBLIC_CARD_REFUSED` | a ledger of value refused: a gift card or voucher cannot pay this | `reason: "not-valid"`, always, and nothing else: whether the code is unknown, used up, expired or somebody else's is never said. A code typed where a card's goes that names no card is answered with this same code, not with `PUBLIC_WRITE_REFUSED` |

A refused card counts as a wrong guess of a typed code, on a count of its own: a page that tries
codes is slowed down like any other. While the owner has discounts, cards and packs switched off for
the app, a guest who sends one hears `PUBLIC_WRITE_REFUSED` with `params: { "reason": "add-on-off" }`
and a sentence that says so, the same whatever was typed; a change to an order that has something of
them already hears `add-on-keeps`.

One more is said in words a page may show as they are: an order that would hand an add-on more than
one save from outside may (640 KB, far above any order a person fills in) is `400`
`PUBLIC_WRITE_REFUSED` with `reason: "too-much"` and the message "This is more than can be taken in
one go. Make it smaller, or send it in two parts." (Adminium 0.4.17). A save that waits for rows
before it (`rows-waiting`) is `PUBLIC_SLOT_BUSY`: the same save a moment later goes through.

A change of a row that an add-on has something on, while it cannot be asked, is
`PUBLIC_WRITE_REFUSED` with `params: { "reason": "add-on-holds" }` and the message "This cannot be
changed at the moment. Please try again later, or ask us." Which add-on it is stays with the staff
(Adminium 0.4.17).

Every other reason a ledger has (`one-at-a-time`,
`add-on-unavailable`, a fault of the add-on) reaches a guest as the plain
[refused write](https://docs.adminium.dev/reference/errors/#a-refused-write), with no reason. A dry run answers the same in
`postings[]`: `{ "ledger", "state": "refused", "reason": "out-of-stock" | "not-valid" | "too-much" }`.
