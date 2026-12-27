---
"@adminium/server": patch
---

- A refund no longer starts by itself for a cancellation that owes none. In earlier versions this could happen when somebody saved a record at the same moment another person cancelled it, or put it on hold and cancelled it: the save took the cancellation for its own. It concerns apps that give money back by themselves on a cancellation: Bookings, Clinic Desk, Online Shop, Event Ticketing, Hotel Reservations and Online Ordering. If several people work on the same bookings or orders, look through the refunds that say "started by itself after a cancellation" under Payments → Activity, and compare each with what your rules give back for that cancellation.
- Where a change of one record cancels another and only a part goes back, the refund goes by the totals as the save leaves them.
- A price that depends on a number (from 10 pieces, from 7 nights) is picked by the number as it is saved, also when another save changed the record in between.
