<!-- produced from apps/docs/src/content/docs/guides/apps/postings.md § When the add-on cannot be asked; do not edit -->

# Rows that post into an add-on's ledger: When the add-on cannot be asked

An add-on's code may be missing for a while: it is being updated, switched off for the app, or its
files are not there.

| The rule's add-on is | A save that would fire the rule |
|---|---|
| not installed here, or not connected to the app | goes through. The rule reads as not there. |
| one that lowers prices, switched off for the app by the owner | a row that has nothing of the add-on goes through with no receipt; one that has something already goes through and leaves a receipt that waits; one that would put something new on is refused, reason `add-on-off` ([more](https://docs.adminium.dev/guides/apps/discounts-and-codes/#switched-off-for-a-while)) |
| installed, and cannot answer now (another add-on switched off for the app is one of these) | a `reverse` always goes through; a `reserve` or `post` is refused `409 POSTING_REFUSED {reason: "add-on-unavailable"}` — unless the action says which rows may be taken unasked (stock a shop sells whether or not the count is right), and every row it would take from says so |
| switched off by the owner (the rule's own switch) | starts nothing; a round already open is still given back |

A save let through unasked leaves a receipt marked as waiting. Nothing is taken off the ledger
yet. The add-on's rules page says how many wait and offers **Record them now**, which works them
out oldest first once the add-on can answer.

A row that hands over a thing the add-on keeps nothing for (a product on none of its lists) is saved
with no receipt, whatever the add-on's state: asked, it would take nothing. Adminium reads that from
the add-on's own tables, where the action says how it finds the thing by the row handed over.

### A row changed meanwhile

A rule with [`onChange: "repost"`](https://docs.adminium.dev/guides/apps/postings/#posted-again-on-a-change) moves what the add-on has when
the row changes. While the add-on cannot be asked, nothing can be moved:

| The row | A change of what the rule reads |
|---|---|
| is left out by the rule, does not stand where it posts, or stood there and was never posted | saved, with no receipt |
| was posted without an answer, and its receipt still waits | saved. The receipt waits on and is worked out once, on what the row says by then |
| has something of the add-on's: rows behind an open round, or a give-back that still waits | refused `add-on-holds`. Nothing else about the row is held up |
| comes under the rule by this very change | something new: what the table above says |

The refusal names the add-on (`name`) and why it cannot be asked (`cause`): `off`, the owner switched
it off for the app and can switch it on again; `away`, it is being updated or its files are missing;
`unread`, its tables cannot be read, so nobody can tell what it has. In the last case a row the rule
never took is still saved. Removed or disconnected, an add-on is in nobody's way. A guest hears that
this cannot be changed at the moment, and not which add-on it is. (Adminium 0.4.17. Before, every
change of a column such a rule reads was refused.)

A rule that names something the add-on does not have — an action or an input from another
version, a column that is gone — cannot answer either. It is listed as unavailable on the rules
page and never half-run.
