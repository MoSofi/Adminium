---
"@adminium/server": patch
---

A formula that reads a total's balance (an invoice open while its balance is not 0) is worked out again when the balance moves: when a payment is added or changed, and when the total it is taken from is changed by hand. Before, only a formula over the total itself was.
