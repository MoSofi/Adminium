---
"@adminium/server": patch
---

An app that keeps dated money events gets a lost dispute's own money only. Where part of a payment was refunded while the bank held a dispute, `dispute_lost` named the whole disputed sum, so an earnings list counted the refunded part twice. It now names what the bank took besides the refund, and there is no such event where the refund settled it all. A lost dispute also keeps the day the bank decided it.
