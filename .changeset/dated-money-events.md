---
'@adminium/server': patch
'@adminium/manifest': patch
'@adminium/meta': patch
'@adminium/add-on-contracts': patch
---

Dated money events (plan 92 LA21). A payable whose payments are its own may name `payments.events`: a table Adminium alone writes, one row per refund done or undone and per dispute opened, won or lost on a payment taken online, dated when the money moved, written once each by a unique `ref`, and told to the app's outbox, rules and postings, so an add-on's ledger posts dated lines. A refund made in the service's dashboard is dated by the service (`RefundState.createdAt`, optional in the payment contract) or by its event, no longer by when Adminium heard of it.
