---
"@adminium/server": patch
"@adminium/dashboard": patch
"@adminium/add-on-contracts": patch
---

A payment service that sends several events in one webhook (a day of direct debits) has them all read at once, not at the next hourly check: its add-on exports `webhookBatches`. An add-on may also ask that a bad signature is answered with 498 (`webhookBadSignatureStatus`), which stops the service sending it again; every other service gets 400 as before. A webhook may be up to one megabyte. GoCardless is named as itself on the pay page, in Studio and on receipts.
