---
"@adminium/server": patch
---

A refund given outside (by bank or in cash) of a payment recorded by hand is written down through Payments (`POST /payments/record-refund`): one dated `refund` money event about the payment, by a person (`source: staff`), told to the app's outbox, rules and postings as an online refund's event is (an add-on's ledger gives back its share), and the payment row's `refunded` follows. Never more than is left of the payment, two refunds asked at once included; a partial refund is allowed; an online payment keeps its service's refund. Adminium moves no money.
