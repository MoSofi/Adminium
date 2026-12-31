<!-- produced from apps/docs/src/content/docs/reference/errors.md § Staff and API-key write codes — A ledger's refusal; do not edit -->

# Error codes: Staff and API-key write codes — A ledger's refusal

### A ledger's refusal

`409 POSTING_REFUSED`: a save reached a [posting](https://docs.adminium.dev/guides/apps/postings/) and the add-on's ledger,
or Adminium on its behalf, said no. Nothing was saved. `details.reason` says why:

| `reason` | Said by | Also in `details` |
|---|---|---|
| `out-of-stock`, `expired`, `needs-batch`, `blocked` (Adminium 0.4.25: set apart, not to be used), `number-known`, `number-unknown`, `not-ours` (Adminium 0.4.33: a piece's number that is in stock already or is not, goods of somebody else) | the add-on, on a ledger of stock | `ledger`, `posting`, `line`?, `path`?, `left`?, `item`? |
| `not-valid`, `inactive`, `void`, `empty`, `used-up`, `over-limit`, `needs-customer`, `refund-over`, `not-allowed` | the add-on, on a ledger of value | the same |
| `out-of-stock`, `over-limit` | the ledger's own cap or limit, when the add-on let the save through | `phase: "reverse"` when it was a give-back that would go below zero |
| `too-many-tries` | Adminium, before the add-on is asked: too many wrong proofs of who somebody is, for that person or by that user | `ledger`, `posting`, `retryAfterSeconds` |
| `mapped-changed` | a column the open round read was changed | `posting`, `column` |
| `receipt-open` | a row with an open round was deleted, or a rule rows hold under was changed or removed | `posting`, `rows`? |
| `one-at-a-time` | a bulk edit, an undo, a form's child rows, a batch or an effect would have posted | `posting`?, `effect`? |
| `add-on-unavailable` | the add-on cannot be asked now, or the rule names something it does not have | `ledger`?, `posting`? |
| `add-on-off` | the add-on lowers prices and its owner switched it off for the app: this would put something new of it on the row | `column`?, `ledger`?, `posting`?, `line`?, `path`? |
| `add-on-keeps` | the same, and the row has something of the add-on already that this change would need worked out again | `column`?, `posting`? |
| `add-on-holds` | the add-on cannot be asked now and has something of its own on this row, which the change would have to move ([more](https://docs.adminium.dev/guides/apps/postings/#a-row-changed-meanwhile), Adminium 0.4.17) | `ledger`, `posting`, `addOn`, `name`: the add-on's name, `cause`: `off`, `away` or `unread` |
| `card-pays-card` | a line of the same order forbids it | `posting` |
| `rows-waiting` | a save that needs everything before it worked out first (a stock count, [`settledFirst`](https://docs.adminium.dev/reference/manifest/#ledgers)) came while rows saved without the add-on's answer still wait. Try again in a moment; **Studio → Add-ons** shows what waits (Adminium 0.4.17) | `ledger`, `posting`, `waiting`: how many |
| `too-much` | a save by a guest, a customer or a public key would hand an add-on's code more than 800 KB (640 before Adminium 0.4.29): refused before the code runs (Adminium 0.4.17) | `ledger`?, `posting`? |
| `planner-failed`, `too-large`, `hooked`, `guarded` | a fault of the add-on's code or of the setup | `table`? — the cause is in the audit row `ledger.refused`, never in the reply |

`line` is the line's place among the lines handed over, and `path` its place in a create with
child rows. `left` (how much is left) and `item` (of what) are read from the add-on's own rows:
they are in the reply only for a caller who may read every table the action reads. A dry run
answers the same reasons in `postings[]` with `200`, and fails only for what is not a ledger's
refusal.
