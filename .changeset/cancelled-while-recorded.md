---
'@adminium/server': patch
'@adminium/meta': patch
---

Refunds: a record cancelled in the moment its online payment was still being written down now gives the money back by itself, as any other cancellation does. Before, it waited and was marked "Refund owed" minutes later. If the payment is written down more than a minute after the cancellation, a person still decides. Two sums a person is told are right now: the second of two payments of the same amount, and the part that was paid by hand.
