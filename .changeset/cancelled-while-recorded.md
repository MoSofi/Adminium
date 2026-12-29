---
'@adminium/server': patch
'@adminium/meta': patch
---

Refunds: a record cancelled in the moment its online payment was still being written down now gives the money back by itself, as any other cancellation does. Before, it waited and was marked "Refund owed" minutes later. If writing the payment down takes longer than ten minutes, a person still decides.
