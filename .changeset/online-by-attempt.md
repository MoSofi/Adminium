---
"@adminium/server": patch
---

Whether a payment was taken online is decided by how it was taken, never by its reference: a payment service's attempt recorded into that very row, naming the service's charge. A payment recorded at the desk with a bank transfer's reference (a membership period's) is now refunded outside through `POST /api/v1/payments/record-refund` and corrected by staff like any payment recorded by hand. A typed reference that reads like another payment's attempt makes no payment online, and an app's refund row never sends money back on the payment it copies; a payment a service took stays online whatever its reference column says.
