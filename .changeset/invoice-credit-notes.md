---
"@adminium/server": patch
---

An invoice built on the Invoices add-on's `invoice@3` stays paid when money goes back: a refund done online is written as a credit note in the invoice's `credits` part, once per refund (its `refund_ref`), never for more than is still creditable on the invoice (money credited by hand counts), and none for a lost dispute. The balance and the pay link do not reopen, since that version's `paid` counts what was taken.
