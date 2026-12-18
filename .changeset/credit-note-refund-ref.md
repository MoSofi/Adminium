---
"@adminium/server": patch
---

A credit note's `refund_ref`, on an invoice built on the Invoices shape, is filled by Adminium alone: a person's note written first under a pending refund's reference would have been taken for the refund's own credit note, with its writer's amount and reason. Hand-made notes without it are unchanged.
