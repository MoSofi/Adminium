---
"@adminium/server": patch
"@adminium/i18n": patch
---

The emails about what follows from trying an app out come to you again, marked `[TEST]`. In 0.4.11 the fee for a booking you had cancelled late while rehearsing sent no email at all. It now comes to you, and so do the emails about everything else Adminium makes out of a rehearsal's rows, days later as well: a row one of your automations adds, a place offered from a waiting list, a missed class, a test membership's next period. An app's email about a test payment or its refund could go to the customer the rehearsed order named, unmarked; it comes to you too, and the notice of an automatic refund says when the payment was a test. "Remove sample data" keeps a fee with the booking you typed when it keeps that booking. An automation's "Send email" step no longer writes to the address on a sample row, which could be a real customer's on an order made while rehearsing: the step is skipped and its log says why, as a text already was. Its emails to your staff, or to addresses you typed, are marked `[TEST]` for such a row.
