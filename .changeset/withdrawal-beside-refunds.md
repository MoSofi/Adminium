---
"@adminium/server": patch
"@adminium/meta": patch
---

A withdrawal from a membership gives back the right sum when a part of the same charge was refunded before for another reason. Until now a refund staff had made as a goodwill counted as the withdrawal's own: the member got less than the law gives them, or nothing, and nobody was told. The withdrawal's money is now asked beside it, up to what the charge still holds, and the ending mail names that sum.

**Please look at your withdrawals from before this version.** Where a member withdrew and a part of the same charge had been refunded earlier, they may have got too little, and Adminium does not find these by itself. Open the member's payment, compare what was given back with the days they did not use, and refund the rest.

- A payment marked "Refund owed" is never refunded by Adminium itself any more, checked or not: you may have paid it another way already. The mark stays with the right sum, and goes once you refund it or the charge holds nothing more. If you see such a mark from before, its sum may become smaller, because the earlier refund is taken into account now.
- What you refund by hand after a withdrawal counts as its money where the charge could not be refunded at that time (a bank debit still on its way, an open dispute).
- While a dispute on a subscription's charge is open, nothing is asked or marked. Won, the refund is asked of the payment service; lost, what the bank gave back counts. A dispute nobody tells the end of is marked "Refund owed" after 120 days. A disputed payment by pay link is marked at the withdrawal, as before: wait for the bank's decision, then refund what is still missing.
- When an earlier refund that was still on its way fails later, what the member is missing is marked "Refund owed".
- A refund that staff make in the same moment is counted: the sum is worked out once more where it is held.
- Two looks at one withdrawal at the same moment no longer leave a false "Refund owed" on a payment that was refunded.
